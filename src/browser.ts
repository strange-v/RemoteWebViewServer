import env from "env-var";
import { mkdir } from 'fs/promises';
import { chromium } from 'playwright-core';
import { initCdpRootAsync, waitForCdpReadyAsync } from './cdpRoot.js';

const DEBUG_PORT = +(process.env.DEBUG_PORT || 9221);
const PREFERS_REDUCED_MOTION = /^(1|true|yes|on)$/i.test(process.env.PREFERS_REDUCED_MOTION ?? '');
// Opt-in: lets Chromium load pages with self-signed / untrusted certificates
// (e.g., a Home Assistant instance with a local-CA certificate). Off by default.
const IGNORE_CERT_ERRORS = /^(1|true|yes|on)$/i.test(process.env.IGNORE_CERT_ERRORS ?? '');
const USER_DATA_DIR = process.env.USER_DATA_DIR || (process.platform === 'win32'
  ? 'C:\\Temp\\remotewebview-profile'
  : '/var/tmp/remotewebview-profile');
const BROWSER_LOCALE = env.get("BROWSER_LOCALE").default("en-US").asString();
// Screencast frames are rendered at no more than the browser's own device scale factor, so a
// client with scale s > this value gets frames upscaled on the server (blurry). Clients with a
// lower scale still render at their own scale.
const MAX_DEVICE_SCALE_FACTOR = env.get("MAX_DEVICE_SCALE_FACTOR").default("1").asFloatPositive();

export type BrowserLaunchOptions = {
  debugPort: number;
  maxDeviceScaleFactor: number;
  prefersReducedMotion: boolean;
  ignoreCertErrors: boolean;
};

export function buildBrowserArgs(opts: BrowserLaunchOptions): string[] {
  return [
    `--remote-debugging-port=${opts.debugPort}`,
    '--no-sandbox',
    `--force-device-scale-factor=${opts.maxDeviceScaleFactor}`,
    '--headless=new',
    ...(opts.prefersReducedMotion ? ['--force-prefers-reduced-motion'] : []),
    ...(opts.ignoreCertErrors ? ['--ignore-certificate-errors'] : []),
  ];
}

async function fetchJsonVersionAsync(): Promise<{ webSocketDebuggerUrl: string } | null> {
  try {
    const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function startHeadlessIfNeededAsync(): Promise<void> {
  const info = await fetchJsonVersionAsync();
  if (info?.webSocketDebuggerUrl) return;

  await mkdir(USER_DATA_DIR, { recursive: true });
  const args = buildBrowserArgs({
    debugPort: DEBUG_PORT,
    maxDeviceScaleFactor: MAX_DEVICE_SCALE_FACTOR,
    prefersReducedMotion: PREFERS_REDUCED_MOTION,
    ignoreCertErrors: IGNORE_CERT_ERRORS,
  });

  if (PREFERS_REDUCED_MOTION)
    console.log('[browser] Launching with prefers-reduced-motion');
  if (IGNORE_CERT_ERRORS)
    console.warn('[browser] Launching with --ignore-certificate-errors: TLS certificate errors are IGNORED for all pages');

  await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: true,
    locale: BROWSER_LOCALE,
    args,
  });

  const t0 = Date.now();
  for (;;) {
    const j = await fetchJsonVersionAsync();
    if (j?.webSocketDebuggerUrl) return;
    if (Date.now() - t0 > 10000) throw new Error('Timed out waiting for CDP /json/version');
    await new Promise(r => setTimeout(r, 200));
  }
}

export async function bootstrapAsync(): Promise<void> {
  await startHeadlessIfNeededAsync();

  const info = await fetchJsonVersionAsync();
  if (!info?.webSocketDebuggerUrl) throw new Error('CDP not available');

  await initCdpRootAsync(info.webSocketDebuggerUrl);
  await waitForCdpReadyAsync();
  console.log('[cdp] ready:', info.webSocketDebuggerUrl);
}
