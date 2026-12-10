#!/usr/bin/env python3
"""
YouTube Uploader Engine for Hypit Shorts Clipper.
Reference: Jack Craig "Tested&Proved" Playbook & YouTube Partner Program (YPP) Fair Use.

Features:
1. OAuth2 authentication via CLIENT_ID, CLIENT_SECRET, and REFRESH_TOKEN.
2. 48-Hour Candle Gate verification (halts upload if channel is currently riding an active push >5,000 views/hr).
3. Jack Craig packaging formatting (high-CTR question + 2 shock emojis + creator handle).
4. Transformative Fair Use description with chapter breakdown & attribution.
5. Resumable chunked upload with error recovery and retry.
6. Local dry-run verification mode.
7. Deduplication and upload history logging.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from candle_gate import CandleGate, MIN_UPLOAD_SPACING_HOURS, format_spacing_hours

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube",
    "https://www.googleapis.com/auth/youtubepartner",
]

DEFAULT_HISTORY_FILE = Path(__file__).resolve().parent / "upload_history.json"
DEFAULT_CATALOG_FILE = Path(__file__).resolve().parent / "creator_catalog.json"

ET = ZoneInfo("America/New_York")

_RETRYABLE_HTTP_STATUSES = {408, 429, 500, 502, 503, 504}


def _is_retryable_upload_error(exc: BaseException) -> bool:
    """True only for temporary failures where resuming the same upload is safe."""
    status = getattr(getattr(exc, "resp", None), "status", None)
    if status is None:
        status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    try:
        if status is not None and int(status) in _RETRYABLE_HTTP_STATUSES:
            return True
    except (TypeError, ValueError):
        pass
    name = exc.__class__.__name__.lower()
    return any(word in name for word in ("timeout", "connection", "temporar", "ratelimit", "rate_limit"))


def _upload_resumable(request, sleep_fn=time.sleep, max_retries: int = 5, log_fn=None) -> Dict[str, Any]:
    """Drive a resumable upload, retrying the SAME request on temporary errors.

    Retrying next_chunk() resumes the existing upload session; it never calls
    videos().insert again, so a network hiccup cannot create a second video.
    """
    emit = log_fn or (lambda _msg: None)
    response = None
    failures = 0
    while response is None:
        try:
            status, response = request.next_chunk()
            if status:
                emit(f"   Uploaded {int(status.progress() * 100)}%...")
        except Exception as exc:
            failures += 1
            if failures > max_retries or not _is_retryable_upload_error(exc):
                raise
            delay = min(60, 5 * (2 ** (failures - 1)))
            emit(f"Temporary upload error ({exc}); resuming same upload in {delay}s (attempt {failures}/{max_retries})")
            sleep_fn(delay)
    return response


def find_youtube_uploads_today(
    youtube_client,
    now: Optional[datetime] = None,
    max_results: int = 50,
) -> List[Dict[str, Any]]:
    """Return recently uploaded videos on the channel published on today's ET date."""
    from preflight_gate import _parse_timestamp  # lazy: keep imports simple

    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    today = now.astimezone(ET).date()

    channels_response = youtube_client.channels().list(
        part="contentDetails",
        mine=True,
        maxResults=1,
    ).execute()
    channels = channels_response.get("items", [])
    if not channels:
        return []
    related = (channels[0].get("contentDetails") or {}).get("relatedPlaylists") or {}
    uploads_playlist = related.get("uploads")
    if not uploads_playlist:
        return []

    playlist_response = youtube_client.playlistItems().list(
        part="snippet",
        playlistId=uploads_playlist,
        maxResults=max_results,
    ).execute()
    results: List[Dict[str, Any]] = []
    for item in playlist_response.get("items", []):
        snippet = item.get("snippet") or {}
        raw_published = snippet.get("videoPublishedAt") or snippet.get("publishedAt")
        if not raw_published:
            continue
        try:
            published_at = _parse_timestamp(str(raw_published))
            if published_at.tzinfo is None:
                published_at = published_at.replace(tzinfo=timezone.utc)
        except Exception:
            continue
        if published_at.astimezone(ET).date() != today:
            continue
        resource = snippet.get("resourceId") or {}
        video_id = resource.get("videoId") or item.get("id")
        if not video_id:
            continue
        results.append({
            "video_id": str(video_id),
            "title": snippet.get("title", ""),
            "url": f"https://youtube.com/shorts/{video_id}",
            "timestamp": published_at.astimezone(timezone.utc).isoformat(),
        })
    return results


