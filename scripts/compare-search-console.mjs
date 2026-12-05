import { readFile } from "node:fs/promises";
import { compareSearchConsole } from "./search-console-evidence.mjs";

try {
  const [before, after, releaseDate, ...extra] = process.argv.slice(2);
  if (!before || !after || !releaseDate || extra.length) throw new Error("Expected two evidence files and release date.");
  const read = async path => {
    const bytes = await readFile(path);
    if (bytes.length > 64 * 1024) throw new Error("Evidence file too large.");
    return JSON.parse(bytes.toString("utf8"));
  };
  const report = compareSearchConsole(await read(before), await read(after), releaseDate);
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "OBSERVED") process.exitCode = 1;
} catch {
  console.error("Search Console comparison refused: provide valid local evidence JSON files and YYYY-MM-DD release date.");
  process.exitCode = 1;
}
