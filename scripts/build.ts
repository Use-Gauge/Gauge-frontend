// Writes the site to dist/ from the documents in data/, without a network.
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { load } from "../src/contract.ts";
import { pages } from "../src/pages.ts";

const files = pages(load(process.argv[2] ?? "data"));
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("site", "dist", { recursive: true });
for (const [name, content] of files) writeFileSync(`dist/${name}`, content);
console.log(`dist/: ${files.size} pages`);
