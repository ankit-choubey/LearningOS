import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
const root = process.cwd();
const patterns = [
  /sb_secret_[A-Za-z0-9_-]{20,}/,
  /gh[pousr]_[A-Za-z0-9]{30,}/,
  /github_pat_[A-Za-z0-9_]{30,}/,
  /AIza[A-Za-z0-9_-]{30,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];
const failures = [];
async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (
      [
        "node_modules",
        ".git",
        ".playwright-cli",
        "test-results",
        "playwright-report",
        "output",
      ].includes(entry.name) ||
      entry.name.startsWith(".env")
    )
      continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await scan(file);
      continue;
    }
    if (!/\.(?:[cm]?js|tsx?|json|html|md|sql|ya?ml)$/.test(file)) continue;
    const data = await readFile(file, "utf8");
    if (patterns.some((p) => p.test(data)))
      failures.push(path.relative(root, file));
    for (const match of data.matchAll(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
    )) {
      try {
        if (
          JSON.parse(
            Buffer.from(match[0].split(".")[1], "base64url").toString(),
          ).role === "service_role"
        )
          failures.push(path.relative(root, file));
      } catch {}
    }
  }
}
await scan(root);
if (failures.length) {
  console.error(
    "Possible privileged credential found in:",
    [...new Set(failures)].join(", "),
  );
  process.exit(1);
}
console.log("Source and build credential scan passed.");
