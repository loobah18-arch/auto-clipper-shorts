import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from youtube_upload import build_metadata, check_daily_spacing, upload_short


class TestYouTubeUpload(unittest.TestCase):
    def test_spacing_blocks_same_et_day_and_under_20h(self):
        with tempfile.TemporaryDirectory() as tmp:
            hist = Path(tmp) / "upload_history.json"
            now = datetime(2026, 12, 13, 19, 0, tzinfo=timezone.utc)  # 2:00 PM EST on Dec 13

            # Same ET day -> blocked
            hist.write_text(json.dumps([
                {"video_id": "v1", "timestamp": (now - timedelta(hours=3)).isoformat(), "status": "uploaded"}
            ]))
            ok, _ = check_daily_spacing(hist, now=now)
            self.assertFalse(ok)

            # Yesterday ET, but only 15h ago -> blocked
            hist.write_text(json.dumps([
                {"video_id": "v1", "timestamp": (now - timedelta(hours=15)).isoformat(), "status": "uploaded"}
            ]))
            ok, _ = check_daily_spacing(hist, now=now)
            self.assertFalse(ok)

            # Yesterday ET, 24h ago -> allowed
            hist.write_text(json.dumps([
                {"video_id": "v1", "timestamp": (now - timedelta(hours=24)).isoformat(), "status": "uploaded"}
            ]))
            ok, _ = check_daily_spacing(hist, now=now)
            self.assertTrue(ok)

    def test_build_metadata_and_dry_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            video = t / "ep.mp4"
            video.write_bytes(b"fake")
            story = t / "story.json"
            story.write_text(json.dumps({
                "title": "Kindness Takes Flight",
                "shots": [{"line": "In this town, kind acts lift houses."}],
            }))
            hist = t / "upload_history.json"
            hist.write_text("[]")

            title, desc, tags = build_metadata(json.loads(story.read_text()))
            self.assertEqual(title, "Kindness Takes Flight #shorts")
            self.assertIn("kind acts lift houses", desc)
            self.assertIn("shorts", tags)

            res = upload_short(video, story_path=story, history_file=hist, dry_run=True)
            self.assertEqual(res["status"], "dry_run")
            self.assertEqual(res["privacy"], "public")

            _, crime_desc, crime_tags = build_metadata({
                "title": "Alcatraz Break",
                "caseInfo": {"title": "1962 Escape From Alcatraz", "pov": "inmate witness"},
                "shots": [{"line": "In 1962, sharpened spoons carved the vents."}],
            })
            self.assertIn("1962 Escape From Alcatraz", crime_desc)
            self.assertIn("true crime", crime_tags)


if __name__ == "__main__":
    unittest.main()
