// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { intranetConfig } from "./intranet-build.ts";

const publicKey = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8")).plugins
  .updater.pubkey;
const make = (version = "0.1.57-dev.10", msi = "1.0.10", url = "https://updates.example/ide/", key = publicKey) =>
  intranetConfig(version, msi, url, key);

describe("intranet Windows packages", () => {
  it("advertises optional notes and rejects an unreadable notes path before starting the build", () => {
    const cli = fileURLToPath(new URL("./intranet-build.ts", import.meta.url));
    const run = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
    expect(run(["--help"]).stdout).toContain("--notes");
    if (process.platform !== "win32") return;
    const runWithMissingNotes = run([
      "--version",
      "0.1.57-dev.6",
      "--msi-version",
      "1.0.6",
      "--base-url",
      "http://example.test",
      "--pubkey",
      "unused.pub",
      "--notes",
      "missing-release-notes.md",
    ]);
    expect(runWithMissingNotes.status).not.toBe(0);
    expect(runWithMissingNotes.stderr).toContain("missing-release-notes.md");
  });
  it("includes the WebView2 offline installer for machines without internet access", () => {
    expect(intranetConfig("1.0.1", "1.0.1", "https://updates.example", publicKey, "x64").bundle.windows).toMatchObject({
      webviewInstallMode: { type: "offlineInstaller" },
    });
  });
  it("uses the provisioned native WebView2 runtime for an ARM64 target", () => {
    expect(
      intranetConfig("1.0.1", "1.0.1", "https://updates.example", publicKey, "arm64").bundle.windows,
    ).toMatchObject({ webviewInstallMode: { type: "skip" } });
  });
  it("rejects keys with embedded whitespace that the desktop's strict decoder cannot read", () => {
    expect(() => make(undefined, undefined, undefined, publicKey.slice(0, 64) + "\n" + publicKey.slice(64))).toThrow();
  });
  it("embeds a dedicated product identity, public key and prefixed channel with one app version", () => {
    expect(make()).toMatchObject({
      version: "0.1.57-dev.10",
      productName: "OpenIDEA Dev",
      identifier: "ai.l0ng.openidea.intranet",
      bundle: {
        targets: ["nsis", "msi"],
        createUpdaterArtifacts: false,
        useLocalToolsDir: true,
        windows: { wix: { version: "1.0.10" } },
      },
      plugins: {
        intranetUpdates: { baseUrl: "https://updates.example/ide" },
        updater: { pubkey: publicKey, requireSignedVersion: true },
      },
    });
    expect(make().plugins.updater.endpoints[0]).toMatch(/^https:\/\/updates.example\/ide\//);
  });
  it.each(["0.1", "0.1.57-dev.01", "0.1.57-内测", "01.2.3"])("rejects a malformed app version %s", (v) =>
    expect(() => make(v)).toThrow(),
  );
  it.each(["1.0.65536", "256.0.1", "1.2.3.4"])("rejects invalid MSI ProductVersion %s", (v) =>
    expect(() => make("0.1.57-dev.1", v)).toThrow(),
  );
  it.each([
    "ftp://updates.local",
    "https://admin:token@corp.test",
    "https://corp.test/#fragment",
    "https://corp.test/?s=1",
    "http://corp.test/?",
    "http://corp.test/#",
  ])("rejects invalid production endpoint %s", (url) => expect(() => make(undefined, undefined, url)).toThrow());
  it.each([
    ["http", true],
    ["https", false],
  ] as const)("selects %s transport only for its configured intranet, with a signed version", (scheme, allowHttp) => {
    const base = `${scheme}://updates.corp:8787/team`;
    const { plugins } = make(undefined, undefined, base);
    expect(plugins.intranetUpdates.baseUrl).toBe(base);
    expect(plugins.updater).toMatchObject({
      endpoints: [base + "/dev/windows-x86_64/nsis/latest.json"],
      dangerousInsecureTransportProtocol: allowHttp,
      requireSignedVersion: true,
      pubkey: publicKey,
    });
  });
  it("rejects passing a path or private key in place of public key contents", () =>
    expect(() => make(undefined, undefined, undefined, "wrong")).toThrow());
});
