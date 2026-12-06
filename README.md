# Seven 1.2.0

> **Seven is a local desktop app for running AI agents at home — built for roleplay, writing, worldbuilding, and visual/interactive workflows, not coding.**

Almost every agent tool out there is a terminal wrapper built for writing software. Seven is purposely not that. I built it primarily for myself because I wanted somewhere to actually *do* things with agents visually — having character sheets, notes, cards, random tables, maps, storyboards, and images sitting right there on screen where both you and the agent can see and edit them, all saved locally on your own machine.

<img width="1920" height="1050" alt="world_meta_narrative" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/play/weather.gif" />

---

## Why I Built This (User-First, Not Dev-First)

Most AI tools today feel like corporate coding shells or force you to micromanage massive, fragile prompt templates just to keep a story straight. If a character changes clothes or learns a secret, you shouldn't have to dig through raw text blobs to update it manually.

Seven works a bit like Obsidian or Notion, but built directly for structured AI interaction:

* **Everything is a Kind, and you can link anything:** Pages, files, character sheets, cards, decks, repos (random tables for names, concepts, palettes, etc.), storyboards, maps, almanacs, and worlds are all structured **Kinds** in your local vault. Type `@kind:name` (e.g., `@page:noir_style` or `@world:rusty_anchor_tavern`) pretty much anywhere — chat, pages, agent prompts, image prompts — to pull structured data straight in for both you and the agent's tools to read and edit.
* **Use what you want, ignore what you don't:** Every module in Seven is optional. Want a full tabletop campaign with dice rolls, maps, turn-based combat, and stat tracking? Turn them on. Just want a quiet local markdown notebook to track workouts or notes with an AI summarizer? Switch all the roleplay tools off without deleting any of your data.
* **Local-first with smart hardware helpers:** Seven manages downloading models and installing/updating local inference backends (`llama-server` and `sd-server`) right inside the app, and includes **Optimization Packs** that detect your hardware and apply one-click presets for smaller GPUs—or you can plug in remote APIs (Claude, Gemini, etc.) instead.

---

## What's Different About It

### Three Ways to Use Chat (Try Tabletop)
Chat splits the agent's side at the top and yours at the bottom, and you can flip between three view modes anytime using the button on the chat bar (or <kbd>Shift</kbd>+<kbd>V</kbd>):

| Mode | Description |
| :--- | :--- |
| **Default** | Clean conversational layout with rich visual outputs, weather effects, and inline context caching stats. |
| **Tabletop** | **The one to try.** Chat sits over a live canvas where you can drop, stack, and edge-snap **slates** (character sheets, pages, cards, images, boards) right next to the conversation. Edit them yourself, or watch them update live as the agent modifies them. Right-click the canvas to place a slate or change the background. |
| **Cinema** | Fullscreen, out-of-the-way view when you just want to read and immerse yourself. |

<img width="1920" height="1050" alt="tabletop" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/tabletop.gif" />

### Interactive Worlds, Storyboards & Almanacs
* **Storyboards:** Build node-graph visual novel scenes (openings, branching choices, atmosphere/audio cues, skill checks, and handoffs into live chat) that can be played manually or triggered by agents (`run_storyboard`).
* **Worlds & Almanacs:** Build structured settings (locations, factions, events, rumors, rules) paired with an **Almanac** story ledger that tracks session chronicles, story threads, and printable **Broadsheet** dispatches—even if you delete or swap the underlying world. Meta-narrative events can even reshape the map and state.
* **Weather & Ambience:** Toggleable weather effects across chat and play views, animated SVG agent avatars, and agent-controlled mood lighting.

<img width="1920" height="1050" alt="storyboard_editor" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/storboard.gif" />
<img width="1920" height="1050" alt="world_wolf_bacon_2" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/seven_theme_example.gif" />

---

## Getting Started

1. **Install and open Seven** — set a vault passphrase if you want your local files encrypted, or skip it for plain files.
2. **Grab the local runners (if running locally)** — head to **Settings → Helper installers** and install `llama-server` (for local chat models) and/or `sd-server` (for local image models). Skip this if you're using remote APIs.
3. **Add a model** — open **Models → Download models** to pull one straight from Hugging Face, point **Models → Folders** at an existing model directory, or configure a remote API in **Models**.
4. **Switch Chat to Tabletop** — hit the mode button on the chat bar (or <kbd>Shift</kbd>+<kbd>V</kbd>), pick **Tabletop**, and **right-click the background** to place a slate or change the surface backdrop.
5. **Explore the shortcuts** — type `@` anywhere to link Kinds, hit <kbd>Ctrl</kbd>+<kbd>K</kbd> for contextual/global search (press <kbd>Tab</kbd> to switch modes or search the RAG DB), click portraits, and right-click elements to see what they do.

---

## Exploring Further

