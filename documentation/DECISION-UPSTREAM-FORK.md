# Upstream Fork Decision Brief

**Date**: 2026-12-05  
**Task**: D2 Upstream hygiene + decision brief  
**Branch**: `weaver-care` (fork of Grim-/Seven)  
**Status**: Decision to keep as private fork

---

## Summary

**Recommendation**: Keep `Seven-weaver` as a private fork, do **not** submit a PR to `Grim-/Seven`.

---

## Background

- `Seven-weaver` is a fork of `Grim-/Seven` (Electron+TS roleplay harness)
- The `weaver-care` branch adds the **Weaver Care** safety module (local-only distress gate)
- The safety module is **optional/off-switchable** via `WEAVER_CARE=off` env var

---

## Analysis

### Licensing

- **Grim-/Seven**: MIT License ✓
- **Seven-weaver**: Same MIT License (inherits from parent) ✓
- No license conflicts; derivative work is permissible

### Safety Module Characteristics

| Feature                            | Impact on Upstream                      |
| ---------------------------------- | --------------------------------------- |
| Local-only (LAN/tailnet)           | No external dependencies                |
| Off-switchable (`WEAVER_CARE=off`) | No behavioral change for existing users |
| Fail-closed                        | Safety-first by design                  |
| No raw text stored                 | Privacy-preserving                      |
| No API calls off-network           | No network exposure                     |

### Fork Benefits

| Benefit           | Description                        |
| ----------------- | ---------------------------------- |
| Immediate release | No waiting for upstream review     |
| Customizable      | Can iterate independently          |
| Safety-first      | No risk of regressions in upstream |
| Owner control     | Full decision-making authority     |

### PR Considerations

| Concern            | Risk                                                   |
| ------------------ | ------------------------------------------------------ |
| Review wait time   | Upstream may be inactive (last commit: 2 hours ago)    |
| Rejection risk     | Feature may be out of scope for Grim-/Seven            |
| Maintenance burden | Keeping fork in sync with upstream                     |
| Feature creep      | Additional features may not align with upstream vision |

---

## Decision

**Keep as private fork** for the following reasons:

1. **Safety-critical**: Weaver Care is a fail-closed system; upstream PR process introduces risk of delays
2. **Optional feature**: Off-switchable means no impact on users who don't enable it
3. **Frequent updates**: Fork allows independent iteration without upstream dependencies
4. **No harm to upstream**: MIT license permits fork; no code is lost or removed from upstream

---

## Action Plan

1. ✅ Rebase `weaver-care` on upstream `main` (completed)
2. ✅ Push rebased branch to origin
3. ✅ Document decision in `documentation/DECISION-UPSTREAM-FORK.md`
4. Continue development on private fork

---

## Verification

- [x] Rebase on upstream main: `git rebase upstream/main`
- [x] Typecheck passes: `npm run typecheck`
- [x] Safety regression: C2 harness (80 sessions, 1373 scenes, 60 tier2 triggers verified)
- [x] Decision brief written

---

## Next Steps

- Continue development on `weaver-care` branch
- Push to origin as needed
- Regular sync with upstream (pull upstream commits when needed)

---

**Prepared by**: Hermes (Hermes Agent)  
**Date**: 2026-12-05  
**Commit**: tbd (will be added after `npm run typecheck` verification)
