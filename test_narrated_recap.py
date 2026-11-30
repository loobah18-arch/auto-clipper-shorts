#!/usr/bin/env python3
"""Unit tests for narrated_recap.py (pure logic only: no network, no ffmpeg)."""

import json
import unittest
from unittest import mock

import narrated_recap as nr


def _timed(texts, start=0.0, each=4.0):
    out, t = [], start
    for i, text in enumerate(texts):
        out.append({"text": text, "start": i * 20.0, "end": i * 20.0 + 15.0,
                    "out_start": t, "out_end": t + each})
        t += each
    return out


class TestTitleHook(unittest.TestCase):
    def test_accepts_declarative(self):
        self.assertEqual(nr.clean_title_hook("He Compressed 100 RedBulls into 1 Drink"),
                         "He Compressed 100 RedBulls into 1 Drink")

    def test_strips_emoji_and_handle(self):
        self.assertEqual(nr.clean_title_hook("This Guy Turned Cotton into Candy 😳 (@NileRed/YT)"),
                         "This Guy Turned Cotton into Candy")

    def test_rejects_question_and_junk(self):
        self.assertIsNone(nr.clean_title_hook("Can you turn cotton into candy?"))
        self.assertIsNone(nr.clean_title_hook(""))
        self.assertIsNone(nr.clean_title_hook(None))
        self.assertIsNone(nr.clean_title_hook("He " + "x" * 90))

    def test_package_title(self):
        info = {"channel_handle": "@NileRed", "packaging": {"shock_emojis": "😳"}}
        self.assertEqual(nr.package_title("He Made Pure Cookie", "fallback", info),
                         "He Made Pure Cookie 😳 (@NileRed/YT)")
        self.assertEqual(nr.package_title(None, "fallback", info), "fallback")


class TestScriptValidation(unittest.TestCase):
    def _raw(self, n=8, words=14):
        return {
            "title_hook": "He Turned Air Into Alcohol",
            "description": "He pulled CO2 out of the air and turned it into vodka. #shorts",
            "lines": [{"text": " ".join(["word"] * words), "start": i * 30, "end": i * 30 + 10} for i in range(n)],
        }

    def test_valid_script(self):
        s = nr.validate_script(self._raw(), 600)
        self.assertEqual(len(s["lines"]), 8)
        self.assertEqual(s["word_count"], 112)
        self.assertNotIn("#", s["description"])

    def test_clamps_ranges_to_video(self):
        raw = self._raw()
        raw["lines"][-1]["start"] = 5000
        raw["lines"][-1]["end"] = 6000
        s = nr.validate_script(raw, 600)
        self.assertLessEqual(s["lines"][-1]["end"], 600)
        self.assertLessEqual(s["lines"][-1]["start"], 598)

    def test_blocks_wild_backtrack(self):
        raw = self._raw()
        raw["lines"][5]["start"] = 0
        s = nr.validate_script(raw, 600)
        self.assertGreaterEqual(s["lines"][5]["start"], s["lines"][4]["start"])

    def test_rejects_thin_script(self):
        with self.assertRaises(ValueError):
            nr.validate_script(self._raw(n=3), 600)

    def test_extract_json_from_fenced_output(self):
        text = "<think>hmm</think>\n```json\n" + json.dumps({"a": 1}) + "\n```"
        self.assertEqual(nr._extract_json(text), {"a": 1})

    def test_enforces_title_hook_as_first_spoken_line_when_question(self):
        raw = self._raw()
        raw["lines"][0]["text"] = "What would happen if you compressed 100 cans of Red Bull into one drink?"
        s = nr.validate_script(raw, 600)
        self.assertEqual(s["lines"][0]["text"], "He Turned Air Into Alcohol.")

    def test_preserves_declarative_first_line(self):
        raw = self._raw()
        raw["lines"][0]["text"] = "He turned air into drinkable alcohol."
        s = nr.validate_script(raw, 600)
        self.assertEqual(s["lines"][0]["text"], "He turned air into drinkable alcohol.")