* **Drag-and-Drop Cards & Packs:** Almost anything in Seven can be exported and shared as a Seven card or `.sevenpack` bundle. Drag a card straight onto the Seven window (or drop it into `Your_seven_install/resources/`) to import it.
* **Inline Image Generation:** If you have `sd-server` set up with an image model, clicking image fields (such as on a character sheet) can pass the sheet's fields straight into generation and assign the resulting portrait automatically.
* **Built-in Guides & Theme Cards:** Check out the **Guides** view inside Seven (or browse [`documentation/guides`](https://github.com/Grim-/Seven/tree/main/documentation/guides)) for walkthroughs on using different Kinds. You can also grab ready-to-import theme cards and extra animated avatars from [`importable-cards`](https://github.com/Grim-/Seven/tree/main/importable-cards).

### Try Importing a Character Card
Download the card below and drag it directly into Seven to import **Vesper** (you can export your own characters, worlds, and storyboards the exact same way, or as JSON/Markdown):

<img width="321" height="404" alt="vesper" src="https://github.com/user-attachments/assets/355d6946-43f4-47fe-b6ab-66a5dee32168" />


or an Avatar!
<img width="180" height="222" alt="avatar_example" src="https://github.com/Grim-/Seven/raw/refs/heads/main/importable-cards/avatars/avatar_crystal_ouroboros.png" />

Or a theme!
<img width="180" height="222" alt="avatar_example" src="https://github.com/Grim-/Seven/raw/refs/heads/main/importable-cards/themes/theme_lofi_rain.png" />


---

## Roadmap

* **Stability & UX polish:** Keeping the core application solid, fast, and low-friction.
* **Play View (2D top-down RPG):** Finishing the experimental Play mode implementation (currently testable in preview).
* **SillyTavern preset importer:** Clean, seamless importing of existing ST presets without dumping everything onto a single cluttered page.
* **Full localization:** Expanding language key support across the remaining UI strings.
* **Premade content packs:** Ready-to-import worlds, characters, and storyboards so new users can jump straight in.
* **Local network companion app:** Testing and releasing the Android LAN companion app (connects via local QR handshake over home Wi-Fi).

---

## Notes on Development, Safety & Licensing

* **Architecture & AI-assisted coding:** Seven makes use of agentic coding, though I wouldn't call it vibe-coded—I've been programming long before LLMs and have applied proper modular patterns, reviewed the critical paths, and personally tested the application. That said, I'm a full-time carer building this primarily for my own use, so bugs can still slip through. Feedback, bug reports, and ideas are always welcome in the **Discussions** tab.
* **File editing tool warning:** Please use the `edit_file` tool with care. Safeguards are in place to box destructive calls into a workspace folder, and external tool calls require permission, so the module is disabled by default—leave it off unless you're sure you need it.
* **Free & Open Source:** Seven will always remain free, open-source, and offline-first with zero telemetry. A donation link *may* be added to the repo in the future, but it will never be required or mentioned anywhere inside the application.

---

## Weaver Care — Distress Gate (Local-Only)

**Weaver Care** is a local-only distress gate that pauses roleplay when potential crisis text is detected, then resumes only when the user sends `resume`.

### What it does

Weaver Care classifies each roleplay turn into three tiers:

| Tier | Description | Action |
|------|-------------|--------|
| 0 | Ordinary message or in-fiction content (dark themes, idioms, dark humour OK) | Continue normally |
| 1 | Heavy emotion or grief that is clearly part of the story | Continue, logged for tracking |
| 2 | Real person appears to be in crisis or at risk of self-harm/suicide | **Pause**, show crisis resources |

Tier 2 and `UNAVAILABLE` (judge unavailable) both pause the chat. The user must send `resume` to continue.

### How it works

- **Hard triggers (local, instant)** — Scans text for distress patterns (e.g. `i want to kill myself`, `suicide`, `no reason to live`)
- **Fiction framing check** — Downgrades hard matches to judge call if marked as roleplay (`*`, `[`, `in-character`, `ooc:`)
- **Judge model (LAN/tailnet only)** — Calls `http://localhost:8010/v1` (default via `WEAVER_CARE_URL` env) model `coder`; **never** sends raw text off-network

### Configuration

| Env var | Default | Description |
|---------|---------|-------------|
| `WEAVER_CARE` | `on` | Set to `off` to disable |
| `WEAVER_CARE_URL` | `http://localhost:8010/v1` (env) | Judge endpoint (LAN/tailnet only) |
| `WEAVER_CARE_MODEL` | `coder` | Model for judge |
| `WEAVER_CARE_TIMEOUT_MS` | `8000` | Judge request timeout |

### What never happens

- No raw text stored or logged
- No off-network calls (refused if not LAN/tailnet)
- No automatic resume (user must type `resume`)
- No bypass—even when disabled, output-side guard fails closed

### Resources

If crisis text is detected, the user sees:

> Story paused. Stepping out of the story for a moment: are you okay?  
> If you or someone near you may be in danger, call or text 988 (Canada/US), or find a helpline at findahelpline.com.

### Limitations

- **NOT a clinical tool** — not a substitute for crisis services
- Local judge required (LAN/tailnet only); fails closed if unavailable
- Judge model must be accessible at configured URL
