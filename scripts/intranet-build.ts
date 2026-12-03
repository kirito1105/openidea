import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  bundleDirectory,
  coreVersion,
  isIntranetVersion,
  readIntranetNotes,
  writeIntranetPackage,
} from "./intranet-package.ts";

export function intranetConfig(
  version: string,
  msiVersion: string,
  base: string,
  publicKey: string,
  arch = process.arch,
) {
  if (arch !== "x64" && arch !== "arm64") throw new Error("Expected a Windows x64 or ARM64 build");
  if (!isIntranetVersion(version)) throw new Error("Expected a SemVer app version, e.g. 0.1.57-dev.1");
  if (
    !new RegExp(`^${coreVersion}$`).test(msiVersion) ||
    msiVersion.split(".").some((v, i) => Number(v) > (i === 2 ? 65535 : 255))
  ) {
    throw new Error("MSI version must be three numeric fields within 255.255.65535");
  }
  const url = new URL(base);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || /[?#]/.test(url.href)) {
    throw new Error("Use an HTTP(S) base URL without credentials, query or fragment");
  }
  const key = publicKey.trim();
  const decoded = Buffer.from(key, "base64");
  const record = decoded.toString("utf8").trim().split(/\r?\n/);
  const packet = Buffer.from(record[1] ?? "", "base64");
  if (
    record.length !== 2 ||
    decoded.toString("base64") !== key ||
    packet.toString("base64") !== record[1] ||
    !record[0]?.startsWith("untrusted comment:") ||
    packet.length !== 42 ||
    packet.toString("ascii", 0, 2) !== "Ed"
  ) {
    throw new Error("Expected a Tauri update public key (.pub)");
  }
  const baseUrl = url.href.replace(/\/+$/, "");
  return {
    productName: "OpenIDEA Dev",
    identifier: "ai.l0ng.openidea.intranet",
    version,
    bundle: {
      targets: ["nsis", "msi"],
      createUpdaterArtifacts: false,
      useLocalToolsDir: true,
      // The pinned bundler selects an x86 offline runtime on ARM64. Those machines use a provisioned ARM64 runtime.
      windows: {
        wix: { version: msiVersion },
        webviewInstallMode: { type: arch === "arm64" ? "skip" : "offlineInstaller" },
      },
    },
    plugins: {
      intranetUpdates: { baseUrl },
      updater: {
        endpoints: [baseUrl + "/dev/windows-x86_64/nsis/latest.json"],
        pubkey: key,
        dangerousInsecureTransportProtocol: url.protocol === "http:",
        requireSignedVersion: true,
      },
    },
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      version: { type: "string" },
      "msi-version": { type: "string" },
      "base-url": { type: "string" },
      pubkey: { type: "string" },
      target: { type: "string" },
      notes: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const usage =
    "pnpm build:intranet --version 0.1.57-dev.1 --msi-version 1.0.1 --base-url http://updates.corp:8787 --pubkey C:/release/updates.key.pub [--target x86_64-pc-windows-msvc] [--notes RELEASE_NOTES.md]";
  if (values.help) {
    console.log(usage);
    return;
  }
  if (!values.version || !values["msi-version"] || !values["base-url"] || !values.pubkey) throw new Error(usage);
  if (process.platform !== "win32") throw new Error("Build the Windows installers on Windows");
  const target = values.target ?? (values.notes === undefined ? undefined : process.env.CARGO_BUILD_TARGET);
  if (target && !["x86_64-pc-windows-msvc", "aarch64-pc-windows-msvc"].includes(target)) {
    throw new Error("Expected a Windows x64 or ARM64 MSVC target");
  }
  const notes = values.notes === undefined ? undefined : readIntranetNotes(values.notes);
  const arch = target ? (target.startsWith("aarch64") ? "arm64" : "x64") : process.arch;
  const config = intranetConfig(
    values.version,
    values["msi-version"],
    values["base-url"],
    readFileSync(values.pubkey, "utf8"),
    arch,
  );
  const cli = createRequire(import.meta.url).resolve("@tauri-apps/cli/tauri.js");
  const args = [cli, "build", "--config", JSON.stringify(config)];
  if (target) args.push("--target", target);
  const child = spawnSync(process.execPath, args, {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: "inherit",
  });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
  if (child.status === 0 && notes) {
    // Tauri queries Cargo from src-tauri, which also resolves a relative CARGO_TARGET_DIR.
    const metadata = JSON.parse(
      execFileSync("cargo", ["metadata", "--no-deps", "--format-version", "1"], {
        cwd: fileURLToPath(new URL("../src-tauri/", import.meta.url)),
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      }),
    ) as { target_directory: string };
    console.log(
      writeIntranetPackage(values.version, arch, bundleDirectory(metadata.target_directory, target), notes, "bundle"),
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
