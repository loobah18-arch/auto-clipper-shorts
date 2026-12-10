#!/usr/bin/env python3
"""End-of-day safety net: dispatch one upload if today has none."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from typing import Any, Iterable, List
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
PIPELINE_NAME = "🎬 Hypit Cloud Render & YouTube Upload Pipeline"
FALLBACK_HOUR_ET = 18


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _record_timestamp(record: Any) -> datetime | None:
    if not isinstance(record, dict):
        return None
    if record.get("status") != "uploaded":
        return None
    video_id = str(record.get("video_id") or "")
    if not video_id or video_id.startswith("dry_run"):
        return None
    raw = record.get("timestamp")
    if not isinstance(raw, str) or not raw:
        return None
    try:
        value = raw[:-1] + "+00:00" if raw.endswith("Z") else raw
        return _aware(datetime.fromisoformat(value)).astimezone(timezone.utc)
    except ValueError:
        return None


def uploaded_today(records: Iterable[Any], now: datetime) -> bool:
    """Whether a real upload is recorded on today's America/New_York date."""
    local_now = _aware(now).astimezone(ET)
    for record in records:
        timestamp = _record_timestamp(record)
        if timestamp and timestamp.astimezone(ET).date() == local_now.date():
            return True
    return False


def should_dispatch(
    now: datetime,
    records: Iterable[Any],
    active_pipeline: bool,
    fallback_hour_et: int = FALLBACK_HOUR_ET,
    already_uploaded_on_youtube: bool = False,
) -> bool:
    """Pure decision: catch up only late in an otherwise upload-free day."""
    local_now = _aware(now).astimezone(ET)
    return (
        local_now.hour >= fallback_hour_et
        and not uploaded_today(records, now)
        and not already_uploaded_on_youtube
        and not active_pipeline
    )


def _gh_api(endpoint: str) -> dict:
    result = subprocess.run(
        ["gh", "api", endpoint],
        check=True,
        capture_output=True,
        text=True,
        timeout=60,
    )
    return json.loads(result.stdout)


def active_pipeline(repo: str, branch: str) -> bool:
    for state in ("in_progress", "queued", "waiting", "pending", "requested"):
        endpoint = f"repos/{repo}/actions/runs?status={state}&per_page=50"
        runs = _gh_api(endpoint).get("workflow_runs", [])
        for run in runs:
            if run.get("name") != PIPELINE_NAME:
                continue
            run_branch = run.get("head_branch")
            if run_branch in (None, branch):
                return True
    return False


def remote_records(branch: str) -> List[Any]:
    subprocess.run(["git", "fetch", "-q", "origin", branch], check=True, timeout=120)
    result = subprocess.run(
        ["git", "show", f"origin/{branch}:upload_history.json"],
        check=True,
        capture_output=True,
        text=True,
        timeout=60,
    )
    records = json.loads(result.stdout)
    if not isinstance(records, list):
        raise RuntimeError("upload history is not a JSON list")
    return records


def query_youtube_uploaded_today(now: datetime) -> bool:
    """Fail-closed check of actual channel uploads, not only repo bookkeeping."""
    from youtube_uploader import build_youtube_client, find_youtube_uploads_today

    youtube = build_youtube_client()
    return bool(find_youtube_uploads_today(youtube, now))


def dispatch(repo: str, branch: str) -> None:
    # The end-of-day safety net uses a creator with a broad, reliable backlog
    # instead of retrying the same creator/source that already failed today.
    catchup_creator = os.environ.get("CATCHUP_CREATOR", "mrbeast").strip() or "mrbeast"
    subprocess.run(
        [
            "gh", "workflow", "run", "hypit_render.yml",
            "--repo", repo,
            "--ref", branch,
            "-f", "creator=" + catchup_creator,
            "-f", "upload_to_youtube=true",
            "-f", "privacy_status=public",
            "-f", "slot_run=false",
            "-f", "force_upload=false",
        ],
        check=True,
        timeout=60,
    )


def main() -> int:
    repo = os.environ.get("REPO") or os.environ.get("GITHUB_REPOSITORY", "")
    branch = os.environ.get("BRANCH") or os.environ.get("GITHUB_REF_NAME", "main")
    if not repo:
        print("REPO / GITHUB_REPOSITORY is required", file=sys.stderr)
        return 1

    now = datetime.now(timezone.utc)
    local_now = now.astimezone(ET)
    time_due = local_now.hour >= FALLBACK_HOUR_ET
    try:
        records = remote_records(branch)
        busy = active_pipeline(repo, branch)
        recorded_upload = uploaded_today(records, now)
        youtube_upload = False
        if time_due and not recorded_upload and not busy:
            # If render+upload succeeded but Git saving failed, don't start again.
            youtube_upload = query_youtube_uploaded_today(now)
    except Exception as exc:
        print(f"Catch-up check stopped; could not verify state: {exc}", file=sys.stderr)
        return 1

    if not should_dispatch(
        now,
        records,
        busy,
        already_uploaded_on_youtube=youtube_upload,
    ):
        print(
            "No catch-up needed: "
            + ("video already uploaded today" if recorded_upload or youtube_upload else
               "another pipeline is active" if busy else
               "not yet end-of-day")
            + f"; local time {local_now.isoformat()}"
        )
        return 0

    dispatch(repo, branch)
    print("No upload found today; dispatched one catch-up video.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
