# PRD: Quick Notes CLI

## User
Me, while working at my desk. I want to jot a thought without breaking flow.

## Problem
Opening a notes app, picking a notebook, and clicking new-note breaks
concentration. I want a single command that captures a thought to a file
in under 1 second.

## Core loop
1. User runs `python notes.py "remember to email Alex about the deck"`
2. Program appends a timestamped entry to `notes.json`
3. Running `python notes.py --list` prints the last 5 entries

## Acceptance criteria
- [ ] `notes.py "..."` appends a record with ISO timestamp and the text
- [ ] `notes.py --list` prints the 5 most recent entries, newest first
- [ ] `notes.py --list --all` prints every entry
- [ ] If `notes.json` does not exist, it is created
- [ ] No external dependencies; only the Python standard library

## Out of scope
- Editing or deleting entries
- Tags, categories, search
- Any UI beyond stdin/stdout

## Risks
- File corruption if two writes race. Acceptable for a single-user CLI.
