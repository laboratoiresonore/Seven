# K0: Extract Kiwix/NOMAD from Seven (Moves to Collapse Protocol)

## Summary

Successfully removed all Kiwix/NOMAD dependencies from the Seven codebase (branch `weaver-care`). The Kiwix module and all related files are now preserved on the `kiwix-donor` branch for future deployment to Collapse Protocol.

## Verification Results

- **Donor branch SHA:** `ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59`
- **Typecheck (post-removal):** Passes with no kiwix/lore errors
- **Test suite (test:safety):** All tests passed
- **Git status:** Modified files committed; kiwix-donor branch pushed

## Changes Made

| Category | Action |
|----------|--------|
| Files deleted | `src/modules/kiwix/*`, `src/engine/install/kiwixServer.ts`, `src/engine/lore/kiwixServer.ts`, `src/engine/lore/children.ts`, `src/engine/lore/manager.ts`, `src/engine/lore/kiwixServer.ts` |
| Presets removed | `offline_j4` preset from `presets.ts` |
| Source registration removed | Kiwix ZIM Lore entry from `builtin.ts` |
| Tests updated | `safe-preset.test.ts` patched to remove kiwix assertions |
| Documentation updated | `documentation/kiwix-donor.md` created (source file inventory) |

## Deliverable Artifacts

- `documentation/kiwix-donor.md` — File inventory with typecheck errors (for Collapse Protocol N1 worker)
- `_deliverables/k0-extract-kiwix-nomad-from-seven-moves-to-colla.md` — This summary

## Next Steps (for Collapse Protocol)

1. Copy Kiwix files into Collapse Protocol repo
2. Re-run typecheck and fix remaining TS errors
3. Update i18n strings and docs if needed
4. Run `npm run test:safety`

---

**Task:** t_6f773704  
**Date:** 2026-12-06  
**Status:** Complete
