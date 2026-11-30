#!/usr/bin/env python3
"""
Unit tests for Hypit Video Engine.
Validates SVML/SVS/SVRun parsing, subtitle generation, and pipeline integrity.
"""

import json
import unittest
from pathlib import Path
from hypit_engine import (
    ARC_STAGES, HypitSVMLParser, HypitRunParser, HypitEngine,
    build_arc_filter_complex, plan_arc_cuts, hook_anchor_from_rms, sample_rms,
)
from creator_backlog_crawler import build_stage_script, format_tested_proved_hook

ROOT_DIR = Path(__file__).resolve().parent
SOURCES_DIR = ROOT_DIR / "sources"


class TestHypitEngine(unittest.TestCase):

    def setUp(self):
        self.svrun_path = SOURCES_DIR / "production.svrun"
        self.look_path = SOURCES_DIR / "look.svs"
        self.challenge_svml = SOURCES_DIR / "mrbeast_challenge.svml"

    def test_sources_exist(self):
        self.assertTrue(self.challenge_svml.exists(), "mrbeast_challenge.svml should exist")
        self.assertTrue(self.svrun_path.exists(), "production.svrun should exist")
        self.assertTrue(self.look_path.exists(), "look.svs should exist")

    def test_svml_parser(self):
        parser = HypitSVMLParser(self.challenge_svml).parse()
        self.assertEqual(parser.canvas_width, 1080)
        self.assertEqual(parser.canvas_height, 1440)
        self.assertEqual(parser.fps, 30)
        self.assertEqual(parser.timeline_duration, 60.0)
        self.assertIn("title-hook", parser.windows)
        self.assertIn("hook", parser.windows)
        self.assertIn("comeback", parser.windows)
        self.assertIn("climax", parser.windows)
        self.assertIn("payoff", parser.windows)
        self.assertIn("intro", parser.script_segments)
        self.assertIn("opening", parser.script_segments)
        self.assertIn("comeback", parser.script_segments)
        self.assertIn("payoff", parser.script_segments)

    def test_svrun_parser(self):
        run_parser = HypitRunParser(self.svrun_path).parse()
        self.assertIsNotNone(run_parser.author_svml)
        self.assertTrue(run_parser.author_svml.exists())
        self.assertIn("mrbeast_raw", run_parser.inputs)
        self.assertIn("narrator_intro", run_parser.inputs)
        self.assertIsNotNone(run_parser.target_output)

    def test_direct_svml_parsing_in_engine(self):
        """Validates that passing an .svml file directly to HypitEngine works without an .svrun manifest."""
        nile_svml = SOURCES_DIR / "nileblue_experiment.svml"
        engine = HypitEngine(nile_svml)
        self.assertEqual(engine.svml.timeline_duration, 60.0)
        self.assertEqual(engine.svrun.author_svml, nile_svml)
        self.assertIn("mrbeast_raw", engine.svrun.inputs)

    def test_subtitle_generation(self):
        engine = HypitEngine(self.svrun_path)
        test_ass = ROOT_DIR / "test_subtitles.ass"
        try:
            ass_path = engine.generate_subtitles(test_ass)
            self.assertTrue(ass_path.exists())
            content = ass_path.read_text(encoding="utf-8")
            self.assertIn("PlayResX: 1080", content)
            self.assertIn("PlayResY: 1440", content)
            self.assertIn("CAN HE ESCAPE", content)
            self.assertIn("BEHIND ME ARE 100 COPS!", content)
            self.assertIn("AND WON THAT HALF A MILLION DOLLARS!", content)
            self.assertIn("Style: TitleYellow", content)
            self.assertIn("Style: SimpleWhite", content)
            self.assertIn("Style: Badge", content)
            self.assertIn("$500,000 ESCAPE CHALLENGE", content)
        finally:
            if test_ass.exists():
                test_ass.unlink()

    def test_sfx_bed_generation(self):
        engine = HypitEngine(self.svrun_path)
        test_wav = ROOT_DIR / "test_sfx_bed.wav"
        try:
            bed = engine.generate_sfx_bed(test_wav, duration=10.0)
            self.assertIsNotNone(bed)
            self.assertTrue(test_wav.exists())
            self.assertGreater(test_wav.stat().st_size, 1000)
        finally:
            if test_wav.exists():
                test_wav.unlink()

    def test_refuse_mismatched_footage_fallback(self):
        """Verifies engine rejects using MrBeast footage when rendering NileBlue without raw video."""
        nile_svml = SOURCES_DIR / "nileblue_experiment.svml"
        engine = HypitEngine(nile_svml, creator="nileblue")
        # Trying to render without raw video must raise FileNotFoundError, NOT use mrbeast_raw
        with self.assertRaises(FileNotFoundError) as ctx:
            engine.render(destination=ROOT_DIR / "output" / "test_fake.mp4")
        self.assertIn("Refusing to substitute mismatched MrBeast footage", str(ctx.exception))


