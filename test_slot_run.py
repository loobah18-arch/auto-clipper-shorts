#!/usr/bin/env python3
"""
Tests for the `slot_run` workflow_dispatch input (a manual dispatch that runs
exactly like a scheduled run), the sturdier cron set, and the 23h20m spacing
floor. No network, no sleeping, no publishing: every clock is faked.

The double-upload tests replay a whole day of runs (scheduled crons, slot_run
dispatches, timer dispatches) through the real gate code: preflight_gate.
decide_slot -> exact-due timer -> render -> upload_slots.wait_for_slot ->
YouTubeUploader.check_history_spacing -> history write. Render jobs are
serialised the way the workflow's concurrency group serialises them.
"""

import heapq
import json
import os
import re
import subprocess
import tempfile
import unittest
from datetime import date, datetime, time as dtime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

import yaml

import candle_gate
import upload_slots as us
from preflight_gate import decide_slot
from youtube_uploader import YouTubeUploader

ET = us.ET
UTC = timezone.utc
ROOT = Path(__file__).resolve().parent
WORKFLOW = ROOT / ".github" / "workflows" / "hypit_render.yml"
FLOOR = timedelta(hours=23, minutes=20)
TIMER_MAX_SECONDS = 21300  # exact_due_timer arms only up to this far out
RENDER = timedelta(minutes=35)
UPLOAD = timedelta(minutes=2)
JOB_TIMEOUT = 110


def load_workflow():
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))


# ---------------------------------------------------------------------------
# Tiny evaluator for the GitHub expressions this workflow uses in `if:`/env
# (==, !=, &&, ||, !, dotted contexts, 'strings', true/false). && and ||
# return operands like GitHub does, so `x && a || b` behaves the same.
# ---------------------------------------------------------------------------
_TOK = re.compile(r"\s*(?:(?P<str>'[^']*')|(?P<op>==|!=|&&|\|\||!|\(|\))|(?P<id>[A-Za-z_][\w.\-]*))")


def gh_eval(expr: str, ctx: dict):
    expr = expr.strip()
    if expr.startswith("${{") and expr.endswith("}}"):
        expr = expr[3:-2]
    toks, pos = [], 0
    while pos < len(expr):
        m = _TOK.match(expr, pos)
        if not m or m.end() == pos:
            if expr[pos:].strip() == "":
                break
            raise ValueError(f"cannot parse {expr[pos:]!r}")
        pos = m.end()
        if m.group("str") is not None:
            toks.append(("v", m.group("str")[1:-1]))
        elif m.group("op"):
            toks.append(("op", m.group("op")))
        else:
            name = m.group("id")
            if name in ("true", "false"):
                toks.append(("v", name == "true"))
            else:
                cur = ctx
                for part in name.split("."):
                    cur = cur.get(part) if isinstance(cur, dict) else None
                toks.append(("v", cur))
    i = 0

    def peek():
        return toks[i] if i < len(toks) else (None, None)

    def take():
        nonlocal i
        i += 1
        return toks[i - 1]

    def truthy(v):
        return v not in (None, False, "", 0)

    def eq(a, b):
        if isinstance(a, bool) and isinstance(b, str) or isinstance(b, bool) and isinstance(a, str):
            return False  # true == 'true' is false in GitHub (number coercion -> NaN)
        return (a if a is not None else "") == (b if b is not None else "")

    def primary():
        k, v = take()
        if k == "op" and v == "!":
            return not truthy(primary())
        if k == "op" and v == "(":
            r = orx()
            take()
            return r
        return v

    def cmp():
        left = primary()
        while peek() in (("op", "=="), ("op", "!=")):
            op = take()[1]
            right = primary()
            left = eq(left, right) if op == "==" else not eq(left, right)
        return left

    def andx():
        left = cmp()
        while peek() == ("op", "&&"):
            take()
            right = cmp()
            left = right if truthy(left) else left
        return left

    def orx():
        left = andx()
        while peek() == ("op", "||"):
            take()
            right = andx()
            left = left if truthy(left) else right
        return left

    return orx()


