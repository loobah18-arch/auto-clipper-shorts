#!/usr/bin/env python3
"""Unit tests for highlight_clip.py (no network, no ffmpeg)."""

import json
import unittest
from unittest import mock

import highlight_clip as hc

SEGMENTS = [{"start": float(i * 10), "end": float(i * 10 + 8), "text": f"Line {i} words here."} for i in range(40)]


class TestHook(unittest.TestCase):
    def test_clean_spoken_hook_keeps_question(self):
        self.assertEqual(hc.clean_spoken_hook("Can he escape 100 real cops for $500,000?"),
                         "Can he escape 100 real cops for $500,000?")

    def test_clean_spoken_hook_strips_emoji_and_adds_mark(self):
        self.assertEqual(hc.clean_spoken_hook("What would happen if Speed went undercover 😳"),
                         "What would happen if Speed went undercover?")

    def test_clean_spoken_hook_rejects_junk(self):
        self.assertIsNone(hc.clean_spoken_hook("Wow"))
        self.assertIsNone(hc.clean_spoken_hook(None))

    def test_fallback_hook_is_question(self):
        h = hc.fallback_spoken_hook("Making an atomic trampoline", "NileRed")
        self.assertTrue(h.endswith("?"))
        self.assertIn("NileRed", h)
        self.assertEqual(hc.fallback_spoken_hook("Can He Escape 100 Real Cops For $500,000?", "MrBeast"),
                         "Can He Escape 100 Real Cops For $500,000?")


class TestClips(unittest.TestCase):
    def test_snaps_to_sentence_edges_and_orders(self):
        raw = [{"start": 51, "end": 69, "badge": "twist"}, {"start": 1, "end": 19, "badge": "start 😳"}]
        clips = hc.validate_clips(raw, SEGMENTS, 400, 50)
        self.assertEqual([c["start"] for c in clips], [0.0, 50.0])
        self.assertEqual([c["end"] for c in clips], [16.0, 66.0])  # snapped to 18/68, capped at 16s
        self.assertEqual(clips[0]["badge"], "START")

    def test_fits_budget(self):
        raw = [{"start": i * 50, "end": i * 50 + 14} for i in range(7)]
        clips = hc.validate_clips(raw, SEGMENTS, 400, 40)
        self.assertLessEqual(sum(c["end"] - c["start"] for c in clips), 40.01)

    def test_removes_overlap(self):
        raw = [{"start": 0, "end": 28}, {"start": 10, "end": 18}, {"start": 20, "end": 48}]
        clips = hc.validate_clips(raw, SEGMENTS, 400, 60)
        for a, b in zip(clips, clips[1:]):
            self.assertLessEqual(a["end"], b["start"])

    def test_no_clips_raises(self):
        with self.assertRaises(RuntimeError):
            hc.validate_clips([], SEGMENTS, 400, 50)

    def test_infinite_loop_prevention_on_sub_second_rounding(self):
        # A single clip where inner end point rounds back to longest['end'] must terminate immediately
        segments = [{"start": 0.0, "end": 19.996, "text": "edge case"}]
        raw = [{"start": 0.0, "end": 20.0, "badge": "LOOP"}]
        clips = hc.validate_clips(raw, segments, 30.0, 19.5)
        self.assertLessEqual(sum(c["end"] - c["start"] for c in clips), 19.51)


class TestCaptions(unittest.TestCase):
    def test_cues_follow_real_words_on_output_timeline(self):
        words = hc.words_from_segments([{"start": 100.0, "end": 102.0, "text": "Behind me are 100 cops."}])
        cues = hc.caption_cues([{"start": 100.0, "end": 104.0}], words, intro=4.0)
        self.assertEqual(" ".join(c[2] for c in cues), "Behind me are 100 cops.")
        self.assertGreaterEqual(cues[0][0], 4.0)
        for a, b in zip(cues, cues[1:]):
            self.assertLessEqual(a[1], b[0] + 1e-6)

    def test_ass_has_hook_caps_and_badges(self):
        ass = hc.build_ass("Can he escape 100 real cops for $500,000?", 4.0,
                           [(4.2, 5.0, "behind me")], [(4.0, 10.0, "ESCAPE CHALLENGE")])
        self.assertIn("Style: Hook", ass)
        self.assertIn("BEHIND ME", ass)
        self.assertIn("ESCAPE CHALLENGE", ass)
        self.assertIn(f"PlayResY: {hc.OUT_H}", ass)


class TestPayloadTooLargeRecovery(unittest.TestCase):
    """Run #98's highlight path failed with a Groq 413; budgets now shrink."""

    def test_pick_moments_shrinks_the_transcript_and_recovers(self):
        budgets = []
        real_build = hc.build_pick_prompt
        calls = {"n": 0}
        reply = json.dumps({
            "spoken_hook": "Can he escape 100 real cops?",
            "title_hook": "He Escaped 100 Real Cops",
            "description": "He ran from 100 cops.",
            "teaser_start": 5.0,
            "clips": [{"start": 0.0, "end": 10.0, "badge": "challenge"},
                      {"start": 50.0, "end": 60.0, "badge": "outcome"}],
        })

        def fake_build(source_title, creator_name, segments, duration,
                       max_words=hc.nr.MAX_TRANSCRIPT_WORDS):
            budgets.append(max_words)
            return real_build(source_title, creator_name, segments, duration, max_words=max_words)

        def fake_chat(system, user):
            calls["n"] += 1
            if calls["n"] == 1:
                raise RuntimeError("HTTP 413 from groq: Request too large")
            return reply

        with mock.patch.object(hc, "build_pick_prompt", fake_build), \
                mock.patch.object(hc.nr, "chat_completion", fake_chat):
            plan = hc.pick_moments(SEGMENTS, "Escape 100 Cops", "Speed", 400.0, 50.0)

        self.assertEqual(budgets[:2], [hc.nr.TRANSCRIPT_BUDGETS[0], hc.nr.TRANSCRIPT_BUDGETS[1]])
        self.assertEqual(len(plan["clips"]), 2)
        self.assertEqual(plan["title_hook"], "He Escaped 100 Real Cops")


if __name__ == "__main__":
    unittest.main()