class TestPerVideoScript(unittest.TestCase):
    """The per-video hook->payoff script must drive captions and HUD badges."""

    def setUp(self):
        self.info = {
            "name": "NileRed",
            "channel_handle": "@NileRed",
            "packaging": {"shock_emojis": "😳"},
            "hud_theme": {"badge_prefix": "🧪"},
        }
        self.script_path = ROOT_DIR / "test_run_script.json"
        source_title = "Turning Cotton Balls into Cotton Candy"
        script = build_stage_script(
            source_title, format_tested_proved_hook(source_title, self.info), self.info
        )
        self.script_path.write_text(json.dumps(script), encoding="utf-8")

    def tearDown(self):
        if self.script_path.exists():
            self.script_path.unlink()

    def test_script_overrides_cues_and_badges(self):
        engine = HypitEngine(
            SOURCES_DIR / "nileblue_experiment.svml",
            creator="nileblue",
            script_path=self.script_path,
        )
        cues = engine.get_cues()
        badges = engine.get_hud_badges()
        texts = " ".join(text for _, _, text in cues)
        self.assertIn("COTTON BALLS", texts)
        self.assertIn("COTTON CANDY", texts)
        self.assertNotIn("RED BULL", texts)
        self.assertEqual(len(badges), 6)
        self.assertIn("COTTON BALLS → COTTON CANDY", badges[0][2])

    def test_engine_falls_back_without_script(self):
        engine = HypitEngine(SOURCES_DIR / "nileblue_experiment.svml", creator="nileblue")
        texts = " ".join(text for _, _, text in engine.get_cues())
        self.assertIn("RED BULL", texts)