def run_mode_step(event, from_timer="", slot_run=""):
    """Run the workflow's real 'Resolve run mode' bash step; return slot_mode."""
    wf = load_workflow()
    step = next(s for s in wf["jobs"]["preflight_gate"]["steps"] if s.get("id") == "mode")
    with tempfile.NamedTemporaryFile("r", suffix=".out", delete=False) as out:
        path = out.name
    try:
        env = {**os.environ, "EVENT_NAME": event, "FROM_TIMER": from_timer, "SLOT_RUN": slot_run,
               "GITHUB_OUTPUT": path}
        subprocess.run(["bash", "-c", step["run"]], env=env, check=True, capture_output=True)
        return dict(l.split("=", 1) for l in Path(path).read_text().split())["slot_mode"]
    finally:
        os.unlink(path)


class TestSlotRunInput(unittest.TestCase):

    def setUp(self):
        self.wf = load_workflow()
        self.jobs = self.wf["jobs"]
        self.render = {s.get("name", ""): s for s in self.jobs["hypit_build_render_and_publish"]["steps"]}

    def step(self, prefix):
        return next(v for k, v in self.render.items() if k.startswith(prefix))

    def test_input_declared_boolean_default_false(self):
        inputs = self.wf[True]["workflow_dispatch"]["inputs"]  # YAML 1.1 reads `on` as True
        self.assertIn("slot_run", inputs)
        self.assertEqual(inputs["slot_run"]["type"], "boolean")
        self.assertIs(inputs["slot_run"]["default"], False)
        self.assertIs(inputs["slot_run"]["required"], False)

    def test_mode_step_matches_schedule(self):
        self.assertEqual(run_mode_step("schedule"), "true")
        self.assertEqual(run_mode_step("workflow_dispatch", "false", "true"), "true")
        self.assertEqual(run_mode_step("workflow_dispatch", "true", "false"), "true")
        self.assertEqual(run_mode_step("workflow_dispatch", "false", "false"), "false")
        self.assertEqual(run_mode_step("workflow_dispatch", "", ""), "false")

    def test_preflight_gate_not_bypassed_in_slot_mode(self):
        gate = next(s for s in self.jobs["preflight_gate"]["steps"] if s.get("id") == "gate")
        expr = gate["env"]["PREFLIGHT_BYPASS"]
        self.assertIn("slot_mode", expr)
        self.assertFalse(gh_eval(expr, {"steps": {"mode": {"outputs": {"slot_mode": "true"}}}}))
        self.assertTrue(gh_eval(expr, {"steps": {"mode": {"outputs": {"slot_mode": "false"}}}}))
        self.assertEqual(self.jobs["preflight_gate"]["outputs"]["slot_mode"], "${{ steps.mode.outputs.slot_mode }}")

    def _ctx(self, slot_mode, event="workflow_dispatch", publish="", **inputs):
        base = {"upload_to_youtube": True, "privacy_status": "public", "force_upload": False,
                "creator": "auto", "video_url": "", "manifest": "", "output_filename": "",
                "from_timer": False, "slot_run": False}
        base.update(inputs)
        if event == "schedule":
            base = {}  # scheduled runs have no inputs
        return {"github": {"event_name": event}, "inputs": base,
                "needs": {"preflight_gate": {"outputs": {"slot_mode": slot_mode}}},
                "steps": {"slot": {"outputs": {"publish": publish}}}}

    def test_slot_wait_runs_for_schedule_and_slot_run_only(self):
        cond = self.step("🇺🇸 Wait for US Peak-Hour Slot")["if"]
        self.assertTrue(gh_eval(cond, self._ctx("true", "schedule")))
        self.assertTrue(gh_eval(cond, self._ctx("true", slot_run=True)))
        self.assertFalse(gh_eval(cond, self._ctx("false")))

    def test_publish_condition_same_as_schedule(self):
        cond = self.step("🚀 Publish Short")["if"]
        for publish, want in (("true", True), ("false", False), ("", False)):
            sched = gh_eval(cond, self._ctx("true", "schedule", publish))
            slot = gh_eval(cond, self._ctx("true", publish=publish, slot_run=True))
            # slot_run ignores upload_to_youtube=false, like a scheduled run has no such switch
            slot_off = gh_eval(cond, self._ctx("true", publish=publish, slot_run=True, upload_to_youtube=False))
            self.assertEqual(bool(sched), want)
            self.assertEqual(bool(slot), bool(sched))
            self.assertEqual(bool(slot_off), bool(sched))
        # a plain manual dispatch still publishes straight away (slot step skipped)
        self.assertTrue(gh_eval(cond, self._ctx("false", publish="")))
        self.assertFalse(gh_eval(cond, self._ctx("false", publish="", upload_to_youtube=False)))

    def test_slot_mode_ignores_force_privacy_and_overrides(self):
        pub = self.step("🚀 Publish Short")
        force = pub["env"]["FORCE_UPLOAD"]
        priv = pub["env"]["PRIVACY"]
        self.assertFalse(gh_eval(force, self._ctx("true", slot_run=True, force_upload=True)))
        self.assertTrue(gh_eval(force, self._ctx("false", force_upload=True)))
        self.assertEqual(gh_eval(priv, self._ctx("true", slot_run=True, privacy_status="private")), "public")
        self.assertEqual(gh_eval(priv, self._ctx("false", privacy_status="private")), "private")
        self.assertIn('"${FORCE_UPLOAD:-false}" = "true"', pub["run"])
        self.assertNotIn("${{ inputs.force_upload }}", pub["run"])

        resolve = self.step("🔄 Resolve Creator Rotation")
        url = resolve["env"]["MANUAL_VIDEO_URL"]
        self.assertEqual(gh_eval(url, self._ctx("true", slot_run=True, video_url="https://youtu.be/x")), "")
        self.assertEqual(gh_eval(url, self._ctx("false", video_url="https://youtu.be/x")), "https://youtu.be/x")
        exprs = re.findall(r"'\$\{\{(.*?)\}\}'", resolve["run"])
        self.assertEqual(len(exprs), 3)
        for e in exprs:
            self.assertIn("slot_mode != 'true'", e)
        self.assertEqual(gh_eval(exprs[0], self._ctx("true", slot_run=True, creator="mrbeast")), "auto")
        self.assertEqual(gh_eval(exprs[0], self._ctx("false", creator="mrbeast")), "mrbeast")
        self.assertEqual(gh_eval(exprs[0], self._ctx("true", "schedule")), "auto")

    def test_state_commit_runs_in_slot_mode(self):
        cond = next(v for k, v in self.render.items() if k.startswith("💾"))["if"]
        ctx = self._ctx("true", slot_run=True, upload_to_youtube=False)
        self.assertTrue(gh_eval(cond.replace("always() && ", ""), ctx))

    def test_no_event_name_checks_left_that_skip_slot_run(self):
        text = WORKFLOW.read_text(encoding="utf-8")
        self.assertNotIn("github.event_name == 'schedule'", text)
        self.assertNotIn("github.event_name != 'schedule'", text)

    def test_timer_dispatch_never_sets_force(self):
        run = self.jobs["exact_due_timer"]["steps"][-1]["run"]
        self.assertIn("-f from_timer=true", run)
        self.assertNotIn("force_upload", run)


