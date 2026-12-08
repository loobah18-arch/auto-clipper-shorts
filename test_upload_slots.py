#!/usr/bin/env python3
"""
Unit tests for the US peak-hour publish slots (upload_slots.py) and the
slot-aware pre-flight decision. No network, no sleeping, no publishing.
"""

import json
import re
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

import upload_slots as us
from candle_gate import MIN_UPLOAD_SPACING_HOURS
from preflight_gate import decide_slot

ET = ZoneInfo("America/New_York")
UTC = timezone.utc
ROOT = Path(__file__).resolve().parent
WORKFLOW = ROOT / ".github" / "workflows" / "hypit_render.yml"


def utc(*a):
    return datetime(*a, tzinfo=UTC)


class TestSlotConfig(unittest.TestCase):

    def test_uploads_per_day_follows_spacing_gate(self):
        self.assertAlmostEqual(MIN_UPLOAD_SPACING_HOURS, 23 + 20 / 60)   # 23h20m floor
        self.assertEqual(us.uploads_per_day(), 1)   # count kept: 1/day
        self.assertEqual(us.uploads_per_day(24.0), 1)
        self.assertEqual(us.uploads_per_day(12), 2)
        self.assertEqual(us.uploads_per_day(6), 4)
        self.assertEqual(us.uploads_per_day(1), 4)  # capped at the slot list

    def test_slot_order_of_use(self):
        self.assertEqual([s.strftime("%H:%M") for s in us.SLOT_ORDER], ["15:00", "21:00", "12:00", "18:00"])
        self.assertEqual([s.strftime("%H:%M") for s in us.active_slots()], ["15:00"])
        self.assertEqual([s.strftime("%H:%M") for s in us.active_slots(2)], ["15:00", "21:00"])

    def test_jitter_bounded_and_deterministic(self):
        seen = set()
        for i in range(800):
            d = date(2026, 1, 1) + timedelta(days=i)
            for s in us.SLOT_ORDER:
                j = us.jitter_minutes(d, s)
                self.assertLessEqual(abs(j), 20)
                self.assertEqual(j, us.jitter_minutes(d, s))
                seen.add(j)
        self.assertEqual(seen, set(range(-20, 21)))  # covers the whole +/-20 range

    def test_all_slots_two_hours_apart_after_jitter(self):
        for i in range(400):
            d = date(2026, 1, 1) + timedelta(days=i)
            times = sorted(us.slot_center(d, s) + timedelta(minutes=us.jitter_minutes(d, s)) for s in us.SLOT_ORDER)
            for a, b in zip(times, times[1:]):
                self.assertGreaterEqual(b - a, timedelta(hours=2))


class TestDST(unittest.TestCase):

    def test_slot_utc_moves_with_dst(self):
        self.assertEqual(us.slot_center(date(2026, 7, 15), us.SLOT_ORDER[0]).astimezone(UTC).hour, 19)  # EDT
        self.assertEqual(us.slot_center(date(2026, 12, 15), us.SLOT_ORDER[0]).astimezone(UTC).hour, 20)  # EST

    def test_transition_days(self):
        # 2026-11-01 fall back, 2027-03-14 spring forward (both at 02:00 ET)
        self.assertEqual(us.slot_center(date(2026, 10, 31), us.SLOT_ORDER[0]).astimezone(UTC).hour, 19)
        self.assertEqual(us.slot_center(date(2026, 11, 1), us.SLOT_ORDER[0]).astimezone(UTC).hour, 20)
        self.assertEqual(us.slot_center(date(2027, 3, 13), us.SLOT_ORDER[0]).astimezone(UTC).hour, 20)
        self.assertEqual(us.slot_center(date(2027, 3, 14), us.SLOT_ORDER[0]).astimezone(UTC).hour, 19)
        for d in (date(2026, 11, 1), date(2027, 3, 14)):
            p = us.plan_next(datetime.combine(d, datetime.min.time(), tzinfo=ET))
            self.assertEqual(p.day, d)
            self.assertEqual(p.target.astimezone(ET).date(), d)
            self.assertLessEqual(abs(p.target - p.center), timedelta(minutes=20))


