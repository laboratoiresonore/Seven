# WhimWeaver Import

Bring in SillyTavern / WhimWeaver content.

- import_character: character card as PNG or JSON (v1, v2, v3). A card's embedded lorebook becomes its own lorebook.
- import_scenario: scenario JSON (title, description, characters, settings).
- import_lorebook: lorebook / world-info JSON.
- list_imported_characters, list_imported_scenarios, list_imported_lorebooks.
- get_scenario_templates, create_scenario_from_template: summer_fest, winter_escape, cyberpunk_heist, medieval_mystery, space_opera, horror_mystery.

Imports are deduplicated by content. Everything stays on this machine.
