#!/usr/bin/env python3
"""Regenerate matching render metadata for the licensed Commons source."""

from __future__ import annotations

from pathlib import Path

from creator_backlog_crawler import load_creator_catalog, write_run_artifacts

SOURCE_TITLE = "Matt Damon Takes the ALSA Ice Bucket Challenge!"
FORMATTED_TITLE = "Matt Damon Takes the ALSA Ice Bucket Challenge! 😳 (@water/YT)"
SOURCE_ID = "commons_34962288"
SOURCE_URL = "https://commons.wikimedia.org/wiki/File:Matt_Damon_Takes_the_ALSA_Ice_Bucket_Challenge!.webm"
OUTPUT_FILENAME = "hypit_water_matt_damon_ice_bucket.mp4"


def main() -> None:
    creators = load_creator_catalog(Path("creator_catalog.json")).get("creators", {})
    creator_info = creators.get("water", {})
    selection = {
        "source_video": {
            "video_id": SOURCE_ID,
            "url": SOURCE_URL,
            "title": SOURCE_TITLE,
        },
        "formatted_title": FORMATTED_TITLE,
        "output_filename": OUTPUT_FILENAME,
    }
    write_run_artifacts(selection, creator_info)


if __name__ == "__main__":
    main()