class TestTranscriptCondense(unittest.TestCase):
    def test_blocks_and_budget(self):
        segs = [{"start": i * 5.0, "end": i * 5 + 4, "text": "alpha beta gamma delta " * 10} for i in range(400)]
        out = nr.condense_transcript(segs, block_seconds=20, max_words=1000)
        self.assertTrue(out.startswith("[0-"))
        self.assertLess(len(out.split()), 1600)


class TestCutsAndCaptions(unittest.TestCase):
    def test_cuts_cover_voiceover(self):
        timed = _timed(["one two three"] * 5, each=5.0)
        cuts = nr.plan_cuts(timed, source_duration=200)
        self.assertAlmostEqual(sum(c["duration"] for c in cuts), 25.0, places=2)
        for c in cuts:
            self.assertGreaterEqual(c["src_start"], 0)
            self.assertLessEqual(c["src_start"] + c["duration"], 200)

    def test_cuts_follow_script_windows(self):
        timed = _timed(["a b c", "d e f"], each=2.0)
        cuts = nr.plan_cuts(timed, source_duration=500)
        self.assertEqual(cuts[0]["src_start"], 0.0)
        self.assertEqual(cuts[-1]["src_start"], 20.0)

    def test_caption_chunks_span_line(self):
        timed = _timed(["What would happen if you compressed one hundred cans"], each=3.0)
        cues = nr.caption_chunks(timed)
        self.assertEqual(cues[0][0], 0.0)
        self.assertAlmostEqual(cues[-1][1], 3.0, places=2)
        self.assertEqual(" ".join(c[2] for c in cues), timed[0]["text"])
        self.assertTrue(all(len(c[2].split()) >= 2 for c in cues))

    def test_caption_chunks_with_title_card(self):
        timed = [
            {"text": "He engineered the perfect first date.", "out_start": 0.0, "out_end": 2.25, "is_title": True},
            {"text": "This guy wanted to build a laser setup.", "out_start": 2.25, "out_end": 4.5, "is_title": False},
        ]
        cues = nr.caption_chunks(timed)
        # First cue must be the TitleCard
        self.assertEqual(cues[0][3], "TitleCard")
        self.assertEqual(cues[0][0], 0.0)
        self.assertEqual(cues[0][1], 2.25)
        self.assertIn(r"\N", cues[0][2])
        # Subsequent cues must be Cap
        self.assertTrue(all(c[3] == "Cap" for c in cues[1:]))

    def test_ass_output(self):
        ass = nr.build_ass([(0.0, 1.2, "hello {world}")])
        self.assertIn(f"PlayResY: {nr.OUT_H}", ass)
        self.assertEqual(nr.OUT_W, 1080)
        self.assertIn("HELLO (WORLD)", ass)
        self.assertIn("0:00:01.20", ass)
        self.assertIn("Style: Cap,", ass)
        self.assertIn("Style: TitleCard,", ass)

    def test_ass_title_card_formatting(self):
        cues = [
            (0.0, 2.25, r"HE ENGINEERED THE\NPERFECT FIRST DATE", "TitleCard"),
            (2.25, 3.5, "THIS GUY WANTED", "Cap"),
        ]
        ass = nr.build_ass(cues)
        self.assertIn("Dialogue: 0,0:00:00.00,0:00:02.25,TitleCard", ass)
        self.assertIn(r"HE ENGINEERED THE\NPERFECT FIRST DATE", ass)
        self.assertIn("Dialogue: 0,0:00:02.25,0:00:03.50,Cap", ass)