class TestCrons(unittest.TestCase):

    def crons(self):
        exprs = [c["cron"] for c in load_workflow()[True]["schedule"]]
        out = []
        for e in exprs:
            minute, hour = e.split()[:2]
            out.append((int(hour), int(minute)))
        return out

    def test_odd_minutes_off_the_hour(self):
        crons = self.crons()
        self.assertGreaterEqual(len(crons), 8)
        for h, m in crons:
            self.assertEqual(m % 2, 1, f"{h}:{m:02d} not an odd minute")
            self.assertNotIn(m, (0, 1, 59, 29, 31, 15, 45))
        self.assertEqual(len(set(crons)), len(crons))

    def test_every_cron_useful_in_est_or_edt(self):
        """Each cron can still reach the slot (render done before +20 min) in
        at least one of EST/EDT; 18:53 UTC is the EST direct run and only a
        no-op skip in EDT once the day's upload is out."""
        for h, m in self.crons():
            useful = []
            for d in (date(2026, 7, 15), date(2026, 12, 15)):
                w_end = us.slot_center(d, us.SLOT_ORDER[0]) + timedelta(minutes=us.JITTER_MINUTES)
                t = datetime.combine(d, dtime(h, m), tzinfo=UTC)
                useful.append(t + RENDER <= w_end)
            self.assertTrue(any(useful), f"{h}:{m:02d} UTC reaches the slot in neither EST nor EDT")

    def test_several_backups_in_est_and_edt(self):
        """For every jitter, count crons that would proceed directly (<= lead
        before the target, rendering in time) and crons that arm the timer."""
        for d in (date(2026, 7, 15), date(2026, 12, 15)):
            center = us.slot_center(d, us.SLOT_ORDER[0])
            for j in range(-20, 21):
                target = center + timedelta(minutes=j)
                direct = timer = 0
                for h, m in self.crons():
                    t = datetime.combine(d, dtime(h, m), tzinfo=UTC)
                    wait = (target - t).total_seconds()
                    w_end = center + timedelta(minutes=us.JITTER_MINUTES)
                    if 0 <= wait <= us.PROCEED_LEAD_MINUTES * 60 and t + RENDER <= w_end:
                        direct += 1
                    elif 0 < wait - us.PROCEED_LEAD_MINUTES * 60 <= TIMER_MAX_SECONDS:
                        timer += 1
                self.assertGreaterEqual(direct + timer, 6, f"{d} jitter {j}")
                self.assertGreaterEqual(timer, 3, f"{d} jitter {j}")
                self.assertGreaterEqual(direct, 1, f"{d} jitter {j}")


