#!/usr/bin/env python3
"""
Unit tests for YouTube Uploader Engine & Tested&Proved Packaging.
Validates formatting, Candle Gate enforcement, and dry-run flows.
"""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from youtube_uploader import YouTubeUploader, resolve_next_creator_rotation

ROOT_DIR = Path(__file__).resolve().parent


class TestYouTubeUploader(unittest.TestCase):

    def setUp(self):
        self.test_history = ROOT_DIR / "test_upload_history.json"
        self.uploader = YouTubeUploader(history_file=self.test_history)

    def tearDown(self):
        if self.test_history.exists():
            self.test_history.unlink()

    def test_title_formatting(self):
        title_raw = "Can He Escape 100 Real Cops For $500,000?"
        mrbeast_title = self.uploader.format_title(title_raw, creator_id="mrbeast")
        self.assertIn("(@MrBeast/YT)", mrbeast_title)
        self.assertIn("😳😳", mrbeast_title)

        speed_title = self.uploader.format_title(title_raw, creator_id="ishowspeed")
        self.assertIn("(@IShowSpeed/YT)", speed_title)
        self.assertIn("⚡🔥", speed_title)

        ruhi_title = self.uploader.format_title(title_raw, creator_id="ruhi_cenet")
        self.assertIn("(@ruhicenetdocs/YT)", ruhi_title)
        self.assertIn("🥶🚨", ruhi_title)

    def test_description_formatting(self):
        desc = self.uploader.format_description(
            raw_description="A crazy challenge",
            creator_id="nileblue",
            metadata={"stages": {"hook": "Hook step", "payoff": "Payoff step"}},
        )
        self.assertIn("NileRed", desc)
        self.assertIn("Transformative Value-Add & Fair Use", desc)
        self.assertIn("#shorts", desc)
        self.assertIn("Hook step", desc)

    def test_run_timer_mock_sleep(self):
        sleep_calls = []
        mock_sleep = lambda s: sleep_calls.append(s)
        self.uploader.run_timer(seconds=1800, interval=600, sleep_fn=mock_sleep)
        self.assertEqual(sum(sleep_calls), 1800)
        self.assertEqual(len(sleep_calls), 3)

    def test_resolve_next_creator_rotation(self):
        # Empty history defaults to the NileRed-first rotation (the channel's niche)
        res = resolve_next_creator_rotation(history_file=self.test_history)
        self.assertEqual(res["creator_id"], "nileblue")

        # After nileblue, next in rotation is mrbeast
        self.test_history.write_text(json.dumps([{"creator": "nileblue", "video_id": "test1"}]), encoding="utf-8")
        res2 = resolve_next_creator_rotation(history_file=self.test_history)
        self.assertEqual(res2["creator_id"], "mrbeast")
        self.assertEqual(res2["output_filename"], "hypit_mrbeast_short.mp4")

        # After the last creator in the catalog, it loops back to nileblue
        last = list(json.loads((ROOT_DIR / "creator_catalog.json").read_text(encoding="utf-8"))["creators"])[-1]
        self.test_history.write_text(json.dumps([{"creator": last, "video_id": "test2"}]), encoding="utf-8")
        res3 = resolve_next_creator_rotation(history_file=self.test_history)
        self.assertEqual(res3["creator_id"], "nileblue")

    def test_dry_run_upload_and_history(self):
        video_sample = ROOT_DIR / "test_sample_video.mp4"
        video_sample.write_bytes(b"dummy mp4 content")
        try:
            res = self.uploader.upload(
                video_path=video_sample,
                creator_id="mrbeast",
                dry_run=True,
                force=True,
            )
            self.assertEqual(res["status"], "dry_run_success")
            self.assertIn("https://youtube.com/shorts/", res["url"])
            self.assertIn("(@MrBeast/YT)", res["title"])
        finally:
            if video_sample.exists():
                video_sample.unlink()


