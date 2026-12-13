#!/usr/bin/env python3
"""Uploads rendered blocktown Shorts to the connected YouTube channel with safe daily spacing."""

from __future__ import annotations

import argparse
import glob
import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
MIN_SPACING_HOURS = 20.0
DEFAULT_HISTORY = Path(__file__).resolve().parent / "upload_history.json"


def log(msg: str) -> None:
    ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
    print(f"[{ts}] [YouTubeUpload] {msg}", flush=True)


def stored_refresh_token(client_secret: str) -> Optional[str]:
    """Read encrypted refresh token saved by yt_auth.yml when available."""
    if os.environ.get("IGNORE_STORED_TOKEN") or not client_secret:
        return None
    here = Path(__file__).resolve().parent
    token_file = None
    for base in (Path.cwd(), here, here.parent):
        cand = base / "analytics" / "token.enc"
        if cand.exists():
            token_file = cand
            break
    if token_file is None:
        return None
    try:
        res = subprocess.run(
            [
                "openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-a",
                "-pass", "env:_YT_TOKPASS", "-in", str(token_file),
            ],
            env={**os.environ, "_YT_TOKPASS": client_secret.strip()},
            capture_output=True,
            timeout=30,
        )
        if res.returncode != 0:
            return None
        tok = res.stdout.decode(errors="ignore").strip()
        return tok or None
    except Exception:
        return None


