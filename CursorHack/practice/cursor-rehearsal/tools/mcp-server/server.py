"""
Quick Notes MCP server.

Exposes the same operations as notes.py as MCP tools, so Cursor can drive
the app directly from chat (e.g., "seed 5 fake notes, then list them").
"""

from __future__ import annotations

import json
import random
from datetime import datetime, timezone
from pathlib import Path

from fastmcp import FastMCP

# Resolve relative to this file so it works no matter where Cursor launches it.
ROOT = Path(__file__).resolve().parents[2]
NOTES_FILE = ROOT / "notes.json"

mcp = FastMCP("quick-notes")


def _read_notes() -> list[dict]:
    if not NOTES_FILE.exists():
        return []
    return json.loads(NOTES_FILE.read_text(encoding="utf-8"))


def _write_notes(notes: list[dict]) -> None:
    NOTES_FILE.write_text(json.dumps(notes, indent=2), encoding="utf-8")


@mcp.tool
def add_note(text: str) -> dict:
    """Append a note with the current ISO timestamp."""
    notes = _read_notes()
    entry = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "text": text,
    }
    notes.append(entry)
    _write_notes(notes)
    return entry


@mcp.tool
def list_notes(limit: int = 5) -> list[dict]:
    """Return the most recent notes, newest first."""
    notes = _read_notes()
    notes.sort(key=lambda n: n["ts"], reverse=True)
    return notes[:limit]


@mcp.tool
def reset_notes() -> str:
    """Delete the notes store."""
    if NOTES_FILE.exists():
        NOTES_FILE.unlink()
    return "Notes reset."


@mcp.tool
def seed_demo_notes(count: int = 5) -> dict:
    """Replace the store with `count` realistic-looking demo notes."""
    samples = [
        "email Alex about the deck",
        "review PR #142 before standup",
        "book dentist for next month",
        "look into rate-limit on /api/sync",
        "buy coffee filters",
        "draft retro notes from Tuesday",
        "investigate flaky login test",
    ]
    chosen = random.sample(samples, k=min(count, len(samples)))
    notes = [
        {"ts": datetime.now(timezone.utc).isoformat(), "text": text}
        for text in chosen
    ]
    _write_notes(notes)
    return {"created": len(notes), "notes": notes}


if __name__ == "__main__":
    mcp.run()
