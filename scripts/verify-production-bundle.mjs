import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const bundle = join(process.cwd(), ".next", "standalone");
const files = await readdir(bundle, { recursive: true });
const leaked = files.filter((file) => {
  const parts = file.split(sep);
  return parts.includes("tests") || parts.includes("e2e") || /\.(?:test|spec|e2e)\.[cm]?[jt]sx?$/.test(file);
});

if (leaked.length) {
  throw new Error(`Test files entered the production bundle:\n${leaked.join("\n")}`);
}

console.log(`Verified ${relative(process.cwd(), bundle)} contains no test files.`);
