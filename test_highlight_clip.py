#!/usr/bin/env python3
"""Unit tests for highlight_clip.py (no network, no ffmpeg)."""

import unittest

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

    def test_word_highlight_cues_karaoke_tags(self):
        words = hc.words_from_segments([{"start": 10.0, "end": 12.0, "text": "Look at this."}])
        cues = hc.word_highlight_cues([{"start": 10.0, "end": 12.5}], words, intro=3.0)
        self.assertEqual(len(cues), 3)
        self.assertIn(r"\c&H0000D5FF&", cues[0][2])
        ass = hc.build_ass("Can he do it?", 3.0, cues, [], raw_ass_cues=True)
        self.assertIn(r"{\c&H0000D5FF&\fscx112\fscy112}LOOK", ass)

    def test_trim_clips_to_words_removes_dead_air(self):
        words = [{"start": 12.0, "end": 12.4, "word": "Hello"},
                 {"start": 14.5, "end": 15.0, "word": "world."}]
        trimmed = hc.trim_clips_to_words([{"start": 10.0, "end": 18.0, "badge": "OPEN"}], words)
        self.assertAlmostEqual(trimmed[0]["start"], 11.88, places=2)
        self.assertAlmostEqual(trimmed[0]["end"], 15.18, places=2)

    def test_clean_highlight_title_accepts_creator_subject(self):
        self.assertEqual(hc.clean_highlight_title("Drew Binsky Explored the Largest Family Home"),
                         "Drew Binsky Explored the Largest Family Home")
        self.assertIsNone(hc.clean_highlight_title("Can he survive 24 hours?"))

    def test_snap_reactions_to_sentences_caps_at_two_and_avoids_mid_sentence(self):
        words = [
            {"start": 10.0, "end": 10.5, "word": "He"},
            {"start": 10.6, "end": 11.2, "word": "tried."},
            {"start": 12.0, "end": 12.5, "word": "Then"},
            {"start": 14.5, "end": 15.2, "word": "boom!"},
            {"start": 20.0, "end": 20.4, "word": "Wait"},
            {"start": 23.0, "end": 23.8, "word": "no."},
        ]
        clips = [
            {"start": 10.2, "end": 11.1, "mode": "reaction", "narration": "He tried it.", "badge": "A"},
            {"start": 12.1, "end": 15.0, "mode": "reaction", "narration": "It exploded.", "badge": "B"},
            {"start": 20.1, "end": 23.5, "mode": "reaction", "narration": "He reacted.", "badge": "C"},
        ]
        out = hc.snap_reactions_to_sentences(clips, SEGMENTS, words)
        self.assertEqual([c["mode"] for c in out], ["narrate", "reaction", "reaction"])
        self.assertAlmostEqual(out[1]["start"], 12.0, places=2)
        self.assertAlmostEqual(out[1]["end"], 15.2, places=2)

    def test_word_highlight_cues_supports_narrate_beats(self):
        clips = [{"start": 10.0, "end": 14.0, "out_dur": 3.0, "mode": "narrate", "narration": "He built it."}]
        cues = hc.word_highlight_cues(clips, [], intro=2.0)
        self.assertEqual(len(cues), 3)
        self.assertGreaterEqual(cues[0][0], 2.0)
        self.assertLessEqual(cues[-1][1], 5.2)

    def test_build_ass_uses_pill_badge_and_safe_margins(self):
        ass = hc.build_ass("Can he survive?", 2.5, [(2.6, 4.0, "HELLO")], [(2.5, 5.0, "THE JOURNEY")])
        self.assertIn("Style: Badge,Montserrat,29,&H0000D5FF,&H0000D5FF,&H480A0D14,&H00000000,-1,0,0,0,100,100,1.5,0,3,11,0,7,52,52,72,1", ass)
        self.assertIn("Style: Hook,Montserrat,64,", ass)
        self.assertIn("Dialogue: 0,", ass)

    def test_build_pick_prompt_includes_final_ending_context(self):
        long_segs = [{"start": float(i * 10), "end": float(i * 10 + 9), "text": f"line {i} happened here."} for i in range(60)]
        long_segs[-1]["text"] = "Years later everyone returned home safely."
        prompt = hc.build_pick_prompt("Island", "Ruhi", long_segs, 600.0)
        self.assertIn("FINAL 15% ENDING TRANSCRIPT", prompt)
        self.assertIn("returned home safely", prompt)


if __name__ == "__main__":
    unittest.main()
