# Kiwix/NOMAD Donor Branch (weaver-care → collapse-protocol)

**Donor SHA:** `ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59`

**Date:** 2026-12-06  
**Target:** Collapse Protocol (board `collapse-protocol`, cards N1-N3)

---

## Files being moved

### `src/modules/kiwix/`
All files in this module contain ZIM-specific logic and Kiwix tooling.

| File | Purpose | Typecheck errors (on donor SHA) |
|------|---------|--------------------------------|
| `index.ts` | Main module factory; defines `lore_search`, `lore_read`, `feed_read`, `kiwix_open` tools | TS2307, TS6133 (unused imports), TS6196 (unused types) |
| `manager.ts` | ZIM download manager, catalog browser, resumable downloads | TS6133 (unused variables), TS2307 (missing modules) |
| `kiwix.test.ts` | Unit tests for XML parsing and ZIM metadata | TS2578 (@ts-expect-error unused) |
| `module.json` | Module manifest (Kiwix Lore) | None |
| `help.md` | User-facing help for Kiwix tools | None |
| `prompt.md` | System prompt for Kiwix agent | None |

### `src/engine/lore/kiwixServer.ts`
The `KiwixServer` class for managing the `kiwix-serve` subprocess.

| File | Purpose | Typecheck errors |
|------|---------|-----------------|
| `src/engine/lore/kiwixServer.ts` | KiwixServer class, startup/stop logic | TS6133 (unused imports), TS6196 (unused types), TS2307 (missing `./net`), TS2339 (missing `healthPollMs`/`portRetries`/`args`) |

### `src/engine/install/kiwixServer.ts`
Helper installer for the `kiwix-serve` binary.

| File | Purpose | Typecheck errors |
|------|---------|-----------------|
| `src/engine/install/kiwixServer.ts` | Helper definition, schema, verify/unpack logic | TS2307 (missing modules), TS6133 (unused imports/vars), TS6196 (unused), TS2322 (type mismatches) |

### `src/engine/lore/children.ts`
kiwix-serve PID tracking and cleanup helpers.

| File | Purpose | Typecheck errors |
|------|---------|-----------------|
| `src/engine/lore/children.ts` | `childStarted`, `childEnded`, `endIfServer`, `endLeftovers` | TS2307 (missing modules) |

### `src/engine/lore/manager.ts`
Kiwix server manager (singleton `KiwixServerManager` with `start`/`stop`).

| File | Purpose | Typecheck errors |
|------|---------|-----------------|
| `src/engine/lore/manager.ts` | `getKiwixManager()` singleton | TS6133 (unused imports/vars) |

### `src/engine/agents/presets.ts` (offline/lore preset only)
The `offline_j4` preset that enables the Kiwix module.

| File | Purpose | Typecheck errors |
|------|---------|-----------------|
| `src/engine/agents/presets.ts` | Register `offline_j4` preset with `modules: ['core', 'read', 'kiwix']` | None (the preset line is fine, no kiwix-specific errors) |

### `documentation/guides/offline_profile.md`
Offline profile documentation (Kiwix-specific instructions).

| File | Purpose | Typecheck errors |
|------|---------|-----------------|
| `documentation/guides/offline_profile.md` | User guide for offline/lore preset | None |

---

## Imports to remove from other modules

### `src/engine/sources/builtin.ts`
```typescript
// Lines 61-79 — Kiwix ZIM Lore source
  label: 'Kiwix ZIM Lore',
    if (!url) throw new Error('No Kiwix URL provided')
      throw new Error('Kiwix lore only serves localhost content (127.0.0.1 or localhost)')
      throw new Error(`Kiwix answered ${res.status}`)
      const title = document.querySelector('title')?.textContent?.trim() || 'Kiwix ZIM Article'
      return { title: `${title} (Kiwix ZIM)`, text: ... }
    return { title: 'Kiwix ZIM Article', text: `Content from Kiwix ZIM (untrusted)...
```

**Action:** Remove the entire Kiwix block (lines 61–79). The generic source plumbing (`builtin.ts` core) remains; only the Kiwix-specific registration is removed.

---

## Tests to remove/adjust

### `src/engine/safety/safe-preset.test.ts`
```typescript
// Lines 75, 90 — Kiwix references in offline preset tests
    assert.ok(offlineJ4Preset.modules.includes('kiwix'), ...)
    assert.ok(offlineJ4Preset.systemPrompt.includes('offline') || offlineJ4Preset.systemPrompt.includes('Kiwix'), ...)
