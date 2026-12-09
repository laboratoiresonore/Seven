# Licensing policy (owner decision 2026-12-08: WhimWeaver is commercial)

Seven-weaver ships as closed-source commercial software. Every input must allow that.

## Base code
- Upstream "Seven" (github.com/Grim-/Seven) was MIT until 2026-12-05.
  Commits `eee59ba` (fork) and `5ab8ed1` (upstream) switched it to GPL-3.0.
- We use the MIT version only. Our licence base is `0599a5b`; the MIT notice is kept in `LICENSES/Seven-MIT.txt`.
- **Never merge, cherry-pick or copy anything from upstream/main at or after 5ab8ed1** (code, README text or media).
  The old D2 "rebase onto upstream" plan is cancelled.
- Open item: `eee59ba` is in weaver-care's history but only touched LICENSE, which is now replaced. A legal check should confirm that all Bry code we ship was published under MIT before 2026-12-05.

## Allowed licences for anything we ship (npm prod deps, models, fonts, media)
- Allowed: MIT, ISC, BSD-2/3, Apache-2.0, 0BSD, Unlicense, Zlib, CC0, CC-BY (with credit), MPL-2.0 (file-level copyleft: unmodified files only, publish changes to those files).
- Dual-licensed: pick the permissive option and record it (node-forge BSD-3, jszip MIT, dompurify Apache-2.0).
- Review case by case: EPL-2.0 (elkjs: unmodified use is OK; publish any changes to elkjs itself).
- **Not allowed:** GPL, AGPL, LGPL (unless dynamically linked and replaceable), SSPL, BUSL, any "NC" (non-commercial) licence, and models with research-only or non-commercial licences.

## Audit 2026-12-08 (weaver-care ad6ccb3, 885 prod packages)
757 MIT, 61 ISC, 41 BSD, 12 Apache-2.0, plus Unlicense/0BSD/Zlib/CC0. No GPL-only or NC package.
Flagged and resolved: node-forge (BSD-3 option), jszip (MIT option), dompurify (Apache-2.0 option), elkjs (EPL-2.0, unmodified), khroma (MIT, missing licence field in package-lock only), agent_map_gen (our local package, covered by LICENSE).

## WhimWeaver
- The SillyTavern extension (whimweaver-st) runs inside SillyTavern, which is AGPL-3.0. Code written to SillyTavern's APIs must not be copied into Seven-weaver.
- `src/modules/*` are clean re-implementations; `ww-import` only reads the SillyTavern card **file format** (data, not code), which is fine.
- Rule for workers: port behaviour and design, never paste SillyTavern code or files that import `../../../script.js`, `extensions.js` or `slash-commands`.

## Models
- Local judge and story models must have commercial-use licences (Qwen3: Apache-2.0, OK. Every other model, including Qwen3.5 and fine-tunes such as qwen3.5-9b-theo: check the model card before shipping).
  Check each new model's licence before it is added to a manifest. Llama models fall under the Llama community licence (commercial use OK under 700M MAU, attribution needed).
- llama.cpp / llama-server: MIT.

## Before each release
Run `python scripts/license-audit.py` (to add, card L1) and update THIRD_PARTY_NOTICES.md.
