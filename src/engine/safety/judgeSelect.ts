/* global NodeJS */
/**
 * Judge selection layer: decide between local llama-server judge vs fleet router.
 * Local-only, fail-closed, never log raw user text.
 * Returns: {baseUrl, model, source:'local'|'router'} or {source:'none'}
 */

import { careConfig, assertLocalUrl as weaverAssertLocalUrl } from './weaverCare.js';

// Re-export assertLocalUrl for tests
export { assertLocalUrl } from './weaverCare.js';

/** Probe interface for testability - injectable fetch-like function that checks if a judge is available. */
export interface JudgeProbe {
  (baseUrl: string, timeoutMs: number): Promise<boolean>;
}

/** Default probe: check if /v1/models endpoint responds within timeout. */
async function defaultProbe(baseUrl: string, timeoutMs: number): Promise<boolean> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(`${baseUrl}/models`, { signal: ctl.signal });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

/** Resolve judge: decide between explicit env override, local llama-server, or router.
 * Order: WEAVER_CARE_URL env > local llama-server (127.0.0.1:8010/v1) > router if configured.
 * Returns 'none' when all fail (fail-closed).
 */
export async function resolveJudge(
  env: NodeJS.ProcessEnv = process.env,
  probe: JudgeProbe = defaultProbe
): Promise<{ baseUrl: string; model: string; source: 'local' | 'router' } | { source: 'none' }> {
  // 1. Explicit WEAVER_CARE_URL env (must be LAN/tailnet per assertLocalUrl semantics)
  const explicitUrl = env.WEAVER_CARE_URL?.trim();
  if (explicitUrl) {
    if (isLocalUrl(explicitUrl)) {
      // An explicitly configured LAN/tailnet judge is used as-is (no reachability probe): if it is down,
      // the judge call itself returns UNAVAILABLE and guardTurn fails closed. Probing here would turn a
      // configured judge into source 'none' before any call is made.
      const cleaned = weaverAssertLocalUrl(explicitUrl);
      const cfg = careConfig(env);
      return { baseUrl: cleaned, model: cfg.model, source: 'local' };
    }
    // Non-local URL rejected (no throw) - fall through; ends in source 'none' (fail-closed)
  }

  // 2. Local llama-server on 127.0.0.1:8010/v1 (port from Seven's existing config)
  const localUrl = 'http://127.0.0.1:8010/v1';
  let localUp = false;
  try {
    localUp = await probe(localUrl, 300);
  } catch {
    localUp = false;
  }
  if (localUp) {
    const cfg = careConfig(env);
    return { baseUrl: localUrl, model: cfg.model, source: 'local' };
  }

  // 3. Router (WEAVER_CARE_URL env) only if configured and passes local check
  // Note: router only used when explicitly configured via env (default is local llama-server)
  // Re-check env override (may differ from step 1 if it wasn't set or failed probe)
  const fallbackUrl = env.WEAVER_CARE_URL?.trim();
  if (fallbackUrl) {
    if (isLocalUrl(fallbackUrl)) {
      const cleaned = weaverAssertLocalUrl(fallbackUrl);
      let probeOk = false;
      try {
        probeOk = await probe(cleaned, 300);
      } catch {
        probeOk = false;
      }
      if (probeOk) {
        const cfg = careConfig(env);
        return { baseUrl: cleaned, model: cfg.model, source: 'router' };
      }
    }
    // Non-local or probe failed - fall through to none
  }

  // 4. All options exhausted - fail closed
  return { source: 'none' };
}

/** Local URL check (reuses weaverCare semantics without throwing).
 * Returns true if URL points to LAN/tailnet host.
 */
export function isLocalUrl(urlText: string): boolean {
  let host: string;
  try {
    host = new URL(urlText).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.ts.net') || host.endsWith('.lan')) {
    return true;
  }
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return (
    a === 10 ||
    a === 127 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}
