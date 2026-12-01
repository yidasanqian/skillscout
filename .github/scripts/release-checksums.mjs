import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const artifactsDir = process.argv[2];
const sumsPath = process.argv[3] ?? "SHA256SUMS.txt";
const notesPath = process.argv[4] ?? "release-verification.md";

if (!artifactsDir) {
  throw new Error(
    "Usage: node release-checksums.mjs <artifacts-dir> [sums-path] [notes-path]",
  );
}

const DISTRIBUTABLE = /\.(dmg|exe|msi|deb|rpm|AppImage)$/i;
const UPDATER_PAYLOAD = /\.app\.tar\.gz$/i;

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("error", reject)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")));
  });
}

const candidates = new Map();
for (const file of await collectFiles(artifactsDir)) {
  const name = basename(file);
  if (!DISTRIBUTABLE.test(name) && !UPDATER_PAYLOAD.test(name)) continue;
  if (candidates.has(name)) {
    console.warn(`duplicate artifact ignored: ${name}`);
    continue;
  }
  candidates.set(name, file);
}

const bundles = [...candidates.entries()]
  .map(([name, file]) => ({ name, file }))
  .sort((a, b) => a.name.localeCompare(b.name));

if (bundles.length === 0) {
  throw new Error(`no distributable bundles found under ${artifactsDir}`);
}

for (const bundle of bundles) {
  bundle.sha256 = await sha256(bundle.file);
}

const sums = `${bundles.map((bundle) => `${bundle.sha256}  ${bundle.name}`).join("\n")}\n`;
await writeFile(sumsPath, sums);

const rows = bundles.map(
  (bundle) => `| \`${bundle.name}\` | \`${bundle.sha256}\` |`,
);

const notes = [
  "## Verifying this release",
  "",
  "Every bundle below is built by GitHub Actions from this repository. Compare the SHA256 of the file you downloaded with the table.",
  "",
  "| File | SHA256 |",
  "| --- | --- |",
  ...rows,
  "",
  "Checksums for scripted verification are attached as `SHA256SUMS.txt`.",
  "",
  "```bash",
  "# macOS",
  "shasum -a 256 -c SHA256SUMS.txt",
  "",
  "# Linux",
  "sha256sum -c SHA256SUMS.txt",
  "",
  "# Windows: compare the output with SHA256SUMS.txt",
  "certutil -hashfile <downloaded-file> SHA256",
  "```",
  "",
];
await writeFile(notesPath, notes.join("\n"));

console.log(`wrote ${sumsPath} and ${notesPath} for ${bundles.length} bundles`);