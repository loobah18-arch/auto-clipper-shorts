import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import daily_catchup as catchup

UTC = timezone.utc


def upload_at(value: datetime, video_id: str = "abc", status: str = "uploaded"):
    return {
        "video_id": video_id,
        "status": status,
        "timestamp": value.astimezone(UTC).isoformat(),
    }


class DailyCatchupTests(unittest.TestCase):
    def test_dispatches_in_evening_when_day_is_empty_and_pipeline_idle(self):
        now = datetime(2026, 12, 10, 23, 30, tzinfo=UTC)  # 18:30 EST
        old = upload_at(datetime(2026, 12, 9, 20, tzinfo=UTC))
        self.assertTrue(catchup.should_dispatch(now, [old], active_pipeline=False))

    def test_does_not_dispatch_before_end_of_day(self):
        now = datetime(2026, 12, 10, 18, tzinfo=UTC)  # 13:00 EST
        self.assertFalse(catchup.should_dispatch(now, [], active_pipeline=False))

    def test_does_not_dispatch_when_upload_already_happened_today(self):
        now = datetime(2026, 12, 10, 23, 30, tzinfo=UTC)
        today_et = datetime(2026, 12, 10, 19, tzinfo=UTC)  # 14:00 EST
        self.assertFalse(catchup.should_dispatch(now, [upload_at(today_et)], active_pipeline=False))

    def test_uses_america_new_york_day_not_utc_day(self):
        # 03:30 UTC Dec 11 is still 22:30 Dec 10 in New York.
        now = datetime(2026, 12, 11, 3, 30, tzinfo=UTC)
        uploaded = upload_at(datetime(2026, 12, 10, 19, tzinfo=UTC))
        self.assertTrue(catchup.uploaded_today([uploaded], now))

    def test_does_not_dispatch_while_pipeline_is_active(self):
        now = datetime(2026, 12, 10, 23, 30, tzinfo=UTC)
        self.assertFalse(catchup.should_dispatch(now, [], active_pipeline=True))

    def test_does_not_dispatch_when_youtube_already_has_video_today(self):
        now = datetime(2026, 12, 10, 23, 30, tzinfo=UTC)
        self.assertFalse(catchup.should_dispatch(
            now, [], active_pipeline=False, already_uploaded_on_youtube=True
        ))

    def test_ignores_dry_run_failed_and_invalid_records(self):
        now = datetime(2026, 12, 10, 23, 30, tzinfo=UTC)
        records = [
            upload_at(now - timedelta(minutes=30), video_id="dry_run_1"),
            upload_at(now - timedelta(minutes=30), status="failed"),
            {"video_id": "x", "status": "uploaded", "timestamp": "not-a-time"},
            {"video_id": "x", "status": "uploaded", "timestamp": None},
            None,
        ]
        self.assertFalse(catchup.uploaded_today(records, now))
        self.assertTrue(catchup.should_dispatch(now, records, active_pipeline=False))

    def test_z_timestamps_are_supported(self):
        now = datetime(2026, 12, 10, 23, 30, tzinfo=UTC)
        record = upload_at(now - timedelta(minutes=30))
        record["timestamp"] = record["timestamp"].replace("+00:00", "Z")
        self.assertTrue(catchup.uploaded_today([record], now))

    def test_catchup_dispatches_different_creator(self):
        with patch.dict(catchup.os.environ, {"CATCHUP_CREATOR": "mrbeast"}):
            with patch.object(catchup.subprocess, "run") as run:
                catchup.dispatch("owner/repo", "main")
        args = run.call_args.args[0]
        self.assertIn("creator=mrbeast", args)
        self.assertNotIn("creator=auto", args)
        self.assertIn("upload_to_youtube=true", args)
        self.assertIn("force_upload=false", args)
        run.assert_called_once()


if __name__ == "__main__":
    unittest.main()
