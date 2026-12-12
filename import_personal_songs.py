#!/usr/bin/env python3
"""Import downloaded personal song Markdown files from songs/ into songs.json."""

import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parent
SONGS_DIR = ROOT / "songs"
SONGS_JSON = ROOT / "songs.json"
CHORD_TOKEN = re.compile(
    r"^[A-G][#b]?(?:m|min|maj|dim|aug|sus|add|m7|maj7|7|9|11|13|add9|sus2|sus4|2|4|5|6)*(?:/[A-G][#b]?)?$",
    re.IGNORECASE,
)


def is_chord_line(line):
    tokens = line.strip().replace("|", " ").split()
    if not tokens:
        return False
    return all(CHORD_TOKEN.fullmatch(token.strip("[](){} ,;:")) for token in tokens)


def metadata_value(markdown, name, default=""):
    match = re.search(rf"^\*\*{re.escape(name)}:\*\*\s*(.*?)\s*(?:<br>)?\s*$", markdown, re.MULTILINE)
    return match.group(1).strip() if match else default


def parse_personal_song(path):
    markdown = path.read_text(encoding="utf-8")
    title_match = re.search(r"^#\s+(.+?)\s*$", markdown, re.MULTILINE)
    genre = metadata_value(markdown, "Genre")
    source = metadata_value(markdown, "Source")
    body_match = re.search(r"```text[ \t]*\n(.*?)\n```", markdown, re.DOTALL)
    if not title_match or (source.casefold() != "personal" and genre.casefold() != "personal") or not body_match:
        return None

    body = body_match.group(1).replace("\r\n", "\n").replace("\r", "\n")
    lines = []
    for text in body.split("\n"):
        line = {"text": text}
        if is_chord_line(text):
            line["is_chord"] = True
        lines.append(line)

    return {
        "title": title_match.group(1).strip(),
        "filename": path.name,
        "capo": metadata_value(markdown, "Capo", "None") or "None",
        "genre": genre or "Personal",
        "strumming": metadata_value(markdown, "Strumming", "N/A") or "N/A",
        "key": metadata_value(markdown, "Key", "N/A") or "N/A",
        "singer": metadata_value(markdown, "Singer", "None") or "None",
        "language": metadata_value(markdown, "Language", "Nepali") or "Nepali",
        "source": "personal",
        "lines": lines,
    }


def main():
    songs = json.loads(SONGS_JSON.read_text(encoding="utf-8"))
    by_filename = {song["filename"]: song for song in songs}
    imported = []

    for path in sorted(SONGS_DIR.glob("*.md")):
        song = parse_personal_song(path)
        if song:
            existing = by_filename.get(song["filename"])
            if existing and existing.get("source") != "personal":
                print(f"Skipped {song['filename']}: it matches an existing song filename.")
                continue
            by_filename[song["filename"]] = song
            imported.append(song["filename"])

    updated = sorted(by_filename.values(), key=lambda song: song["title"].casefold())
    SONGS_JSON.write_text(json.dumps(updated, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Imported {len(imported)} personal song(s) into songs.json.")
    for filename in imported:
        print(f"  {filename}")


if __name__ == "__main__":
    main()
