import { readFile } from "node:fs/promises";
import { compareLab } from "./performance-evidence.mjs";

try {
  const [before, after, ...extra] = process.argv.slice(2);
  if (!before || !after || extra.length) throw new Error("Two local performance-report.json paths required.");
  const read = async path => {
    const bytes = await readFile(path);
    if (bytes.length > 2 * 1024 * 1024) throw new Error("Report too large.");
    return JSON.parse(bytes.toString("utf8"));
  };
  const result = compareLab(await read(before), await read(after));
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "WITHIN_BUDGET") process.exitCode = 1;
} catch {
  console.error("Performance comparison refused: provide two valid local reports.");
  process.exitCode = 1;
}
