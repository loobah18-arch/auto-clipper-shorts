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


if __name__ == "__main__":
    unittest.main()