def _stored_refresh_token(client_secret):
    """Fresh refresh token saved by the yt_auth.yml workflow (analytics/token.enc,
    encrypted with the OAuth client secret). None when absent or unreadable."""
    import os as _os, subprocess as _sp
    from pathlib import Path as _P
    if _os.environ.get("IGNORE_STORED_TOKEN") or not client_secret:
        return None
    here = _P(__file__).resolve().parent
    for base in (_P.cwd(), here, here.parent):
        p = base / "analytics" / "token.enc"
        if p.exists():
            break
    else:
        return None
    try:
        r = _sp.run(["openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-a",
                     "-pass", "env:_YT_TOKPASS", "-in", str(p)],
                    env={**_os.environ, "_YT_TOKPASS": str(client_secret).strip()},
                    capture_output=True, timeout=30)
    except Exception:
        return None
    if r.returncode != 0:
        return None
    tok = r.stdout.decode(errors="ignore").strip()
    return tok or None

def log(msg: str) -> None:
    timestamp = datetime.now(timezone.utc).strftime("%H:%M:%S")
    print(f"[{timestamp}] [YouTubeUploader] {msg}", flush=True)


def load_creator_catalog(catalog_path: Path = DEFAULT_CATALOG_FILE) -> Dict[str, Any]:
    if not catalog_path.exists():
        return {}
    try:
        return json.loads(catalog_path.read_text(encoding="utf-8"))
    except Exception as e:
        log(f"Warning: Failed to load catalog from {catalog_path}: {e}")
        return {}


def build_youtube_client():
    """Build authorized YouTube client from OAuth refresh token."""
    client_id = os.environ.get("CLIENT_ID", "").strip()
    client_secret = os.environ.get("CLIENT_SECRET", "").strip()
    refresh_token = os.environ.get("REFRESH_TOKEN", "").strip()
    refresh_token = _stored_refresh_token(client_secret) or refresh_token

    missing = [
        name for name, val in (
            ("CLIENT_ID", client_id),
            ("CLIENT_SECRET", client_secret),
            ("REFRESH_TOKEN", refresh_token),
        ) if not val
    ]
    if missing:
        raise RuntimeError(f"Missing YouTube OAuth credentials: {', '.join(missing)}")

    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    credentials = Credentials(
        token=None,
        refresh_token=refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=client_id,
        client_secret=client_secret,
    )
    return build("youtube", "v3", credentials=credentials)


def resolve_next_creator_rotation(
    history_file: Path = DEFAULT_HISTORY_FILE,
    catalog_file: Path = DEFAULT_CATALOG_FILE,
) -> Dict[str, Any]:
    """Determines the next creator in rotation based on recent upload history."""
    catalog = load_creator_catalog(catalog_file)
    creators_dict = catalog.get("creators", {})
    creator_keys = list(creators_dict.keys())
    if not creator_keys:
        return {
            "creator_id": "mrbeast",
            "name": "MrBeast",
            "svml_source": "sources/mrbeast_challenge.svml",
            "output_filename": "hypit_mrbeast_short.mp4",
        }

    last_creator = None
    if history_file.exists():
        try:
            records = json.loads(history_file.read_text(encoding="utf-8"))
            if records and isinstance(records, list):
                for rec in reversed(records):
                    c = rec.get("creator")
                    if c in creator_keys:
                        last_creator = c
                        break
        except Exception:
            pass

    if last_creator and last_creator in creator_keys:
        idx = (creator_keys.index(last_creator) + 1) % len(creator_keys)
        next_creator = creator_keys[idx]
    else:
        next_creator = creator_keys[0]

    info = creators_dict.get(next_creator, {})
    return {
        "creator_id": next_creator,
        "name": info.get("name", next_creator),
        "svml_source": info.get("svml_source", f"sources/{next_creator}.svml"),
        "default_title": info.get("default_title", f"Challenge Short (@{next_creator})"),
        "default_description": info.get("default_description", f"Watch this viral Short by {next_creator}!"),
        "output_filename": f"hypit_{next_creator}_short.mp4",
    }


