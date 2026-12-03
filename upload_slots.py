#!/usr/bin/env python3
"""
US peak-hour publish slots for the Hypit pipeline (America/New_York).

Public uploads go out only inside a US peak-hour slot. All wall-clock maths
runs in America/New_York through zoneinfo, so EST/EDT switches are handled
by the tz database, never by a hard-coded UTC offset.

Slots, in order of use (the first N are active, N = uploads per day):
    1. 15:00 ET   2. 21:00 ET   3. 12:00 ET   4. 18:00 ET
Each slot gets a deterministic per-day jitter of +/-20 min (same answer in
every job of every run, so the pre-flight gate and the publish wait agree).
Active slots stay >= 2h apart even at the jitter extremes.

Uploads per day = what the candle gate's Layer 0 spacing allows:
floor(24h / MIN_UPLOAD_SPACING_HOURS) -> 24h spacing = 1 upload per day.

The 24h spacing guard is kept as a hard floor: a slot's publish time is
max(jittered slot, last upload + spacing). If the spacing pushes it past the
slot's +20 min edge it may still run up to SPACING_OVERFLOW_MINUTES later
(the same 30-min inline window candle_gate Layer 0 already tolerates);
past that the slot is given up and the next active slot is used.

CLI (used by the workflow, never publishes anything itself):
    python3 upload_slots.py wait --history upload_history.json \
        --job-start <epoch> --timeout-minutes <job timeout>
writes publish=true|false (+ target_at, slot) to $GITHUB_OUTPUT after
sleeping until the slot, capped so the job ends inside timeout-minutes.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from dataclasses import dataclass
from datetime import date, datetime, time as dtime, timedelta, timezone
from pathlib import Path
from typing import Callable, List, Optional, Sequence
from zoneinfo import ZoneInfo

from candle_gate import MIN_UPLOAD_SPACING_HOURS

ET = ZoneInfo("America/New_York")

# Slots in order of use. The first uploads_per_day() of them are active.
SLOT_ORDER: Sequence[dtime] = (dtime(15, 0), dtime(21, 0), dtime(12, 0), dtime(18, 0))
JITTER_MINUTES = 20
MIN_SLOT_GAP_HOURS = 2.0
# Spacing may push a publish past the slot's +20 edge by at most this much.
SPACING_OVERFLOW_MINUTES = 30
# The pipeline proceeds (renders, then waits) when the slot is this close.
PROCEED_LEAD_MINUTES = 60


@dataclass(frozen=True)
class SlotPlan:
    slot: str                 # "15:00 ET"
    day: date                 # ET calendar day of the slot
    center: datetime          # nominal slot time (aware, ET)
    jittered: datetime        # center + jitter
    window_start: datetime    # center - 20 min
    window_end: datetime      # center + 20 min
    latest: datetime          # window_end + spacing overflow
    spacing_due: Optional[datetime]
    target: datetime          # max(jittered, spacing_due)

    def publish_at(self, now: datetime) -> datetime:
        return max(self.target, now)

    def as_dict(self) -> dict:
        utc = lambda d: d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if d else None
        return {
            "slot": self.slot,
            "day": self.day.isoformat(),
            "center_utc": utc(self.center),
            "target_utc": utc(self.target),
            "target_et": self.target.astimezone(ET).strftime("%Y-%m-%d %H:%M:%S %Z"),
            "window_utc": [utc(self.window_start), utc(self.window_end)],
            "latest_utc": utc(self.latest),
            "spacing_due_utc": utc(self.spacing_due),
        }


def uploads_per_day(min_spacing_hours: float = MIN_UPLOAD_SPACING_HOURS) -> int:
    """How many uploads a day the Layer 0 spacing gate allows (1 for 24h)."""
    if min_spacing_hours <= 0:
        return len(SLOT_ORDER)
    return max(1, min(len(SLOT_ORDER), int(24.0 // min_spacing_hours)))


def active_slots(n: Optional[int] = None) -> List[dtime]:
    n = uploads_per_day() if n is None else n
    return list(SLOT_ORDER[:max(1, min(n, len(SLOT_ORDER)))])


def jitter_minutes(day: date, slot: dtime) -> int:
    """Deterministic per-(ET day, slot) jitter in [-JITTER_MINUTES, +JITTER_MINUTES]."""
    digest = hashlib.sha256(f"{day.isoformat()}|{slot.strftime('%H:%M')}".encode()).hexdigest()
    return int(digest[:8], 16) % (2 * JITTER_MINUTES + 1) - JITTER_MINUTES


def slot_center(day: date, slot: dtime) -> datetime:
    return datetime.combine(day, slot, tzinfo=ET)


def _as_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def plan_next(
    now: datetime,
    last_upload: Optional[datetime] = None,
    min_spacing_hours: float = MIN_UPLOAD_SPACING_HOURS,
    n_slots: Optional[int] = None,
    overflow_minutes: int = SPACING_OVERFLOW_MINUTES,
) -> Optional[SlotPlan]:
    """Earliest active slot that is still open at `now` and respects spacing."""
    now = _as_aware(now)
    spacing = max(min_spacing_hours, MIN_SLOT_GAP_HOURS)
    due = _as_aware(last_upload) + timedelta(hours=spacing) if last_upload else None
    today = now.astimezone(ET).date()
    plans: List[SlotPlan] = []
    for offset in range(-1, 4):
        day = today + timedelta(days=offset)
        for slot in active_slots(n_slots):
            center = slot_center(day, slot)
            jittered = center + timedelta(minutes=jitter_minutes(day, slot))
            w_start = center - timedelta(minutes=JITTER_MINUTES)
            w_end = center + timedelta(minutes=JITTER_MINUTES)
            latest = w_end + timedelta(minutes=overflow_minutes)
            target = max(jittered, due) if due else jittered
            # Never publish past `latest`, even when the run arrives late.
            if target > latest or now > latest:
                continue
            plans.append(SlotPlan(f"{slot.strftime('%H:%M')} ET", day, center, jittered,
                                  w_start, w_end, latest, due, target))
    return min(plans, key=lambda p: p.target) if plans else None


def last_upload_time(history_path: Path) -> tuple:
    """(datetime|None, video_id|None) of the last real upload; fail-open on errors."""
    from preflight_gate import _last_valid_upload, _parse_timestamp  # lazy: avoids import cycle
    try:
        records = json.loads(Path(history_path).read_text(encoding="utf-8")) if Path(history_path).exists() else []
        rec, raw = _last_valid_upload(records)
        if rec is None:
            return None, None
        return _parse_timestamp(raw), rec.get("video_id")
    except Exception:
        return None, None


def wait_for_slot(
    history_path: Path,
    job_start: float,
    timeout_minutes: int,
    reserve_minutes: int = 12,
    now_fn: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    sleep_fn: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> dict:
    """Sleep until the slot's publish time, capped to fit the job timeout.

    Returns {"publish": bool, ...}. publish is False when no slot is open or
    the slot is further away than the remaining job budget (never early)."""
    now = now_fn()
    last, last_id = last_upload_time(history_path)
    plan = plan_next(now, last)
    if plan is None:
        return {"publish": False, "reason": "no open US slot respects the 24h spacing", "last_video_id": last_id}

    budget = timeout_minutes * 60 - (now.timestamp() - job_start) - reserve_minutes * 60
    wait = (plan.publish_at(now) - now).total_seconds()
    info = {**plan.as_dict(), "last_video_id": last_id, "wait_seconds": int(wait), "budget_seconds": int(budget)}
    if wait > budget:
        return {**info, "publish": False,
                "reason": f"slot {plan.slot} is {wait / 60:.0f} min away but only {max(budget, 0) / 60:.0f} min of job budget left; deferring (no early publish)"}

    log(f"🕒 Waiting {wait / 60:.1f} min for {plan.slot} slot -> {info['target_et']}")
    remaining = wait
    while remaining > 0:
        step = min(remaining, 300)
        sleep_fn(step)
        remaining -= step
        if remaining > 0:
            log(f"   … {remaining / 60:.1f} min to go")
    after = now_fn()
    if after > plan.latest:
        return {**info, "publish": False, "reason": f"woke at {after.isoformat()} after the {plan.slot} window closed"}
    return {**info, "publish": True, "reason": f"{plan.slot} slot open (target {info['target_et']})"}


def _write_outputs(result: dict) -> None:
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"publish={'true' if result.get('publish') else 'false'}\n")
            f.write(f"target_at={result.get('target_utc') or ''}\n")
            f.write(f"slot={result.get('slot') or ''}\n")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="US peak-hour publish slots (America/New_York)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    w = sub.add_parser("wait", help="sleep until the next slot, capped to the job timeout")
    w.add_argument("--history", type=Path, default=Path("upload_history.json"))
    w.add_argument("--job-start", type=float, required=True, help="job start, unix epoch seconds")
    w.add_argument("--timeout-minutes", type=int, required=True)
    w.add_argument("--reserve-minutes", type=int, default=12)
    p = sub.add_parser("plan", help="print the next slot plan")
    p.add_argument("--history", type=Path, default=Path("upload_history.json"))
    args = ap.parse_args(argv)

    if args.cmd == "plan":
        now = datetime.now(timezone.utc)
        last, _ = last_upload_time(args.history)
        plan = plan_next(now, last)
        print(json.dumps({"uploads_per_day": uploads_per_day(),
                          "active_slots": [s.strftime("%H:%M ET") for s in active_slots()],
                          "next": plan.as_dict() if plan else None}, indent=2))
        return 0

    result = wait_for_slot(args.history, args.job_start, args.timeout_minutes, args.reserve_minutes)
    print(("✅ PUBLISH " if result["publish"] else "⏸️ DEFER ") + result["reason"])
    _write_outputs(result)
    return 0


if __name__ == "__main__":
    sys.exit(main())
