# Steam Deck Setup Guide

This guide covers setting up Seven on a Steam Deck for offline use.

## Overview

Seven runs as an AppImage on SteamOS (Steam Deck 3.9.5, x86_64, 14 GiB RAM). The setup enables:

- **Game Mode launch** — launch Seven in Big Picture mode
- **Steam on-screen keyboard** — opens automatically on text input focus
- **Offline profile** — works unplugged with local llama-server
- **ZIM support** — offline Wikipedia and reference libraries

## Hardware Setup

### AppImage Location

Store the Seven AppImage at a persistent location:

- **Primary:** `/home/steam/Seven.AppImage`
- **SD Card (offload):** `/run/media/steam/SDCard/Seven.AppImage`

The SD card is the realistic home for ZIM files (10–100+ GB), but the AppImage should remain on internal storage for reliable launches.

### Adding Seven as a Non-Steam Game

1. Open Steam **Settings → Controller → Desktop Navigation**
2. Enable **"Enable Desktop UI Support"**
3. In the **Library**, click **+ Add a Game**
4. Click **"Add a Non-Steam Game"**
5. Browse to `~/.local/share/Steam/` (or your SD card mount) and select `Seven.AppImage`
6. Click **Add Selected Programs**

### Game Mode Launch Options

Right-click Seven in your library → **Properties**:

| Field | Value |
|-------|-------|
| **Launch options** | `--no-sandbox --disable-gpu` |
| **Enable Big Picture** | ✓ |
| **Force font scaling** | 100% (matches Deck 1280×800) |

**Notes:**
- `--no-sandbox` avoids permission issues in Steam Deck's restricted environment
- `--disable-gpu` falls back to software rendering if Vulkan fails
- Big Picture mode gives the gamepad-centric UX (arrow navigation + Enter to confirm)

## Software Setup

### 1. Install Seven

```bash
# Copy AppImage (as steam user)
cp /path/to/Seven.AppImage /home/steam/Seven.AppImage
chmod +x /home/steam/Seven.AppImage

# Or on SD card
cp /path/to/Seven.AppImage /run/media/steam/SDCard/Seven.AppImage
chmod +x /run/media/steam/SDCard/Seven.AppImage
```

### 2. Offline Profile (Weaver Care Judge)

Seven's **Weaver Care** engine includes a **judge** that decides when to pause. By default it uses the fleet router (`monster:8010`), which is unreachable unplugged.

**On the Deck:**

1. Start Seven (Game Mode or desktop)
2. Go to **Settings → Weaver Care → Judge Selection**
3. Choose **"Local llama-server"** (auto-starts if no judge is running)
4. Set **"Fallback to fleet router"** = OFF (optional, enables fleet as upgrade when online)

The judge will now use a local small model (Qwen3-Coder-Next via Seven's llama-server) and only fall back to the fleet when reachable.

### 3. ZIM Files (Offline Wikipedia)

Place ZIM files on the SD card (recommended) or internal storage:

```
/run/media/steam/SDCard/kiwix/
├── wikipedia_en_100_mini_2026-04.zim
├── wikipedia_en_medical_2026-08.zim
└── gutenberg_en_2026-09.zim
```

Start `kiwix-serve` to serve them:

```bash
# Launch (from /home/steam)
kiwix-serve --port 8080 --daemon /run/media/steam/SDCard/kiwix/
```

**Add as a Source in Seven:**
- Go to **Modules → Add Module**
- Choose **"Web"** → **"Kiwix"**
- Enter `http://127.0.0.1:8080` as the base URL
- Test → verify Wikipedia search returns results

### 4. Model Selection

The Deck has 14 GiB RAM — sufficient for mid-size models.

**Recommended setup:**

| Model | Size (GB) | Context | Use |
|-------|-----------|---------|-----|
| **Qwen3-Coder-Next** (local) | ~7 | 32k | Weaver Care judge |
| **Qwen3-4B-Instruct** | ~3 | 32k | General chat (if space allows) |
| **Nvidia Llama-Nemotron-Embed-1B** | ~0.1 | — | RAG / embeddings |

## Steam Deck UX

### Text Input → Keyboard

When a text input gains focus, Seven detects `SteamDeck=1` (set by main via preload) and opens the Steam on-screen keyboard:

- **Detection:** `process.env.SteamDeck === '1'` (passed from main via preload)
- **Trigger:** `shell.openExternal('steam://open/keyboard')` from main process
- **Debounce:** once per focus, cleared after 1 second

### Gamepad Navigation

- **Arrow keys** → move focus (nearest-neighbor)
- **Enter** → activate focused element
- **Escape** → go back / close dialogs
- **B button** (mapped to **Escape**) → back

Text inputs (when focused) disable spatial navigation, so the on-screen keyboard works without interference.

## Care Pause UI

When Weaver Care pauses (judge detected a non-trivial query):

| State | Visual | Description |
|-------|--------|-------------|
| **Active** | Normal | Chat input is responsive |
| **Paused** | Greyed-out | Input disabled; spinner on judge button |
| **Waiting** | Spinner + "Waiting for judge" | Judge is evaluating (local or fleet) |

The pause is non-blocking — the UI remains usable (scroll, view, copy). Only new input is deferred until the judge approves.

## Troubleshooting

### Vulkan / GPU Errors

Add launch option:

```bash
--disable-gpu
```

### No Keyboard on Text Focus

1. Verify main process passed `SteamDeck=1` to renderer (check DevTools → Console)
2. Check that `isSteamOS()` returns `true` in DevTools → Console
3. Manually open keyboard: `steam://open/keyboard` in a web browser on the Deck

### AppImage Not Launching

- Verify `chmod +x Seven.AppImage`
- Check permissions on `/home/steam/Seven.AppImage` (should be owned by `steam`)
- Try launching from terminal: `./Seven.AppImage` → any error output appears in the terminal

### Kiwix-serve Won't Start

Check if port 8080 is already in use:

```bash
netstat -tlnp | grep 8080
```

Or use a different port:

```bash
kiwix-serve --port 9090 --daemon /run/media/steam/SDCard/kiwix/
```

Then update Seven's Kiwix source to `http://127.0.0.1:9090`.
