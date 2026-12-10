#!/usr/bin/env python3
"""Regenerate render metadata for the bundled matching MrBeast source."""

from __future__ import annotations

import os
from pathlib import Path

from creator_backlog_crawler import load_creator_catalog, write_run_artifacts


def main() -> None:
    source_title = os.environ["BUNDLED_TITLE"]
    formatted_title = os.environ["BUNDLED_FORMATTED"]
    creators = load_creator_catalog(Path("creator_catalog.json")).get("creators", {})
    creator_info = creators.get("mrbeast", {})
    selection = {
        "source_video": {
            "video_id": "GKz-NtMJFg8",
            "url": "https://youtube.com/shorts/GKz-NtMJFg8",
            "title": source_title,
        },
        "formatted_title": formatted_title,
        "output_filename": "hypit_mrbeast_bundled.mp4",
    }
    write_run_artifacts(selection, creator_info)


if __name__ == "__main__":
    main()