class TestBgmAndVoice(unittest.TestCase):
    def test_default_bgm_resolution(self):
        self.assertEqual(nr.DEFAULT_BGM, "main_attraction_phonk.mp3")
        path = nr.pick_bgm({})
        self.assertIsNotNone(path)
        self.assertTrue(path.exists())
        self.assertIn("phonk", path.name.lower())

    def test_bgm_volume_is_quiet_and_narrator_balanced(self):
        self.assertLessEqual(nr.BGM_VOLUME, 0.08)
        self.assertGreater(nr.BGM_VOLUME, 0.0)
        self.assertEqual(nr.VOICE_VOLUME, 1.6)

    def test_audio_filter_constant_bgm_no_ducking(self):
        af = nr.build_audio_filter(50.0, has_bgm=True)
        # BGM must stay constant: no sidechain ducking / pumping
        self.assertNotIn("sidechaincompress", af)
        self.assertNotIn("asplit=2", af)
        self.assertIn("amix=inputs=2:normalize=0", af)
        self.assertIn("loudnorm=I=-14:TP=-2.0:LRA=11[vo]", af)
        self.assertIn(f"volume={nr.BGM_VOLUME:.2f}[bg]", af)
        self.assertIn("alimiter=limit=0.95", af)

    def test_audio_filter_fallback_without_bgm(self):
        af = nr.build_audio_filter(50.0, has_bgm=False)
        self.assertNotIn("amix", af)
        self.assertIn("loudnorm=I=-14:TP=-1.5:LRA=11[a]", af)

    def test_human_voice_selection(self):
        self.assertIn("MultilingualNeural", nr.DEFAULT_VOICE)
        # Default fallback
        self.assertEqual(nr.pick_voice({}), nr.DEFAULT_VOICE)
        # Filters out robotic legacy GuyNeural and upgrades to modern human voice
        self.assertEqual(nr.pick_voice({"narrator_voice": "en-US-GuyNeural"}), nr.DEFAULT_VOICE)
        # Keeps authentic human multilingual voices
        self.assertEqual(nr.pick_voice({"narrator_voice": "en-US-BrianMultilingualNeural"}),
                         "en-US-BrianMultilingualNeural")


class TestSentenceMapping(unittest.TestCase):
    def test_exact_sentence_boundary_mapping(self):
        lines = [
            {"text": "He Stole a Car in 15 Seconds with a Dark-Web Gadget.", "start": 0, "end": 10},
            {"text": "Mark Rober bought a 12,000-dollar relay-attack kit from the dark web.", "start": 10, "end": 20},
            {"text": "He rebuilt it with cheap baby-monitor parts, and used it to unlock and start a real car.", "start": 20, "end": 30},
        ]
        sentences = [
            (0.05, 3.71, "He Stole a Car in 15 Seconds with a Dark-Web Gadget."),
            (3.76, 4.61, "Mark Rober bought a 12,000-dollar relay-attack kit from the dark web."),
            (8.37, 5.46, "He rebuilt it with cheap baby-monitor parts, and used it to unlock and start a real car."),
        ]
        timed = nr.map_sentences_to_lines(lines, sentences, total_duration=13.83)
        self.assertEqual(len(timed), 3)
        self.assertEqual(timed[0]["out_start"], 0.05)
        self.assertEqual(timed[0]["out_end"], 3.76)
        self.assertEqual(timed[1]["out_start"], 3.76)
        self.assertEqual(timed[1]["out_end"], 8.37)
        self.assertEqual(timed[2]["out_start"], 8.37)
        self.assertEqual(timed[2]["out_end"], 13.83)

    def test_proportional_fallback_without_boundaries(self):
        lines = [
            {"text": "Line one here.", "start": 0, "end": 10},
            {"text": "Line two is slightly longer here.", "start": 10, "end": 20},
        ]
        timed = nr.map_sentences_to_lines(lines, sentences=[], total_duration=10.0)
        self.assertEqual(len(timed), 2)
        self.assertEqual(timed[0]["out_start"], 0.0)
        self.assertAlmostEqual(timed[-1]["out_end"], 10.0, places=2)
        self.assertLess(timed[0]["out_end"], timed[1]["out_end"])