class TestSpacingFloor(unittest.TestCase):

    def test_floor_is_23h20m_everywhere(self):
        self.assertAlmostEqual(candle_gate.MIN_UPLOAD_SPACING_HOURS * 60, 23 * 60 + 20)
        self.assertEqual(candle_gate.format_spacing_hours(candle_gate.MIN_UPLOAD_SPACING_HOURS), "23h20m")
        import preflight_gate
        import youtube_uploader
        self.assertEqual(preflight_gate.SLOT_MIN_SPACING_HOURS, candle_gate.MIN_UPLOAD_SPACING_HOURS)
        self.assertEqual(youtube_uploader.MIN_UPLOAD_SPACING_HOURS, candle_gate.MIN_UPLOAD_SPACING_HOURS)
        self.assertEqual(us.uploads_per_day(), 1)

    def test_candle_layer0_at_the_floor(self):
        g = candle_gate.CandleGate()
        self.assertTrue(g.evaluate_upload_spacing(23 + 20 / 60)["can_upload"])
        self.assertFalse(g.evaluate_upload_spacing(23 + 19 / 60)["can_upload"])
        self.assertIn("23h20m", g.evaluate_upload_spacing(10)["recommendation"])

    def test_uploader_history_guard(self):
        with TemporaryDirectory() as tmp:
            h = Path(tmp) / "h.json"
            up = YouTubeUploader(history_file=h)
            now = datetime(2026, 12, 5, 20, 0, tzinfo=UTC)
            self.assertTrue(up.check_history_spacing(now)[0])  # no file -> fail-open
            h.write_text(json.dumps([{"video_id": "a", "status": "uploaded",
                                      "timestamp": (now - timedelta(hours=23, minutes=19)).isoformat()}]))
            ok, msg = up.check_history_spacing(now)
            self.assertFalse(ok)
            self.assertIn("23h20m", msg)
            h.write_text(json.dumps([{"video_id": "a", "status": "uploaded",
                                      "timestamp": (now - timedelta(hours=23, minutes=20)).isoformat()}]))
            self.assertTrue(up.check_history_spacing(now)[0])
            h.write_text("{broken")
            self.assertTrue(up.check_history_spacing(now)[0])

    def test_uploader_blocks_second_upload_without_force(self):
        with TemporaryDirectory() as tmp:
            h = Path(tmp) / "h.json"
            vid = Path(tmp) / "v.mp4"
            vid.write_bytes(b"x")
            h.write_text(json.dumps([{"video_id": "a", "status": "uploaded",
                                      "timestamp": datetime.now(UTC).isoformat()}]))
            up = YouTubeUploader(history_file=h)
            res = up.upload(video_path=vid, dry_run=True, force=False)
            self.assertEqual(res["status"], "blocked_by_candle_gate")

    def test_every_slot_upload_lands_in_window_for_ten_years(self):
        """Drift fix: publish = max(jittered, last + 23h20m) with the history
        stamp written a few minutes after publish (upload time)."""
        for upload_min in (0, 2, 5, 9):
            last = None
            d0 = date(2026, 12, 4)
            for i in range(3653):
                d = d0 + timedelta(days=i)
                morning = datetime.combine(d, dtime(9, 23), tzinfo=ET).astimezone(UTC)
                p = us.plan_next(morning, last)
                self.assertEqual(p.day, d, f"{d} skipped (upload_min={upload_min})")
                arrive = p.target - timedelta(minutes=us.PROCEED_LEAD_MINUTES) + RENDER
                pub = us.plan_next(arrive, last).publish_at(arrive)
                self.assertTrue(p.window_start <= pub <= p.window_end,
                                f"{d}: {pub.astimezone(ET)} outside window (upload_min={upload_min})")
                last = (pub + timedelta(minutes=upload_min)).astimezone(UTC)

    def test_spring_forward_eve_jitter_clamped(self):
        for eve in (date(2027, 3, 13), date(2028, 3, 11), date(2029, 3, 10), date(2030, 3, 9)):
            self.assertLessEqual(us.jitter_minutes(eve, us.SLOT_ORDER[0]), -10)
            self.assertGreaterEqual(us.jitter_minutes(eve, us.SLOT_ORDER[0]), -20)

    def test_due_is_dst_safe_for_et_aware_input(self):
        eve = us.slot_center(date(2027, 3, 13), us.SLOT_ORDER[0])
        p = us.plan_next(eve + timedelta(hours=12), eve)
        self.assertEqual(p.spacing_due - eve, FLOOR)

    def test_one_upload_per_et_day(self):
        # an off-slot upload at 00:10 ET today blocks today's slot (and 23h20m
        # alone would not, since the slot is 14h50m later -> covered anyway);
        # an upload at 15:00 ET today never allows a second one today
        d = date(2026, 12, 10)
        last = datetime.combine(d, dtime(15, 0), tzinfo=ET)
        for minutes in range(0, 9 * 60, 7):
            p = us.plan_next(last + timedelta(minutes=minutes), last)
            self.assertGreater(p.day, d)


