import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const disallowed =
  /^(?:@1inch\/|@uniswap\/|@worldcoin\/|@ensdomains\/|permit2(?:\/|$)|@vertigo\/(?:protocol-client|contracts|lopmm-core|ens|api|api-host|interfaces|web|admin|bots|cre)(?:\/|$))/i;
const forbiddenEnv =
  /\b(?:WORLD_[A-Z0-9_]+|ENS_[A-Z0-9_]+|CAPACITY_SIGNER_PRIVATE_KEY|DEPLOYER_PRIVATE_KEY|VERIFIER_PRIVATE_KEY)\b/;
const issues = [];
function scan(path) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const file = join(path, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (/\.(?:tsx?|mjs|js)$/.test(file)) {
      const source = readFileSync(file, "utf8");
      for (const [, spec] of source.matchAll(
        /(?:from\s*|import\s*\(\s*|require\s*\(\s*|import\s*)["']([^"']+)["']/g,
      )) {
        if (disallowed.test(spec)) issues.push(file + ": " + spec);
      }
      if (forbiddenEnv.test(source))
        issues.push(file + ": legacy environment access");
    }
  }
}
scan("src");
if (forbiddenEnv.test(readFileSync(".env.example", "utf8")))
  issues.push("Legacy environment template");
let count = 0;
function visit(deps) {
  for (const [name, info] of Object.entries(deps ?? {})) {
    count++;
    if (disallowed.test(name)) issues.push("Legacy dependency: " + name);
    visit(info.dependencies);
  }
}
const projects = JSON.parse(
  execFileSync("pnpm", ["list", "--depth", "Infinity", "--json"], {
    encoding: "utf8",
    maxBuffer: 64 << 20,
  }),
);
for (const project of projects)
  visit({ ...project.dependencies, ...project.devDependencies });
if (!count) issues.push("No installed dependencies checked");
if (issues.length) throw new Error(issues.join("\n"));
console.log(
  `Consumer UI isolation OK: ${count} installed dependency nodes checked.`,
);