class TestStoryArcCutting(unittest.TestCase):
    """Validates 6-stage story-arc cutting (HOOK -> RISING ACTION -> CONFLICT -> COMEBACK -> RISING ACTION -> PAYOFF)."""

    def test_arc_stage_order(self):
        self.assertEqual(
            [stage for stage, _ in ARC_STAGES],
            ["HOOK", "RISING ACTION", "CONFLICT", "COMEBACK", "RISING ACTION", "PAYOFF"],
        )

    def test_arc_weights_sum_to_one(self):
        self.assertAlmostEqual(sum(w for _, w in ARC_STAGES), 1.0, places=6)

    def test_plan_without_narration_sums_to_duration(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=False)
        self.assertIsNotNone(cuts)
        self.assertEqual(len(cuts), 6)
        self.assertAlmostEqual(sum(dur for _, _, dur in cuts), 60.0, places=6)

    def test_plan_windows_monotonic_nonoverlapping_and_bounded(self):
        raw = 900.0
        cuts = plan_arc_cuts(raw, 60.0, has_narration=False)
        cursor = 0.0
        for _, start, dur in cuts:
            self.assertGreaterEqual(start, cursor)  # spread across raw, never overlaps
            cursor = start + dur
        self.assertAlmostEqual(cursor, raw, places=6)  # PAYOFF lands at the raw end

    def test_plan_with_narration_pins_hook_to_intro(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=True)
        self.assertIsNotNone(cuts)
        self.assertAlmostEqual(cuts[0][2], 3.75, places=6)
        self.assertAlmostEqual(sum(dur for _, _, dur in cuts), 60.0, places=6)

    def test_plan_without_narration_hook_is_proportional(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=False)
        self.assertAlmostEqual(cuts[0][2], 0.14 * 60.0, places=6)

    def test_plan_returns_none_when_raw_unknown_or_too_short(self):
        self.assertIsNone(plan_arc_cuts(None, 60.0, has_narration=False))
        self.assertIsNone(plan_arc_cuts(0.0, 60.0, has_narration=False))
        self.assertIsNone(plan_arc_cuts(30.0, 60.0, has_narration=False))

    def test_filter_builder_concatenates_six_segments(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=False)
        fc = build_arc_filter_complex(cuts, 1080, 1920, "sub.ass", ":fontsdir=/x", has_narration=False, has_sfx=False)
        self.assertIn("concat=n=6:v=1:a=0", fc)
        self.assertIn("concat=n=6:v=0:a=1", fc)
        self.assertIn("subtitles='sub.ass'", fc)
        self.assertEqual(fc.count(":v]trim=start="), 6)
        self.assertEqual(fc.count(":a]atrim=start="), 6)
        self.assertNotIn("[2:a]", fc)

    def test_filter_crops_with_top_bias(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=False)
        fc = build_arc_filter_complex(cuts, 1080, 1920, "sub.ass", "", has_narration=False, has_sfx=False)
        self.assertIn("crop=1080:1920:(iw-ow)/2:(ih-oh)/4,", fc)
        self.assertNotIn("crop=1080:1920,", fc)

    def test_filter_builder_narration_mixes_intro_vox(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=True)
        fc = build_arc_filter_complex(cuts, 1080, 1920, "sub.ass", "", has_narration=True, has_sfx=True)
        self.assertIn("[1:a]volume=1.40[a_vox];", fc)
        self.assertIn("[2:a]volume=0.90[a_sfx];", fc)
        self.assertIn("alimiter=limit=0.95[a]", fc)

    def test_filter_builder_without_narration_uses_original_audio_only(self):
        cuts = plan_arc_cuts(900.0, 60.0, has_narration=False)
        fc = build_arc_filter_complex(cuts, 1080, 1920, "sub.ass", "", has_narration=False, has_sfx=False)
        self.assertNotIn("[a_vox]", fc)
        self.assertNotIn("[1:a]", fc)
        # All 6 stages must use original source audio [0:a]
        self.assertEqual(fc.count("[0:a]atrim=start="), 6)
        self.assertIn("concat=n=6:v=0:a=1[a_dialogue];", fc)
        self.assertIn("[a_dialogue]alimiter=limit=0.95[a]", fc)


class TestHookAnchor(unittest.TestCase):
    """The HOOK stage opens on the loudest moment, not an arbitrary gap offset."""

    def test_anchor_centres_the_loudest_bucket_in_the_hook(self):
        rms = [10.0] * 20
        rms[12] = 900.0  # loudest at 6.0-6.5s
        start = hook_anchor_from_rms(rms, 0.5, 4.0)
        self.assertAlmostEqual(start, 6.25 - 0.3 * 4.0, places=3)

    def test_anchor_clamps_inside_the_sampled_span(self):
        self.assertEqual(hook_anchor_from_rms([900.0] + [1.0] * 9, 0.5, 4.0), 0.0)
        self.assertIsNone(hook_anchor_from_rms([], 0.5, 4.0))
        self.assertIsNone(hook_anchor_from_rms([1.0], 0.5, 0.0))

    def test_sample_rms_is_safe_without_a_readable_file(self):
        self.assertEqual(sample_rms(Path("/nonexistent/source.mp4"), 10.0), [])


if __name__ == "__main__":
    unittest.main()