# ---------------------------------------------------------------------------
# Whole-day replay: cron runs + slot_run dispatches on the same day.
# ---------------------------------------------------------------------------
class DayReplay:
    """Event-driven model of the workflow. Each run: preflight (busy check ->
    decide_slot) -> either exact-due timer (dispatches a timer run at due_at)
    or render job (35 min) serialised by the concurrency group -> slot wait
    (fresh history) -> uploader history guard -> history write."""

    def __init__(self, hist_path: Path, busy_check=True, render_for=lambda label: RENDER):
        self.hist = hist_path
        self.render_for = render_for
        self.busy_check = busy_check
        self.events = []
        self.seq = 0
        self.running = None          # (label, start) of the render job holding the group
        self.pending = None          # GitHub keeps one pending job per group
        self.render_active = []      # (start, end) of finished render jobs
        self.timer_until = None      # an armed timer sleeps until this time
        self.published = []
        self.log = []

    def push(self, t, kind, label):
        self.seq += 1
        heapq.heappush(self.events, (t, self.seq, kind, label))

    def run(self):
        while self.events:
            t, _, kind, label = heapq.heappop(self.events)
            getattr(self, kind)(t, label)
        return self.published

    def preflight(self, t, label):
        busy = self.busy_check and (self.running is not None or self.pending is not None)
        timer_armed = self.busy_check and self.timer_until is not None and t < self.timer_until
        if busy:
            self.log.append((t, label, "busy-skip"))
            return
        res = decide_slot(self.hist, t)
        if res["proceed"]:
            self.log.append((t, label, "proceed"))
            if self.running is None:                     # concurrency group: one at a time
                self.start_render(t, label)
            else:
                if self.pending is not None:
                    self.log.append((t, self.pending, "pending-cancelled"))
                self.pending = label
            return
        rem = int(res.get("remaining_seconds") or 0)
        if timer_armed:
            rem = 0
        if 0 < rem <= TIMER_MAX_SECONDS:
            due = datetime.strptime(res["due_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
            self.timer_until = due + timedelta(seconds=60)
            self.push(self.timer_until, "timer_fire", label)
            self.log.append((t, label, f"timer->{due:%H:%M}Z"))
        else:
            self.log.append((t, label, "skip"))

    def start_render(self, t, label):
        self.running = (label, t)
        self.push(t + self.render_for(label), "slot_step", (label, t))

    def job_end(self, t, label):
        self.running = None
        if self.pending is not None:
            nxt, self.pending = self.pending, None
            self.start_render(t, nxt)

    def timer_fire(self, t, label):
        self.timer_until = None
        if self.busy_check and self.running is not None:
            return  # 'already rendering this slot; not dispatching another'
        self.push(t + timedelta(seconds=30), "preflight", f"timer({label})")

    def slot_step(self, t, payload):
        label, start = payload
        clock = {"t": t}

        def now():
            return clock["t"]

        def sleep(s):
            clock["t"] += timedelta(seconds=s)

        res = us.wait_for_slot(self.hist, start.timestamp(), JOB_TIMEOUT, 12, now, sleep, log=lambda m: None)
        end = clock["t"]
        if res["publish"]:
            ok, _ = YouTubeUploader(history_file=self.hist).check_history_spacing(clock["t"])
            if ok:
                stamp = clock["t"] + UPLOAD
                recs = json.loads(self.hist.read_text()) if self.hist.exists() else []
                recs.append({"video_id": f"v{len(recs)}", "status": "uploaded", "timestamp": stamp.isoformat()})
                self.hist.write_text(json.dumps(recs))
                self.published.append((clock["t"], label))
                end = stamp
        self.render_active.append((start, end + timedelta(minutes=1)))
        self.push(end + timedelta(minutes=1), "job_end", label)


class TestNoDoubleUpload(unittest.TestCase):

    CRONS = [tuple(int(x) for x in reversed(c["cron"].split()[:2])) for c in load_workflow()[True]["schedule"]]

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.hist = Path(self.tmp.name) / "upload_history.json"

    def tearDown(self):
        self.tmp.cleanup()

    def seed(self, day):
        prev = day - timedelta(days=1)
        last = us.slot_center(prev, us.SLOT_ORDER[0]) + timedelta(minutes=us.jitter_minutes(prev, us.SLOT_ORDER[0]))
        self.hist.write_text(json.dumps([{"video_id": "prev", "status": "uploaded",
                                          "timestamp": (last + UPLOAD).astimezone(UTC).isoformat()}]))

    def replay(self, day, dispatch_times_et, crons=True, busy_check=True, dispatch_render=RENDER):
        """dispatch_render: render time of the slot_run runs (a short one makes
        a serialised second job reach the slot step while the window is open,
        so only the fresh-history gates can stop it)."""
        self.seed(day)
        r = DayReplay(self.hist, busy_check,
                      lambda label: dispatch_render if label.startswith("slot_run") else RENDER)
        if crons:
            for h, m in self.CRONS:
                r.push(datetime.combine(day, dtime(h, m), tzinfo=UTC), "preflight", f"cron {h}:{m:02d}")
        for t in dispatch_times_et:
            r.push(datetime.combine(day, t, tzinfo=ET).astimezone(UTC), "preflight", f"slot_run {t}")
        pubs = r.run()
        return pubs, r

    def assert_one_in_window(self, day, pubs):
        self.assertEqual(len(pubs), 1, pubs)
        p = us.plan_next(datetime.combine(day, dtime(0, 1), tzinfo=ET), None)
        self.assertTrue(p.window_start <= pubs[0][0] <= p.window_end, pubs)

    def test_cron_and_dispatch_same_day_every_quarter_hour(self):
        for day in (date(2026, 12, 7), date(2027, 7, 7), date(2027, 3, 14)):
            for minutes in range(5 * 60, 18 * 60, 15):
                t = (datetime.min + timedelta(minutes=minutes)).time()
                for busy in (True, False):   # also with the busy check failing open
                    for render in (RENDER, timedelta(minutes=3)):
                        with self.subTest(day=day, dispatch=t, busy=busy, render=render):
                            pubs, _ = self.replay(day, [t], busy_check=busy, dispatch_render=render)
                            self.assert_one_in_window(day, pubs)

    def test_simultaneous_race_both_proceed(self):
        """A cron and a dispatch reach the gate at the same second, both inside
        the lead: both render, the concurrency group serialises them, the second
        re-reads the fresh history and defers."""
        day = date(2026, 12, 9)
        p = us.plan_next(datetime.combine(day, dtime(0, 1), tzinfo=ET), None)
        t = (p.target - timedelta(minutes=50)).astimezone(ET).time()
        for render in (RENDER, timedelta(minutes=3)):
            with self.subTest(render=render):
                # the cron proceeds first, the slot_run dispatch queues behind it
                self.seed(day)
                r = DayReplay(self.hist, busy_check=False,
                              render_for=lambda label: render if label.startswith("slot_run") else RENDER)
                at = datetime.combine(day, t, tzinfo=ET).astimezone(UTC)
                r.push(at, "preflight", "cron")
                r.push(at, "preflight", "slot_run")
                pubs = r.run()
                self.assertEqual(sum(1 for _, _, s in r.log if s == "proceed"), 2)
                self.assert_one_in_window(day, pubs)

    def test_dispatch_alone_lands_on_slot(self):
        day = date(2026, 12, 9)
        p = us.plan_next(datetime.combine(day, dtime(0, 1), tzinfo=ET), None)
        for lead in (60 * 6 + 50, 240, 61, 59, 30):
            t = (p.target - timedelta(minutes=lead)).astimezone(ET).time()
            with self.subTest(minutes_before_target=lead):
                pubs, _ = self.replay(day, [t], crons=False)
                self.assert_one_in_window(day, pubs)

    def test_latest_dispatch_that_still_lands(self):
        """A dispatch lands if its render finishes by the +20 min edge; one
        minute later it gives the day up instead of publishing late."""
        day = date(2026, 12, 9)
        p = us.plan_next(datetime.combine(day, dtime(0, 1), tzinfo=ET), None)
        ok = (p.window_end - RENDER).astimezone(ET).time()
        late = (p.window_end - RENDER + timedelta(minutes=1)).astimezone(ET).time()
        pubs, _ = self.replay(day, [ok], crons=False)
        self.assert_one_in_window(day, pubs)
        pubs, _ = self.replay(day, [late], crons=False)
        self.assertEqual(pubs, [])

    def test_late_run_without_spacing_pressure_gives_slot_up(self):
        d = date(2026, 12, 9)
        center = us.slot_center(d, us.SLOT_ORDER[0])
        last = (center - timedelta(hours=30)).astimezone(UTC)
        self.assertEqual(us.plan_next(center + timedelta(minutes=20), last).day, d)
        self.assertEqual(us.plan_next(center + timedelta(minutes=21), last).day, d + timedelta(days=1))

    def test_dispatch_too_early_or_too_late_does_nothing_today(self):
        day = date(2026, 12, 9)
        p = us.plan_next(datetime.combine(day, dtime(0, 1), tzinfo=ET), None)
        too_early = (p.target - timedelta(minutes=60) - timedelta(seconds=TIMER_MAX_SECONDS + 120)).astimezone(ET).time()
        too_late = (p.window_end + timedelta(minutes=31)).astimezone(ET).time()
        for t in (too_early, too_late):
            with self.subTest(t=t):
                pubs, _ = self.replay(day, [t], crons=False)
                self.assertEqual(pubs, [])

    def test_dispatch_after_todays_upload_waits_for_tomorrow(self):
        day = date(2026, 12, 9)
        pubs, r = self.replay(day, [dtime(15, 45), dtime(17, 0), dtime(23, 30)])
        self.assert_one_in_window(day, pubs)
        late = [s for t, l, s in r.log if l.startswith("slot_run")]
        self.assertTrue(all(s in ("skip", "busy-skip") for s in late), late)


if __name__ == "__main__":
    unittest.main()
