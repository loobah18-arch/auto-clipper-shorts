#!/usr/bin/env python3
"""Regenerate matching render metadata for the licensed Commons source."""

from __future__ import annotations

from pathlib import Path

from creator_backlog_crawler import load_creator_catalog, write_run_artifacts

SOURCE_TITLE = "Adaptive Sports- Life Changing and Lifesaving for Athletes"
FORMATTED_TITLE = "Adaptive Sports: Life Changing and Lifesaving for Athletes 😳 (@usnavy/YT)"
SOURCE_ID = "commons_70466203"
SOURCE_URL = "https://commons.wikimedia.org/wiki/File:Adaptive_Sports-_Life_Changing_and_Lifesaving_for_Athletes.webm"
OUTPUT_FILENAME = "hypit_adaptive_sports_life_changing.mp4"


def main() -> None:
    creators = load_creator_catalog(Path("creator_catalog.json")).get("creators", {})
    creator_info = creators.get("adaptive_sports", {})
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