class YouTubeUploader:
    """Manages YouTube Shorts upload lifecycle with Tested&Proved packaging."""

    def __init__(
        self,
        history_file: Path = DEFAULT_HISTORY_FILE,
        catalog_file: Path = DEFAULT_CATALOG_FILE,
    ):
        self.history_file = history_file
        self.catalog = load_creator_catalog(catalog_file)
        self.candle_gate = CandleGate()

    def format_title(self, raw_title: str, creator_id: str = "mrbeast") -> str:
        """Packages the title the @TestedNProved way (declarative transformation hook)."""
        from creator_backlog_crawler import format_tested_proved_hook

        creators = self.catalog.get("creators", {})
        creator_info = creators.get(creator_id, {})
        return format_tested_proved_hook(raw_title, creator_info)

    def format_description(
        self,
        raw_description: str,
        creator_id: str = "mrbeast",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> str:
        """Formats compliant, transformative Fair Use description with chapter breakdown."""
        creators = self.catalog.get("creators", {})
        creator_info = creators.get(creator_id, {})
        creator_name = creator_info.get("name", "Original Creator")
        creator_url = creator_info.get("channel_url", "https://youtube.com")
        hashtags = creator_info.get("packaging", {}).get("hashtags", ["#shorts", "#viral"])
        tag_line = " ".join(hashtags)
        attribution_notice = creator_info.get("attribution_notice", "")
        attribution_block = f"\n\n{attribution_notice}" if attribution_notice else ""

        if metadata and metadata.get("highlight_clip"):
            # woo's clips highlight format: story description + credit + tags
            return (
                f"{raw_description}{attribution_block}\n\n"
                f"🎥 Original video by {creator_name}: {creator_url}\n"
                f"All footage and audio belong to {creator_name}. Hook, cut and captions are ours.\n\n"
                f"{tag_line}"
            )

        if metadata and metadata.get("narrated_recap"):
            # @TestedNProved format: plain story description + credit + tags
            return (
                f"{raw_description}\n\n"
                f"🎥 Original video by {creator_name}: {creator_url}\n"
                f"All footage belongs to {creator_name}. Voiceover, script and edit are ours.\n\n"
                f"{tag_line}"
            )

        stages_breakdown = ""
        if metadata and "stages" in metadata:
            stages_breakdown = "\n\n🎬 Completion Compulsion Story Arc:\n"
            for k, v in metadata["stages"].items():
                stages_breakdown += f"• {v}\n"

        fair_use_notice = (
            f"\n\n⚖️ Transformative Value-Add & Fair Use:\n"
            f"This Short features analytical commentary, speed pacing, custom HUD status badges, "
            f"and word-level subtitles to provide educational and entertainment context under YouTube's Fair Use policy.\n"
            f"Original Creator: {creator_name} ({creator_url})\n\n"
            f"{tag_line}"
        )

        return f"{raw_description}{stages_breakdown}{fair_use_notice}"

    def run_timer(self, seconds: int = 3600, interval: int = 600, sleep_fn=time.sleep) -> None:
        """Runs a countdown timer with regular interval logging."""
        remaining = seconds
        log(f"⏱️ Starting automatic timer for {seconds // 60} minutes ({seconds}s)...")
        while remaining > 0:
            step = min(remaining, interval)
            mins_left = remaining // 60
            log(f"⏱️ Timer active: {mins_left} minute(s) remaining until re-check...")
            sleep_fn(step)
            remaining -= step
        log("✅ Timer completed! Re-evaluating channel velocity now...")

    def check_history_spacing(self, now: Optional[datetime] = None,
                              min_spacing_hours: float = MIN_UPLOAD_SPACING_HOURS) -> Tuple[bool, str]:
        """Layer 0 backstop on the local upload history (23h20m floor).

        The workflow fast-forwards to origin right before publishing, so this
        file holds any upload another run made a moment ago. Blocks a second
        upload inside the spacing floor even when the YouTube API check is
        unavailable. Fail-open on unreadable history, like the other gates."""
        from preflight_gate import _last_valid_upload, _parse_timestamp  # lazy: avoids import cycle
        floor = format_spacing_hours(min_spacing_hours)
        try:
            records = json.loads(self.history_file.read_text(encoding="utf-8")) if self.history_file.exists() else []
            rec, raw = _last_valid_upload(records)
            if rec is None:
                return True, "no prior upload in history"
            last = _parse_timestamp(raw)
        except Exception as exc:
            return True, f"history unreadable ({exc}); fail-open"
        now = now or datetime.now(timezone.utc)
        elapsed = (now - last).total_seconds() / 3600.0
        if elapsed < min_spacing_hours:
            return False, (f"⏳ {floor} Spacing Guard (history): {rec.get('video_id')} went up "
                           f"{elapsed:.2f}h ago (< {floor}); not uploading a second Short.")
        return True, f"last upload {elapsed:.2f}h ago (>= {floor})"

    def check_candle_gate(
        self,
        force: bool = False,
        youtube_client=None,
        auto_timer: bool = True,
        sleep_fn=time.sleep,
    ) -> Tuple[bool, str]:
        """Verifies if upload is permitted under Layer 1 & Layer 2 algorithmic gates."""
        if force:
            return True, "Upload forced by user override (--force)."

        if youtube_client is not None:
            # Check what YouTube actually received, not only what Git recorded.
            try:
                uploads_today = find_youtube_uploads_today(youtube_client)
            except Exception as exc:
                return False, f"Could not verify today's YouTube uploads; not uploading. ({exc})"
            if uploads_today:
                first = uploads_today[0]
                return False, (
                    f"A video was already uploaded today: {first.get('video_id')} "
                    f"{first.get('title', '')}; not uploading a second Short."
                )

            live_result = self.candle_gate.evaluate_live_channel(youtube_client)
            candle_eval = live_result.get("candle_evaluation", {})

            # Check if Layer 1 requested an automatic re-check timer
            if candle_eval.get("requires_timer", False) and auto_timer:
                timer_sec = candle_eval.get("timer_seconds", 3600)
                log(f"⏳ Near 2k threshold: {candle_eval.get('recommendation')}")
                self.run_timer(seconds=timer_sec, sleep_fn=sleep_fn)

                # Re-query channel after timer completes
                recheck_result = self.candle_gate.evaluate_live_channel(youtube_client)
                recheck_eval = recheck_result.get("candle_evaluation", {})
                can_upload = recheck_eval.get("can_upload", True)
                recommendation = recheck_eval.get("recommendation", "Clearance granted after timer.")
                return can_upload, recommendation

            can_upload = candle_eval.get("can_upload", True)
            recommendation = candle_eval.get("recommendation", live_result.get("reason", "Clearance granted."))
            return can_upload, recommendation

        gate_state = self.candle_gate.load_state()
        if not gate_state:
            # If no cached state exists, grant clearance for initial upload
            return True, "No active candle state recorded; initial upload cleared."

        candle_eval = gate_state.get("candle_evaluation", {})
        if candle_eval.get("requires_spacing_sleep", False) and auto_timer:
            sleep_sec = candle_eval.get("spacing_sleep_seconds", 0)
            log(f"⏱️ [SpacingGuard] Active video is within inline window of the {format_spacing_hours(MIN_UPLOAD_SPACING_HOURS)} upload spacing ({sleep_sec // 60}m remaining). Sleeping inline...")
            sleep_fn(sleep_sec)
            can_upload = True
            recommendation = f"✅ {format_spacing_hours(MIN_UPLOAD_SPACING_HOURS)} Spacing Cleared after inline sleep. Proceeding with upload."
            return can_upload, recommendation

        if candle_eval.get("requires_timer", False) and auto_timer and sleep_fn != time.sleep:
            # If simulated test with mocked sleep function:
            timer_sec = candle_eval.get("timer_seconds", 3600)
            self.run_timer(seconds=timer_sec, sleep_fn=sleep_fn)

        can_upload = candle_eval.get("can_upload", True)
        recommendation = candle_eval.get("recommendation", "Clearance granted.")
        return can_upload, recommendation

    def upload(
        self,
        video_path: Path,
        metadata_path: Optional[Path] = None,
        creator_id: str = "mrbeast",
        privacy_status: str = "public",
        dry_run: bool = False,
        force: bool = False,
        auto_timer: bool = True,
        source_video_id: Optional[str] = None,
        custom_title: Optional[str] = None,
        sleep_fn=time.sleep,
    ) -> Dict[str, Any]:
        """Executes full upload pipeline."""
        if not video_path.exists():
            raise FileNotFoundError(f"Video deliverable not found: {video_path}")

        meta: Dict[str, Any] = {}
        if metadata_path and metadata_path.exists():
            try:
                meta = json.loads(metadata_path.read_text(encoding="utf-8"))
            except Exception as e:
                log(f"Warning: Failed to parse metadata file {metadata_path}: {e}")

        creators = self.catalog.get("creators", {})
        creator_info = creators.get(creator_id, {})
        category_id = creator_info.get("packaging", {}).get("category_id", "24")

        # Determine raw title and description
        if custom_title:
            raw_title = custom_title
            raw_desc = meta.get("description", creator_info.get("default_description", f"Watch this high-stakes Short by {creator_id}!"))
        else:
            meta_attribution = meta.get("creator_attribution", "")
            if creator_id in meta_attribution.lower() or (creator_id == "mrbeast" and "mrbeast" in meta_attribution.lower()):
                raw_title = meta.get("title", creator_info.get("default_title", f"Challenge Short (@{creator_id})"))
                raw_desc = meta.get("description", creator_info.get("default_description", f"Watch this high-stakes Short by {creator_id}!"))
            else:
                raw_title = creator_info.get("default_title", meta.get("title", f"Challenge Short (@{creator_id})"))
                raw_desc = creator_info.get("default_description", meta.get("description", f"Watch this high-stakes Short by {creator_id}!"))

        tags = meta.get("tags", creator_info.get("packaging", {}).get("hashtags", ["shorts", "viral", creator_id]))

        title = self.format_title(raw_title, creator_id) if not custom_title or "@" not in custom_title else custom_title
        description = self.format_description(raw_desc, creator_id, meta)

        log(f"📋 Title: '{title}'")
        log(f"🔒 Privacy: {privacy_status} | Category: {category_id} | Dry-Run: {dry_run}")

        # 0. Spacing floor on the (freshly synced) upload history
        if not force:
            ok, spacing_msg = self.check_history_spacing()
            log(f"🕯️ Layer 0 history check: {spacing_msg}")
            if not ok:
                log("🛑 Upload aborted: another upload is inside the spacing floor.")
                return {"status": "blocked_by_candle_gate", "reason": spacing_msg, "video_path": str(video_path)}

        # 1. Connect to API or check cached state for Candle Gate
        youtube = None
        if not dry_run:
            try:
                log("🚀 Connecting to YouTube Data API v3...")
                youtube = build_youtube_client()
            except Exception as e:
                log(f"Warning: Could not build live YouTube client: {e}")

        can_upload, gate_msg = self.check_candle_gate(
            force=force,
            youtube_client=youtube,
            auto_timer=auto_timer,
            sleep_fn=sleep_fn,
        )
        log(f"🚦 Candle Gate: {gate_msg}")
        if not can_upload and not force:
            log("🛑 Upload aborted by Candle Gate to prevent algorithm suppression.")
            return {
                "status": "blocked_by_candle_gate",
                "reason": gate_msg,
                "video_path": str(video_path),
            }

        # 2. Dry Run Mode
        if dry_run:
            simulated_id = f"dry_run_{int(time.time())}"
            simulated_url = f"https://youtube.com/shorts/{simulated_id}"
            log(f"🔍 [DRY-RUN] Simulated successful upload to @woosclips: {simulated_url}")
            return {
                "status": "dry_run_success",
                "video_id": simulated_id,
                "url": simulated_url,
                "title": title,
                "privacy": privacy_status,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }

        # 3. Live API Upload
        if youtube is None:
            youtube = build_youtube_client()

        body = {
            "snippet": {
                "title": title,
                "description": description,
                "tags": tags,
                "categoryId": category_id,
            },
            "status": {
                "privacyStatus": privacy_status,
                "selfDeclaredMadeForKids": False,
            },
        }

        from googleapiclient.http import MediaFileUpload
        media = MediaFileUpload(
            str(video_path),
            mimetype="video/mp4",
            chunksize=1024 * 1024 * 8,  # 8MB chunk size
            resumable=True,
        )

        log("📤 Uploading video stream to YouTube...")
        request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)

        response = _upload_resumable(request, sleep_fn=sleep_fn, log_fn=log)

        video_id = response.get("id")
        video_url = f"https://youtube.com/shorts/{video_id}"
        log(f"🎉 Short successfully uploaded to channel! ID: {video_id} -> {video_url}")

        # 4. Save to History
        self._record_history({
            "video_id": video_id,
            "source_video_id": source_video_id,
            "title": title,
            "url": video_url,
            "creator": creator_id,
            "video_path": str(video_path.name),
            "privacy": privacy_status,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "uploaded",
        })

        return {
            "status": "uploaded",
            "video_id": video_id,
            "source_video_id": source_video_id,
            "url": video_url,
            "title": title,
            "privacy": privacy_status,
        }

    def _record_history(self, entry: Dict[str, Any]) -> None:
        history_file = self.history_file
        if history_file.exists():
            try:
                history = json.loads(history_file.read_text(encoding="utf-8"))
            except Exception as exc:
                raise RuntimeError(
                    f"refusing to overwrite unreadable upload history: {history_file}: {exc}"
                ) from exc
        else:
            history = []

        if not isinstance(history, list):
            raise RuntimeError(
                f"refusing to overwrite invalid upload history (expected a JSON list): {history_file}"
            )

        history.append(entry)
        history_file.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=history_file.parent,
            prefix=f".{history_file.name}.",
            suffix=".tmp",
        )
        tmp_path = Path(tmp_name)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp:
                tmp.write(json.dumps(history, indent=2))
                tmp.write("\n")
                tmp.flush()
                os.fsync(tmp.fileno())
            os.replace(tmp_path, history_file)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise


def main():
    parser = argparse.ArgumentParser(description="Hypit Tested&Proved YouTube Uploader")
    parser.add_argument("--video", type=Path, default=Path("output/hypit_mrbeast_short.mp4"), help="Path to video file")
    parser.add_argument("--metadata", type=Path, default=Path("metadata.json"), help="Path to metadata JSON")
    parser.add_argument("--creator", type=str, default="mrbeast", help="Creator ID from creator_catalog.json")
    parser.add_argument("--source-id", type=str, help="Original YouTube source video ID that was clipped")
    parser.add_argument("--title", type=str, help="Custom formatted title override")
    parser.add_argument("--privacy", choices=["public", "unlisted", "private"], default="public", help="Upload privacy status")
    parser.add_argument("--dry-run", action="store_true", help="Simulate upload without calling YouTube API")
    parser.add_argument("--force", action="store_true", help="Bypass 5k views/hour candle gate")
    args = parser.parse_args()

    uploader = YouTubeUploader()

    # Fallback paths if default video doesn't exist in output/
    video_path = args.video
    if not video_path.exists():
        fallback = Path("/storage/emulated/0/Download/hypit_mrbeast_escape_100_cops.mp4")
        if fallback.exists():
            video_path = fallback

    try:
        result = uploader.upload(
            video_path=video_path,
            metadata_path=args.metadata,
            creator_id=args.creator,
            privacy_status=args.privacy,
            dry_run=args.dry_run,
            force=args.force,
            source_video_id=args.source_id,
            custom_title=args.title,
        )
        print(json.dumps(result, indent=2))
        if result.get("status") == "blocked_by_candle_gate":
            sys.exit(2)
    except Exception as e:
        log(f"Fatal error during upload: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
