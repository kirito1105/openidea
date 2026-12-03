import { execFileSync } from "node:child_process";
import {
  closeSync,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const number = "(?:0|[1-9][0-9]*)";
export const coreVersion = [number, number, number].join("\\.");
const identifier = "(?:[0-9]*[A-Za-z-][0-9A-Za-z-]*|" + number + ")";
const versionPattern = new RegExp(
  "^" + coreVersion + "(?:-" + identifier + "(?:\\." + identifier + ")*)?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$",
);

export function isIntranetVersion(version: string) {
  return versionPattern.test(version);
}

export function intranetArtifactNames(version: string, arch: string) {
  if (!isIntranetVersion(version)) throw new Error("Expected a SemVer app version, e.g. 0.1.57-dev.1");
  if (arch !== "x64" && arch !== "arm64") throw new Error("Expected a Windows x64 or arm64 installer");
  const prefix = "OpenIDEA Dev_" + version + "_" + arch;
  return {
    exe: prefix + "-setup.exe",
    msi: prefix + "_en-US.msi",
    zip: "OpenIDEA-Dev_" + version + "_windows-" + arch + ".zip",
  };
}

export function bundleDirectory(targetDirectory: string, target?: string) {
  return join(targetDirectory, target ?? "", "release", "bundle");
}

export function readIntranetNotes(path: string): Buffer {
  const maxChars = 16_000;
  const limit = 4 * maxChars + 3; // A UTF-8 BOM is allowed.
  const file = openSync(path, "r");
  try {
    const stat = fstatSync(file);
    if (!stat.isFile() || stat.size > limit) throw new Error("Expected a UTF-8 Markdown file with 1–16000 characters");
    const data = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < data.length) {
      const count = readSync(file, data, size, data.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size !== stat.size) throw new Error("The release notes changed while being read");
    const bytes = data.subarray(0, size);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.trim() || text.length > maxChars || text.includes("\0"))
      throw new Error("Expected nonempty UTF-8 Markdown with up to 16000 characters");
    return bytes;
  } finally {
    closeSync(file);
  }
}

export function writeIntranetPackage(
  version: string,
  arch: string,
  directory: string,
  notes: Buffer,
  layout: "flat" | "bundle",
) {
  const names = intranetArtifactNames(version, arch);
  const output = resolve(directory);
  const entries = [
    { dir: layout === "bundle" ? join(output, "nsis") : output, name: names.exe, magic: Buffer.from("MZ") },
    {
      dir: layout === "bundle" ? join(output, "msi") : output,
      name: names.msi,
      magic: Buffer.from("d0cf11e0a1b11ae1", "hex"),
    },
  ];
  const snapshot = entries.map(({ dir, name, magic }) => {
    const path = join(dir, name);
    const stat = lstatSync(path, { bigint: true });
    if (!stat.isFile() || stat.size === 0n) throw new Error("Expected a nonempty installer: " + path);
    const file = openSync(path, "r");
    try {
      const header = Buffer.alloc(magic.length);
      if (readSync(file, header, 0, header.length, 0) !== header.length || !header.equals(magic))
        throw new Error("Unexpected installer format: " + path);
    } finally {
      closeSync(file);
    }
    return stat;
  });
  if (process.platform !== "win32") throw new Error("Package the Windows installers on Windows");
  const tar = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  const temporary = mkdtempSync(join(output, ".openidea-package-"));
  const archive = join(temporary, "delivery.zip");
  const result = join(output, names.zip);
  try {
    writeFileSync(join(temporary, "RELEASE_NOTES.md"), notes, { flag: "wx" });
    // Windows ships bsdtar. Only the notes are staged so the installers can be streamed from their original locations.
    const input = [...entries, { dir: temporary, name: "RELEASE_NOTES.md" }].flatMap(({ dir, name }) => [
      "-C",
      dir,
      name,
    ]);
    execFileSync(tar, ["-cf", archive, "--format=zip", "--options", "zip:compression=store", ...input], {
      windowsHide: true,
    });
    for (const [i, entry] of entries.entries()) {
      const after = lstatSync(join(entry.dir, entry.name), { bigint: true });
      const before = snapshot[i]!;
      if (after.ino !== before.ino || after.size !== before.size || after.mtimeNs !== before.mtimeNs) {
        throw new Error("Installer changed during packaging: " + entry.name);
      }
    }
    renameSync(archive, result);
    return result;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      version: { type: "string" },
      arch: { type: "string" },
      from: { type: "string" },
      notes: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const usage =
    "pnpm package:intranet --version <SemVer> --arch <x64|arm64> --from <installer-directory> --notes <markdown-file>";
  if (values.help) {
    console.log(usage);
    return;
  }
  if (!values.version || !values.arch || !values.from || !values.notes) throw new Error(usage);
  console.log(writeIntranetPackage(values.version, values.arch, values.from, readIntranetNotes(values.notes), "flat"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
