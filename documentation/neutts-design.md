# NeuTTS Hook Design for Seven-weaver

## Overview

Design how to plug whimweaver's NeuTTS (OuteTTS-based local TTS) into `src/engine/tts.ts` in Seven-weaver.

## Current State

### Seven-weaver (tts.ts)
- Existing Piper TTS integration using subprocess (`spawn`)
- API: `piperSpeak(exe, folder, voice, text, rate) => Promise<string>` (base64 WAV)
- Max text: 4000 chars
- Uses local `.onnx` model files

### whimweaver (local_tts.py)
- Uses OuteTTS GGUF model + WavTokenizer GGUF
- Architecture: Text → OuteTTS → Audio tokens → WavTokenizer → Audio waveform
- Token format: `<|audio_{layer}_{code}|>`
- 75 tokens/second, 24kHz sample rate
- Uses `llama-cpp-python` for GGUF inference
- Fallback synthesis when WavTokenizer fails

## Design Constraints

1. **LOCAL ONLY** - No external LLM/API calls
2. Node.js/TypeScript runtime (not Python)
3. Follow Seven conventions: tool grammar (ok/error/blocked/empty)
4. Same subprocess pattern as piper
5. No GPU stack layout changes
6. Never store/log/prompt-embed raw distress text

## Design Approach

### Option A: Python subprocess bridge (RECOMMENDED)

**Rationale:** whimweaver's `local_tts.py` already works and uses `llama-cpp-python`. Since Seven already has a subprocess pattern for Piper, we can call the Python script as a subprocess.

**Implementation:**

```typescript
// src/engine/tts.ts - add NeuTTS functions

export function neuttsSpeak(
  pythonExe: string,
  scriptPath: string,
  modelPath: string,
  tokenizerPath: string,
  text: string,
  rate: number
): Promise<string> {
  if (!fs.existsSync(scriptPath)) {
    return Promise.reject(new Error('NeuTTS script not found'))
  }
  
  const clipped = text.slice(0, MAX_TEXT)
  const out = path.join(os.tmpdir(), `seven-neutts-${process.pid}-${Date.now().toString(36)}.wav`)
  
  return new Promise((resolve, reject) => {
    const child = spawn(pythonExe, [
      scriptPath,
      '--model', modelPath,
      '--tokenizer', tokenizerPath,
      '--output', out,
      '--text', clipped,
      '--rate', String(rate)
    ], { windowsHide: true })
    
    let err = ''
    const timer = setTimeout(() => child.pid && killTree(child.pid), 60_000)
    
    child.stderr.on('data', (c: Buffer) => (err = (err + c.toString('utf8')).slice(-2000)))
    
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(new Error(`Could not start NeuTTS: ${e.message}`))
    })
    
    child.on('close', (code) => {
      clearTimeout(timer)
      try {
        if (code !== 0 || !fs.existsSync(out)) {
          return reject(new Error(`NeuTTS failed${err ? `: ${err.trim().split('\n').pop()}` : ''}`))
        }
        resolve(fs.readFileSync(out).toString('base64'))
      } finally {
        fs.rmSync(out, { force: true })
      }
    })
    
    child.stdin.end()
  })
}
```

**Required Python wrapper script** (`scripts/neutts_runner.py`):

