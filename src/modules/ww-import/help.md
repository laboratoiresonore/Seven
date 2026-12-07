# WhimWeaver Import Module Help

## Commands

### `import-character <path>`
Import a character card from WhimWeaver ST. Supports both v2 and v3 formats.

### `import-scenario <path>`
Import a scenario from WhimWeaver ST.

### `import-lorebook <path>`
Import a lorebook from WhimWeaver ST.

### `list-imports`
List all previously imported items.

### `clear-cache`
Remove all imported files.

## Examples

```
> ww-import import-character C:/Users/legui/SillyTavern/data/77/characters/AvrilLavigne.png
> ww-import import-scenario D:/AI/whimweaver-scenarios/SummerFest.json
> ww-import list-imports
```

## Configuration

No configuration required. The module auto-detects the import format.