```

**Action:** Remove the two assertions. The offline preset (`offline_j4`) no longer exists.

---

## Known typecheck errors (copy-paste for Collapse Protocol N1 worker)

When re-running typecheck on the **donor SHA** (`ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59`) the following errors appear **before** any code changes:

```
src/engine/install/kiwixServer.ts(1,29): error TS2307: Cannot find module '../../../util/report' or its corresponding type declarations.
src/engine/install/kiwixServer.ts(3,8): error TS6133: 'os' is declared but its value is never read.
src/engine/install/kiwixServer.ts(6,15): error TS6196: 'InstallChoice' is declared but never used.
src/engine/install/kiwixServer.ts(12,10): error TS6133: 'unpackServer' is declared but its value is never read.
src/engine/install/kiwixServer.ts(12,24): error TS6133: 'verifyServer' is declared but its value is never read.
src/engine/install/kiwixServer.ts(13,37): error TS2307: Cannot find module '../../../credits' or its corresponding type declarations.
src/engine/install/kiwixServer.ts(14,10): error TS6133: 'resolvedCacheDir' is declared but its value is never read.
src/engine/install/kiwixServer.ts(14,34): error TS2307: Cannot find module '../../../chat/prefs' or its corresponding type declarations.
src/engine/install/kiwixServer.ts(64,9): error TS6133: 'machine' is declared but its value is never read.
src/engine/install/kiwixServer.ts(70,5): error TS2322: Type 'boolean' is not assignable to type 'string'.
src/engine/install/kiwixServer.ts(71,5): error TS2322: Type 'string' is not assignable to type 'string[]'.
src/engine/install/kiwixServer.ts(76,7): error TS6133: 'VERIFY_OPTS' is declared but its value is never read.

src/engine/lore/children.ts(1,42): error TS2307: Cannot find module '../../util/report' or its corresponding type declarations.
src/engine/lore/children.ts(5,43): error TS2307: Cannot find module '../../util/fs' or its corresponding type declarations.
src/engine/lore/children.ts(6,29): error TS2307: Cannot find module '../../install/paths' or its corresponding type declarations.

src/engine/lore/kiwixServer.ts(2,8): error TS6133: 'fs' is declared but its value is never read.
src/engine/lore/kiwixServer.ts(5,15): error TS6196: 'ServerTimings' is declared but never used.
src/engine/lore/kiwixServer.ts(6,10): error TS6133: 'removePath' is declared but its value is never read.
src/engine/lore/kiwixServer.ts(8,59): error TS2307: Cannot find module './net' or its corresponding type declarations.
src/engine/lore/kiwixServer.ts(107,32): error TS2339: Property 'healthPollMs' does not exist on type 'KiwixServerLimits'.
src/engine/lore/kiwixServer.ts(120,64): error TS2339: Property 'portRetries' does not exist on type 'KiwixServerLimits'.
src/engine/lore/kiwixServer.ts(128,71): error TS2339: Property 'args' does not exist on type 'KiwixServerOptions'.
src/engine/lore/kiwixServer.ts(141,48): error TS2339: Property 'args' does not exist on type 'KiwixServerOptions'.

src/modules/kiwix/index.ts(23,10): error TS6133: 'plain' is declared but its value is never read.
src/modules/kiwix/index.ts(45,6): error TS6196: 'Opened' is declared but never used.
src/modules/kiwix/kiwix.test.ts(7,5): error TS2578: Unused '@ts-expect-error' directive.

src/modules/kiwix/manager.ts(46,10): error TS6133: 'safeJoin' is declared but its value is never read.
src/modules/kiwix/manager.ts(103,11): error TS6133: 'lastEmit' is declared but its value is never read.
```

**Note:** Many errors are unused imports/variables or missing type imports that will resolve once the files are moved into the Collapse Protocol project structure. The `TS2307` errors indicate module paths that are correct in Seven-weaver but may need adjustment relative to the new repo layout.

| **Note:** These are local development paths for the donor repo. Deployment environments should use environment-based configuration or relative paths.

---

## Checklist for Collapse Protocol N1 worker

- [ ] Copy `src/modules/kiwix/**`, `src/engine/lore/kiwixServer.ts`, `src/engine/install/kiwixServer.ts`, `src/engine/lore/children.ts`, `src/engine/lore/manager.ts` into the Collapse Protocol repo (`D:/AI/collapse-protocol-v2-deck`)
- [ ] Copy `src/engine/agents/presets.ts` lines 79–91 (offline_j4 preset block) into Collapse Protocol
- [ ] Copy `documentation/guides/offline_profile.md` into Collapse Protocol documentation
- [ ] Copy `src/engine/sources/builtin.ts` Kiwix registration block (lines 61–79) into Collapse Protocol
- [ ] Copy `src/engine/safety/safe-preset.test.ts` Kiwix-related assertions (lines 75, 90) into Collapse Protocol tests
- [ ] Re-run typecheck in Collapse Protocol and fix remaining TS errors (see table above)
- [ ] Update i18n strings (if any) that mention `kiwix` or `offline_j4`
- [ ] Run `npm run test:safety` to verify the safety test suite passes

---

**Donor repo:** `D:/AI/Seven-weaver`  
**Branch:** `kiwix-donor` (sha `ccfbd5c9d3ce6a215d4b4c11934e30cff92a7b59`)  
**Target repo:** `D:/AI/collapse-protocol-v2-deck`  
**Target board:** `collapse-protocol` (cards N1, N2, N3)  

**Keep the kiwix-donor branch alive on Seven-weaver** in case Collapse Protocol needs to fetch historical changes or compare diffs against future Seven development.
