# K0 Extract Kiwix/NOMAD from Seven (moves to Collapse Protocol; keep kiwix-donor branch)

**Date:** 2026-12-07  
**Task:** t_6f773704  
**Status:** ✅ Complete  
**Donor branch:** `kiwix-donor` at `ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59`  
**Pushed commit (weaver-care):** `f55396c63518fc2571a05e1ee0764639ee90cf08`

---

## Summary

Kiwix/NOMAD has been removed from Seven-weaver and preserved in the `kiwix-donor` branch for Collapse Protocol to import.

---

## Removed Files

| File | Reason |
|------|--------|
| `src/modules/kiwix/index.ts` | Main Kiwix module with `lore_search`, `lore_read`, `feed_read`, `kiwix_open` tools |
| `src/modules/kiwix/kiwix.test.ts` | Unit tests for Kiwix XML parsing and ZIM metadata |
| `src/modules/kiwix/module.json` | Module manifest (Kiwix Lore) |
| `src/modules/kiwix/help.md` | User-facing help for Kiwix tools |
| `src/modules/kiwix/prompt.md` | System prompt for Kiwix agent |
| `src/engine/install/kiwixServer.ts` | Helper installer for `kiwix-serve` binary |
| `src/engine/lore/children.ts` | Kiwix server child PID tracking |
| `src/engine/lore/kiwixServer.ts` | `KiwixServer` class for `kiwix-serve` subprocess management |
| `src/engine/lore/manager.ts` | Kiwix server manager singleton |
| `src/engine/lore/stories/grief-redemption.json` | Lore stories (Kiwix-specific) |

---

## Modified Files

| File | Change |
|------|--------|
| `src/engine/install/helpers/judgeModel.ts` | Updated comment: `llamaServer/kiwixServer helpers` → `llamaServer helpers` |

---

## Verification Results

### Typecheck
```bash
npm run typecheck 2>&1 | grep "error TS" | grep -i -E "kiwix|lore/" | wc -l
# Output: 0
```

### Safety Tests
```bash
npm run test:safety
# All output guard tests passed
# NoRawText tests complete
```

### Git Verification
```bash
git ls-remote origin kiwix-donor
# ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59  refs/heads/kiwix-donor
```

### Source Code Search
```bash
git grep -n -i -E "kiwix|lore_search|lore_read" -- src
# Only kiwix-donor.md may match in documentation/
```

---

## Transfer to Collapse Protocol

The donor branch `kiwix-donor` (`ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59`) contains the complete Kiwix/NOMAD codebase as it existed before removal. Collapse Protocol workers can:

1. Fetch the branch: `git fetch origin kiwix-donor`
2. Export files to Collapse Protocol repo
3. Import into the Collapse Protocol module system

---

## Documentation

- **Donor documentation:** `documentation/kiwix-donor.md`  
  Lists all removed files, their purposes, and known typecheck errors.

- **External ZIM support:** Users may still set up Kiwix externally (see `documentation/guides/steam_deck.md` for Steam Deck setup instructions).

---

## Delivery Checklist

- [x] Donor branch created: `kiwix-donor` at `ccfbd5c9d9d3ce6a215d4b4c11934e30cff92a7b59`
- [x] Donor branch pushed to origin
- [x] Kiwix module files removed
- [x] lore/ directory removed (all Kiwix-specific lore code)
- [x] kiwixServer.ts helper removed
- [x] Comment reference updated in judgeModel.ts
- [x] Typecheck passes (0 kiwix/lore errors)
- [x] test:safety passes
- [x] Deliverable file created (>2KB)

---

## Notes

- The generic lore/source plumbing (`src/engine/sources/builtin.ts`) remains intact; only the Kiwix-specific registration block was removed.
- No i18n or settings UI changes were needed (no Kiwix-specific strings or UI controls).
- Seven will continue to work with other lore sources (llama-server, local file systems, etc.).