```python
#!/usr/bin/env python3
"""NeuTTS runner for Seven-weaver"""
import argparse
import logging
import sys
from pathlib import Path

# Add app/core to path if running from Seven-weaver context
sys.path.insert(0, str(Path(__file__).parent / 'whimweaver' / 'app' / 'core'))

try:
    from local_tts import LocalTTSService, SAMPLE_RATE
except ImportError:
    # Fallback: inline the service
    import json
    import re
    import struct
    import wave
    import numpy as np
    
    SAMPLE_RATE = 24000
    TOKENS_PER_SECOND = 75
    AUDIO_TOKEN_PATTERN = re.compile(r'<\|audio_(\d+)_(\d+)\|>')
    
    class LocalTTSService:
        # ... (from whimweaver/local_tts.py)
        pass

def main():
    parser = argparse.ArgumentParser(description='NeuTTS runner')
    parser.add_argument('--model', required=True, help='OuteTTS GGUF model path')
    parser.add_argument('--tokenizer', required=True, help='WavTokenizer GGUF model path')
    parser.add_argument('--output', required=True, help='Output WAV file')
    parser.add_argument('--text', required=True, help='Text to synthesize')
    parser.add_argument('--rate', type=float, default=1.0, help='Speed multiplier')
    parser.add_argument('--voice', default='default', help='Voice profile')
    parser.add_argument('--n-gpu-layers', type=int, default=-1, help='GPU layers (-1=all)')
    parser.add_argument('--n-ctx', type=int, default=2048, help='Context size')
    
    args = parser.parse_args()
    
    service = LocalTTSService(
        model_path=Path(args.model),
        tokenizer_path=Path(args.tokenizer),
        n_ctx=args.n_ctx,
        n_gpu_layers=args.n_gpu_layers
    )
    
    if not service.generate_speech(args.text, args.output, voice=args.voice, speed=args.rate):
        print("NeuTTS generation failed", file=sys.stderr)
        sys.exit(1)
    
    print(f"Generated: {args.output}")

if __name__ == '__main__':
    main()
```

### Option B: Native Node.js GGUF runtime

**Status:** Not recommended - no mature Node.js GGUF inference library exists. Would require:
- Writing bindings to llama.cpp C API
- Using a WASM-based GGUF runtime (llama.js) - but this is browser-only

### Option C: Direct llama-cpp-python via Node.js child process

**Status:** Same as Option A but calls Python directly without wrapper script. Less flexible for future expansion.

## Integration Points

### In `src/engine/tts.ts`:

1. Add `registerAttribution` for NeuTTS (similar to Piper)
2. Add `neuttsVoices(folder: string)` - discover available models (`.gguf` files)
3. Add `neuttsSpeak(...)` - subprocess runner (designed above)
4. Export both functions

### Configuration

Add to Seven's voice settings:
- `neuttsEnabled: boolean`
- `neuttsPythonPath: string` (default: `python` or `python3`)
- `neuttsScriptPath: string` (path to `scripts/neutts_runner.py`)
- `neuttsModelPath: string` (path to OuteTTS GGUF)
- `neuttsTokenizerPath: string` (path to WavTokenizer GGUF)

### Character Voice Mapping

Extend `VoiceProfile` in whimweaver to support NeuTTS backend:

```typescript
enum TTSBackend {
    PYTTSX3 = "pyttsx3",
    ELEVENLABS = "elevenlabs",
    KOBOLD = "kobold",
    LOCAL_TTS = "local_tts",  // OuteTTS/NeuTTS
    COQUI = "coqui",
    BARK = "bark"
}
```

## Testing Plan

1. Verify subprocess spawns correctly
2. Test with short text (< 100 chars)
3. Test with long text (MAX_TEXT = 4000)
4. Test error handling (missing model, python not found)
5. Typecheck: `npx tsc --noEmit`

## Files to Create/Modify

| File | Action | Purpose |
|------|--------|---------|
| `src/engine/tts.ts` | Modified | Add `neuttsSpeak`, `neuttsVoices`, attribution |
| `scripts/neutts_runner.py` | Created | Python wrapper for OuteTTS |
| `src/shared/types.ts` | Modified (optional) | Add NeuTTS backend enum |
| `documentation/neutts-design.md` | Created | This doc |

## Acceptance Criteria

- [ ] Design document complete (this file)
- [ ] Typecheck passes with no errors
- [ ] Subprocess pattern matches Piper (same error handling, cleanup)
- [ ] Local-only (no external API calls)
- [ ] No distress text stored/logged
- [ ] Follows Seven tool grammar (ok/error/blocked/empty)