class TestPlanNext(unittest.TestCase):

    def test_target_inside_window_without_spacing_pressure(self):
        now = utc(2026, 12, 3, 12, 0)
        p = us.plan_next(now, now - timedelta(hours=40))
        self.assertEqual(p.slot, "15:00 ET")
        self.assertEqual(p.day, date(2026, 12, 3))
        self.assertTrue(p.window_start <= p.target <= p.window_end)
        self.assertEqual(p.target, p.jittered)

    def test_spacing_is_a_hard_floor(self):
        for i in range(120):
            d = date(2026, 1, 1) + timedelta(days=i)
            last = us.slot_center(d, us.SLOT_ORDER[0]) + timedelta(minutes=us.jitter_minutes(d, us.SLOT_ORDER[0]))
            p = us.plan_next(last + timedelta(hours=20), last)
            self.assertGreaterEqual(p.target - last, timedelta(hours=23, minutes=20))
            self.assertTrue(p.window_start <= p.target <= p.window_end)  # floor never pushes past +20
            self.assertLessEqual(p.target, p.window_end + timedelta(minutes=us.SPACING_OVERFLOW_MINUTES))

    def test_spacing_overflow_rolls_to_next_day(self):
        d = date(2026, 12, 3)
        center = us.slot_center(d, us.SLOT_ORDER[0])
        last = center + timedelta(minutes=95)  # next day's due (+55) is past +20 +30
        p = us.plan_next(last + timedelta(hours=2), last)
        self.assertEqual(p.day, d + timedelta(days=2))

    def test_recent_upload_blocks_today(self):
        now = utc(2026, 12, 3, 18, 0)  # 13:00 EST
        p = us.plan_next(now, now - timedelta(hours=2))
        self.assertEqual(p.day, date(2026, 12, 4))

    def test_late_run_never_publishes_after_window(self):
        d = date(2026, 12, 3)
        late = us.slot_center(d, us.SLOT_ORDER[0]) + timedelta(minutes=55)
        p = us.plan_next(late, None)
        self.assertEqual(p.day, d + timedelta(days=1))
        inside = us.slot_center(d, us.SLOT_ORDER[0]) + timedelta(minutes=19)
        p2 = us.plan_next(inside, None)
        self.assertEqual(p2.day, d)
        self.assertEqual(p2.publish_at(inside), max(p2.target, inside))


class TestWait(unittest.TestCase):

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.hist = Path(self.tmp.name) / "h.json"

    def tearDown(self):
        self.tmp.cleanup()

    def _clock(self, start):
        state = {"t": start, "slept": 0.0}
        def now():
            return state["t"]
        def sleep(s):
            state["slept"] += s
            state["t"] += timedelta(seconds=s)
        return state, now, sleep

    def test_waits_until_target_within_budget(self):
        start = utc(2026, 12, 3, 19, 0)  # 14:00 EST, slot 15:00 EST
        self.hist.write_text(json.dumps([{"video_id": "abc", "status": "uploaded",
                                          "timestamp": (start - timedelta(hours=30)).isoformat()}]))
        state, now, sleep = self._clock(start)
        res = us.wait_for_slot(self.hist, start.timestamp() - 600, 110, 12, now, sleep, log=lambda m: None)
        self.assertTrue(res["publish"])
        target = datetime.fromisoformat(res["target_utc"].replace("Z", "+00:00"))
        self.assertAlmostEqual(state["t"].timestamp(), target.timestamp(), delta=1)

    def test_defers_when_slot_beyond_job_budget(self):
        start = utc(2026, 12, 3, 16, 0)  # 4h before the slot
        state, now, sleep = self._clock(start)
        res = us.wait_for_slot(self.hist, start.timestamp(), 110, 12, now, sleep, log=lambda m: None)
        self.assertFalse(res["publish"])
        self.assertEqual(state["slept"], 0)

    def test_defers_when_fresh_history_shows_todays_upload(self):
        start = utc(2026, 12, 3, 19, 50)
        self.hist.write_text(json.dumps([{"video_id": "other", "status": "uploaded",
                                          "timestamp": (start - timedelta(minutes=5)).isoformat()}]))
        state, now, sleep = self._clock(start)
        res = us.wait_for_slot(self.hist, start.timestamp(), 110, 12, now, sleep, log=lambda m: None)
        self.assertFalse(res["publish"])