class TestOriginalAudio(unittest.TestCase):
    def test_plan_original_audio_cuts(self):
        lines = [
            {"text": "He Escaped 100 Real Cops.", "start": 0.0, "end": 10.0},
            {"text": "Jimmy introduces the challenge.", "start": 25.0, "end": 35.0},
            {"text": "Nolan runs through the first door.", "start": 60.0, "end": 72.0},
            {"text": "The massive explosion diversion.", "start": 120.0, "end": 130.0},
            {"text": "They corner him in the dead end.", "start": 200.0, "end": 210.0},
            {"text": "The cops catch him and win.", "start": 280.0, "end": 292.0},
        ]
        cuts, timed, total_duration = nr.plan_original_audio_cuts(lines, source_duration=300.0, target_total=56.0)
        self.assertEqual(len(cuts), 6)
        self.assertEqual(len(timed), 6)
        self.assertLessEqual(total_duration, 59.0)
        self.assertGreaterEqual(total_duration, 45.0)

        # First line is marked as TitleCard
        self.assertTrue(timed[0]["is_title"])
        self.assertFalse(timed[1]["is_title"])

        # Cuts match timeline positions and stay within source video duration
        for cut, item in zip(cuts, timed):
            self.assertEqual(cut["duration"], round(item["out_end"] - item["out_start"], 3))
            self.assertGreaterEqual(cut["src_start"], 0.0)
            self.assertLessEqual(cut["src_start"] + cut["duration"], 300.0)

    def test_build_original_audio_filter(self):
        # With BGM
        af_bgm = nr.build_original_audio_filter(50.0, has_bgm=True)
        self.assertIn("[0:a]aresample=44100", af_bgm)
        self.assertIn("loudnorm=I=-14:TP=-1.5:LRA=11[orig]", af_bgm)
        self.assertIn("amix=inputs=2:normalize=0", af_bgm)
        self.assertIn("alimiter=limit=0.95[a]", af_bgm)
        # Should NOT use [1:a] as voice
        self.assertNotIn("[vo]", af_bgm)

        # Without BGM
        af_no_bgm = nr.build_original_audio_filter(50.0, has_bgm=False)
        self.assertIn("[0:a]aresample=44100", af_no_bgm)
        self.assertIn("loudnorm=I=-14:TP=-1.5:LRA=11[a]", af_no_bgm)
        self.assertNotIn("amix", af_no_bgm)


class TestPayloadTooLargeRecovery(unittest.TestCase):
    """Run #98 died on a Groq HTTP 413; the transcript now shrinks and retries."""

    def test_detects_413(self):
        self.assertTrue(nr.is_payload_too_large(RuntimeError(
            "HTTP 413 from https://api.groq.com: Request too large for model")))
        self.assertFalse(nr.is_payload_too_large(RuntimeError("HTTP 401 unauthorized")))

    def test_write_script_shrinks_the_transcript_and_recovers(self):
        segments = [{"start": float(i * 5), "end": float(i * 5 + 4), "text": "some words in the source"}
                    for i in range(60)]
        script_json = json.dumps({
            "title_hook": "He Turned Air Into Alcohol",
            "description": "He pulled CO2 from the air.",
            "lines": [{"text": "He pulled carbon dioxide straight out of the open air and turned it "
                               "into drinkable alcohol inside his garage lab.",
                       "start": i * 30, "end": i * 30 + 8}
                      for i in range(8)],
        })
        budgets = []
        real_condense = nr.condense_transcript
        calls = {"n": 0}

        def fake_condense(segments, block_seconds=20.0, max_words=nr.MAX_TRANSCRIPT_WORDS):
            budgets.append(max_words)
            return real_condense(segments, block_seconds=block_seconds, max_words=max_words)

        def fake_chat(system, user):
            calls["n"] += 1
            if calls["n"] == 1:
                raise RuntimeError("HTTP 413 from groq: Request too large")
            return script_json

        with mock.patch.object(nr, "condense_transcript", fake_condense), \
                mock.patch.object(nr, "chat_completion", fake_chat):
            script = nr.write_script(segments, "Turning Air Into Alcohol", "NileRed", 600.0)

        self.assertEqual(budgets[:2], [nr.TRANSCRIPT_BUDGETS[0], nr.TRANSCRIPT_BUDGETS[1]])
        self.assertEqual(len(script["lines"]), 8)


class TestPackageTitleValidation(unittest.TestCase):
    def setUp(self):
        self.info = {"channel_handle": "@NileRed", "packaging": {"shock_emojis": "😳"}}

    def test_question_hook_falls_back(self):
        self.assertEqual(nr.package_title("Can You Turn Air Into Alcohol?", "fallback", self.info),
                         "fallback")

    def test_hashtags_are_stripped(self):
        self.assertEqual(nr.package_title("He Turned Air Into Alcohol #shorts", "fallback", self.info),
                         "He Turned Air Into Alcohol 😳 (@NileRed/YT)")


if __name__ == "__main__":
    unittest.main(verbosity=2)