def parse_timestamp(raw: Any) -> Optional[datetime]:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        dt = datetime.fromisoformat(raw.strip().replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def load_history(history_file: Path) -> List[Dict[str, Any]]:
    if not history_file.exists():
        return []
    try:
        data = json.loads(history_file.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def last_uploaded_record(records: List[Dict[str, Any]]) -> Tuple[Optional[Dict[str, Any]], Optional[datetime]]:
    best_rec = None
    best_dt = None
    for rec in records:
        if not isinstance(rec, dict):
            continue
        if rec.get("status") not in ("uploaded", "live", None):
            continue
        dt = parse_timestamp(rec.get("timestamp"))
        if dt is None:
            continue
        if best_dt is None or dt > best_dt:
            best_dt = dt
            best_rec = rec
    return best_rec, best_dt


def check_daily_spacing(
    history_file: Path = DEFAULT_HISTORY,
    now: Optional[datetime] = None,
    min_spacing_hours: float = MIN_SPACING_HOURS,
) -> Tuple[bool, str]:
    """Allow at most 1 upload per US Eastern day and enforce >=20h spacing."""
    now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    records = load_history(history_file)
    rec, last_dt = last_uploaded_record(records)
    if rec is None or last_dt is None:
        return True, "No prior uploads in history; cleared."

    now_et = now.astimezone(ET).date()
    last_et = last_dt.astimezone(ET).date()
    elapsed_h = (now - last_dt).total_seconds() / 3600.0
    vid = rec.get("video_id", "unknown")

    if last_et == now_et:
        return False, f"Already uploaded today ({now_et.isoformat()} ET, video {vid} {elapsed_h:.1f}h ago)."
    if elapsed_h < min_spacing_hours:
        return False, f"Last upload {vid} was {elapsed_h:.1f}h ago (< {min_spacing_hours:.0f}h floor)."
    return True, f"Last upload {vid} was {elapsed_h:.1f}h ago on {last_et.isoformat()} ET; cleared."


def build_metadata(story: Dict[str, Any]) -> Tuple[str, str, List[str]]:
    raw_title = str(story.get("title") or "True Crime Case File").strip()
    shots = story.get("shots") or []
    hook = str(shots[0].get("line") if shots and isinstance(shots[0], dict) else "").strip()
    case_info = story.get("caseInfo") if isinstance(story.get("caseInfo"), dict) else None

    title = raw_title if "#shorts" in raw_title.lower() else f"{raw_title} #shorts"
    if len(title) > 100:
        title = title[:92].rstrip() + " #shorts"

    desc_parts = []
    if hook:
        desc_parts.append(hook)
    if case_info and case_info.get("title"):
        desc_parts.append(f"Based on the real case: {case_info['title']} ({case_info.get('pov', 'firsthand POV')}), animated in 3D.")
        desc_parts.append("#shorts #truecrime #mystery #storytime #animation")
        tags = ["shorts", "true crime", "mystery", "cold case", "storytime", "3d animation"]
    else:
        desc_parts.append("An original 3D blocky town story.")
        desc_parts.append("#shorts #inthistown #robloxstory #storytime #animation")
        tags = ["shorts", "in this town", "roblox story", "storytime", "3d animation", "blocktown"]
    description = "\n\n".join(desc_parts)

    return title, description, tags


def build_youtube_client():
    client_id = os.environ.get("CLIENT_ID", "").strip()
    client_secret = os.environ.get("CLIENT_SECRET", "").strip()
    refresh_token = stored_refresh_token(client_secret) or os.environ.get("REFRESH_TOKEN", "").strip()

    missing = [k for k, v in (("CLIENT_ID", client_id), ("CLIENT_SECRET", client_secret), ("REFRESH_TOKEN", refresh_token)) if not v]
    if missing:
        raise RuntimeError(f"Missing YouTube OAuth credentials: {', '.join(missing)}")

    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    creds = Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=client_id,
        client_secret=client_secret,
    )
    return build("youtube", "v3", credentials=creds)


def find_latest_file(pattern: str) -> Optional[Path]:
    matches = sorted(glob.glob(pattern), key=lambda p: Path(p).stat().st_mtime)
    return Path(matches[-1]) if matches else None


def upload_short(
    video_path: Path,
    story_path: Optional[Path] = None,
    history_file: Path = DEFAULT_HISTORY,
    privacy: str = "public",
    force: bool = False,
    dry_run: bool = False,
) -> Dict[str, Any]:
    if not force:
        ok, msg = check_daily_spacing(history_file)
        log(msg)
        if not ok:
            return {"status": "skipped_spacing", "reason": msg}

    if not video_path.exists():
        raise FileNotFoundError(f"Video not found: {video_path}")

    story: Dict[str, Any] = {}
    if story_path and story_path.exists():
        story = json.loads(story_path.read_text(encoding="utf-8"))

    title, description, tags = build_metadata(story)
    log(f"Title: {title} | Privacy: {privacy}")

    if dry_run:
        return {
            "status": "dry_run",
            "title": title,
            "privacy": privacy,
            "video_path": str(video_path.name),
        }

    youtube = build_youtube_client()
    from googleapiclient.http import MediaFileUpload

    body = {
        "snippet": {
            "title": title,
            "description": description,
            "tags": tags,
            "categoryId": "24",
        },
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(str(video_path), mimetype="video/mp4", chunksize=8 * 1024 * 1024, resumable=True)
    log("Uploading MP4 to YouTube...")
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)
    response = None
    while response is None:
        status, response = request.next_chunk()
        if status:
            log(f"  Progress: {int(status.progress() * 100)}%")

    video_id = response["id"]
    url = f"https://youtube.com/shorts/{video_id}"
    log(f"Uploaded successfully: {url}")

    history = load_history(history_file)
    history.append({
        "video_id": video_id,
        "title": title,
        "url": url,
        "creator": "blocktown",
        "video_path": video_path.name,
        "privacy": privacy,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": "uploaded",
    })
    history_file.write_text(json.dumps(history, indent=2) + "\n", encoding="utf-8")

    return {"status": "uploaded", "video_id": video_id, "url": url, "title": title, "privacy": privacy}


def main() -> None:
    parser = argparse.ArgumentParser(description="Upload rendered blocktown Short to YouTube")
    parser.add_argument("--video", type=Path, default=None)
    parser.add_argument("--story", type=Path, default=None)
    parser.add_argument("--history", type=Path, default=DEFAULT_HISTORY)
    parser.add_argument("--privacy", choices=["public", "unlisted", "private"], default="public")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--check-only", action="store_true")
    args = parser.parse_args()

    if args.check_only:
        ok, msg = check_daily_spacing(args.history)
        log(msg)
        sys.exit(0 if (ok or args.force) else 2)

    video = args.video or find_latest_file("out/*.mp4")
    if video is None:
        log("No MP4 found in out/*.mp4")
        sys.exit(1)
    story = args.story or find_latest_file("work/*/story.json")

    res = upload_short(
        video_path=video,
        story_path=story,
        history_file=args.history,
        privacy=args.privacy,
        force=args.force,
        dry_run=args.dry_run,
    )
    print(json.dumps(res, indent=2))
    if res.get("status") == "skipped_spacing":
        sys.exit(2)


if __name__ == "__main__":
    main()
