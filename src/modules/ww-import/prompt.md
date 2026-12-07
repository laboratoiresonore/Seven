# WhimWeaver Import Module

This module provides utilities for importing content from WhimWeaver SillyTavern extensions.

## Supported Imports

- **Character Cards**: Import v2 and v3 character cards (PNG/JSON)
- **Scenarios**: Import scenario data and metadata
- **Lorebooks**: Import world lore and narrative context

## Usage

```
ww-import import-character <path/to/character.png or character.json>
ww-import import-scenario <path/to/scenario.json>
ww-import import-lorebook <path/to/lorebook.json>
ww-import list-imports
ww-import clear-cache
```

## Implementation Notes

- All imports are validated against the weaverCare safety schema
- Imported content is stored in the `data/imports/` directory
- Duplicate detection prevents redundant imports