class TestPreflightSlot(unittest.TestCase):

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.hist = Path(self.tmp.name) / "h.json"
        self.hist.write_text(json.dumps([{"video_id": "abc", "status": "uploaded",
                                          "timestamp": "2026-12-02T01:00:00+00:00"}]))

    def tearDown(self):
        self.tmp.cleanup()

    def test_proceeds_inside_lead(self):
        p = us.plan_next(utc(2026, 12, 3, 12), None)
        res = decide_slot(self.hist, p.target - timedelta(minutes=45))
        self.assertTrue(res["proceed"])
        self.assertEqual(res["slot"], "15:00 ET")

    def test_far_slot_arms_timer_at_target_minus_lead(self):
        p = us.plan_next(utc(2026, 12, 3, 12), None)
        now = p.target - timedelta(hours=4)
        res = decide_slot(self.hist, now)
        self.assertFalse(res["proceed"])
        self.assertEqual(res["remaining_seconds"], 3 * 3600)
        self.assertEqual(res["due_at"], (p.target - timedelta(hours=1)).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"))


class TestWorkflowCron(unittest.TestCase):
    """Each active slot has a cron that fires before it in both EST and EDT,
    and the render job timeout matches the cap the slot wait uses."""

    def setUp(self):
        self.text = WORKFLOW.read_text(encoding="utf-8")

    def crons(self):
        out = []
        for expr in re.findall(r"cron:\s*'([^']+)'", self.text):
            minute, hour = expr.split()[:2]
            for h in hour.split(","):
                for m in minute.split(","):
                    out.append(int(h) * 60 + int(m))
        return out

    def test_cron_before_each_active_slot_in_est_and_edt(self):
        crons = self.crons()
        lead = us.PROCEED_LEAD_MINUTES
        for d in (date(2026, 7, 15), date(2026, 12, 15)):  # EDT, EST
            for s in us.active_slots():
                center = us.slot_center(d, s).astimezone(UTC)
                c = center.hour * 60 + center.minute
                w_start = c - us.JITTER_MINUTES
                # a cron that can proceed directly (<= lead before the window)
                direct = [x for x in crons if w_start - lead <= x < c]
                self.assertTrue(direct, f"no direct cron before {s} on {d}")
                # frequent check-ups cover the whole proceed window (no long-wait timer)
                window = [x for x in crons if w_start - lead - 15 <= x <= c]
                self.assertGreaterEqual(len(window), 5, f"too few check crons covering {s} on {d}")

    def test_timeout_matches_wait_cap(self):
        m = re.search(r"hypit_build_render_and_publish:.*?timeout-minutes:\s*(\d+).*?JOB_TIMEOUT_MINUTES:\s*(\d+)",
                      self.text, re.S)
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1), m.group(2))
        self.assertGreaterEqual(int(m.group(1)), 35 + us.PROCEED_LEAD_MINUTES + 12)

    def test_title_probe_is_bounded(self):
        line = next(l for l in self.text.splitlines() if "REAL_TITLE=$(" in l)
        self.assertIn("timeout ", line)
        self.assertIn("--playlist-items 1", line)


if __name__ == "__main__":
    unittest.main()
