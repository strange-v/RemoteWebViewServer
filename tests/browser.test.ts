import { describe, it, expect } from "vitest";
import { buildBrowserArgs } from "../src/browser.js";

const base = {
  debugPort: 9221,
  maxDeviceScaleFactor: 1,
  prefersReducedMotion: false,
  ignoreCertErrors: false,
};

describe("buildBrowserArgs", () => {
  it("produces the default launch args without optional flags", () => {
    expect(buildBrowserArgs(base)).toEqual([
      "--remote-debugging-port=9221",
      "--no-sandbox",
      "--force-device-scale-factor=1",
      "--headless=new",
    ]);
  });

  it("adds --ignore-certificate-errors only when enabled", () => {
    expect(buildBrowserArgs({ ...base, ignoreCertErrors: true })).toContain("--ignore-certificate-errors");
    expect(buildBrowserArgs(base)).not.toContain("--ignore-certificate-errors");
  });

  it("adds --force-prefers-reduced-motion only when enabled", () => {
    expect(buildBrowserArgs({ ...base, prefersReducedMotion: true })).toContain("--force-prefers-reduced-motion");
    expect(buildBrowserArgs(base)).not.toContain("--force-prefers-reduced-motion");
  });

  it("passes through debug port and device scale factor", () => {
    const args = buildBrowserArgs({ ...base, debugPort: 1234, maxDeviceScaleFactor: 2.5 });
    expect(args).toContain("--remote-debugging-port=1234");
    expect(args).toContain("--force-device-scale-factor=2.5");
  });
});