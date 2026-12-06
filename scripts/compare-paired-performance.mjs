import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { comparePairedLab } from "./performance-evidence.mjs";

const [directory, baseline, candidate] = process.argv.slice(2);
try {
  if (!directory || !baseline || !candidate) throw new Error("usage");
  const read = async name => JSON.parse(await readFile(join(directory, name + ".json"), "utf8"));
  const result = comparePairedLab({
    before1: await read("before-1"), after1: await read("after-1"),
    after2: await read("after-2"), before2: await read("before-2"),
  }, baseline, candidate);
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "WITHIN_BUDGET") process.exitCode = 1;
} catch {
  console.error("Unable to read paired reports. Usage: node scripts/compare-paired-performance.mjs <directory> <baseline-sha> <candidate-sha>");
  process.exitCode = 1;
}