class TestUploadHistorySafety(unittest.TestCase):

    def test_append_preserves_existing_entries(self):
        with tempfile.TemporaryDirectory() as tmp:
            history = Path(tmp) / "upload_history.json"
            history.write_text(json.dumps([{"video_id": "old"}]), encoding="utf-8")
            uploader = YouTubeUploader(history_file=history)
            uploader._record_history({"video_id": "new"})
            records = json.loads(history.read_text(encoding="utf-8"))
            self.assertEqual([r["video_id"] for r in records], ["old", "new"])

    def test_unreadable_or_invalid_history_is_never_reset(self):
        for content in ("", "{broken", '{"old": true}', "[]]"):
            with self.subTest(content=content), tempfile.TemporaryDirectory() as tmp:
                history = Path(tmp) / "upload_history.json"
                history.write_text(content, encoding="utf-8")
                before = history.read_bytes()
                uploader = YouTubeUploader(history_file=history)
                with self.assertRaises(RuntimeError):
                    uploader._record_history({"video_id": "new"})
                self.assertEqual(history.read_bytes(), before)

    def test_valid_json_but_wrong_type_is_never_reset(self):
        with tempfile.TemporaryDirectory() as tmp:
            history = Path(tmp) / "upload_history.json"
            history.write_text('{"old": true}', encoding="utf-8")
            before = history.read_bytes()
            uploader = YouTubeUploader(history_file=history)
            with self.assertRaises(RuntimeError):
                uploader._record_history({"video_id": "new"})
            self.assertEqual(history.read_bytes(), before)

    def test_failed_replace_leaves_original_and_no_temp_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            history = Path(tmp) / "upload_history.json"
            history.write_text(json.dumps([{"video_id": "old"}]), encoding="utf-8")
            before = history.read_bytes()
            uploader = YouTubeUploader(history_file=history)
            with patch("youtube_uploader.os.replace", side_effect=OSError("simulated failure")):
                with self.assertRaises(OSError):
                    uploader._record_history({"video_id": "new"})
            self.assertEqual(history.read_bytes(), before)
            self.assertEqual(list(Path(tmp).glob("*.tmp")), [])


class _FakeRequest:
    def __init__(self, response):
        self.response = response

    def execute(self):
        return self.response


class _FakeChannels:
    def list(self, **_kwargs):
        return _FakeRequest({"items": [{"contentDetails": {"relatedPlaylists": {"uploads": "uploads"}}}]})


class _FakePlaylistItems:
    def __init__(self, items):
        self.items = items

    def list(self, **_kwargs):
        return _FakeRequest({"items": self.items})


class _FakeYouTube:
    def __init__(self, items):
        self.playlist = _FakePlaylistItems(items)

    def channels(self):
        return _FakeChannels()

    def playlistItems(self):
        return self.playlist


class TestYoutubeUploadsToday(unittest.TestCase):

    def test_finds_only_video_published_on_current_et_day(self):
        from youtube_uploader import find_youtube_uploads_today

        items = [
            {
                "id": "today-playlist-item",
                "snippet": {
                    "title": "Today",
                    "publishedAt": "2026-12-09T00:00:00Z",
                    "videoPublishedAt": "2026-12-10T19:00:00Z",
                    "resourceId": {"videoId": "today_video"},
                },
            },
            {
                "id": "yesterday-playlist-item",
                "snippet": {
                    "title": "Yesterday",
                    "publishedAt": "2026-12-10T19:00:00Z",
                    "videoPublishedAt": "2026-12-09T19:00:00Z",
                    "resourceId": {"videoId": "yesterday_video"},
                },
            },
        ]
        now = __import__("datetime").datetime(
            2026, 12, 10, 23, 30, tzinfo=__import__("datetime").timezone.utc
        )
        results = find_youtube_uploads_today(_FakeYouTube(items), now)
        self.assertEqual([r["video_id"] for r in results], ["today_video"])


if __name__ == "__main__":
    unittest.main()


from youtube_uploader import _is_retryable_upload_error, _upload_resumable


class _FakeStatus:
    def progress(self):
        return 0.5


class _FakeUploadRequest:
    def __init__(self, failures, error_factory=None):
        self.failures = list(failures)
        self.error_factory = error_factory or (lambda: ConnectionError("temporary network drop"))
        self.calls = 0

    def next_chunk(self):
        self.calls += 1
        if self.failures:
            self.failures.pop(0)
            raise self.error_factory()
        return _FakeStatus(), {"id": "abc123"}


class TestResumableUploadRetry(unittest.TestCase):

    def test_retries_same_request_on_temporary_error(self):
        req = _FakeUploadRequest([1, 1])
        sleeps = []
        resp = _upload_resumable(req, sleep_fn=sleeps.append, max_retries=5)
        self.assertEqual(resp["id"], "abc123")
        self.assertEqual(req.calls, 3)
        self.assertEqual(sleeps, [5, 10])

    def test_permanent_error_is_not_retried(self):
        class PermissionTimeoutError(Exception):
            pass

        # A generic non-retryable error type must surface immediately.
        req = _FakeUploadRequest([1, 1], error_factory=lambda: ValueError("bad request"))
        with self.assertRaises(ValueError):
            _upload_resumable(req, sleep_fn=lambda _s: None, max_retries=5)
        self.assertEqual(req.calls, 1)

    def test_gives_up_after_bounded_retries(self):
        req = _FakeUploadRequest([1] * 10)
        with self.assertRaises(ConnectionError):
            _upload_resumable(req, sleep_fn=lambda _s: None, max_retries=3)
        self.assertEqual(req.calls, 4)

    def test_retryable_http_status_detection(self):
        class FakeResp:
            status = 503

        class FakeHttpError(Exception):
            resp = FakeResp()

        self.assertTrue(_is_retryable_upload_error(FakeHttpError("x")))
        self.assertFalse(_is_retryable_upload_error(ValueError("x")))
        self.assertTrue(_is_retryable_upload_error(TimeoutError("x")))
