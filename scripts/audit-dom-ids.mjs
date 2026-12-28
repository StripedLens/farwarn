import fs from "node:fs";
import path from "node:path";
import { listFiles } from "./audit-utils.mjs";

const html = fs.readFileSync("web/index.html", "utf8");
const htmlIds = new Set();
for (const match of html.matchAll(/id=["']([^"']+)["']/g)) {
  htmlIds.add(match[1]);
}

const jsFiles = listFiles("web/src", [".js"]);

const dynamicIds = new Set();
for (const file of jsFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const match of content.matchAll(/id=["']([^"'${}]+)["']/g)) {
    dynamicIds.add(match[1]);
  }
  for (const match of content.matchAll(/\.id\s*=(?!=)\s*["']([^"'${}]+)["']/g)) {
    dynamicIds.add(match[1]);
  }
  for (const match of content.matchAll(/\bid\s*:\s*["']([^"'${}]+)["']/g)) {
    dynamicIds.add(match[1]);
  }
}

const allKnownIds = new Set([...htmlIds, ...dynamicIds]);

const missing = [];
for (const file of jsFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const match of content.matchAll(/getElementById\(["']([^"']+)["']\)/g)) {
    const id = match[1];
    if (!allKnownIds.has(id)) {
      missing.push({ file: path.relative(".", file), id });
    }
  }
}

console.log(`Total HTML IDs: ${htmlIds.size}`);
console.log(`Total Dynamic IDs in JS templates: ${dynamicIds.size}`);
console.log(`Missing getElementById targets: ${missing.length}`);
if (missing.length > 0) {
  for (const item of missing) {
    console.log(`  - ${item.id} in ${item.file}`);
  }
  process.exitCode = 1;
} else {
  console.log("✓ All getElementById targets exist!");
}
