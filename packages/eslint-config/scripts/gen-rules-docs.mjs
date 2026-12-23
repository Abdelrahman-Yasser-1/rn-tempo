#!/usr/bin/env node
/**
 * Writes `docs/content/docs/standards/eslint-rules.mdx`: every rule `createConfig()` turns on, with its
 * severity, where it applies and the plugin that owns it.
 *
 *   node packages/eslint-config/scripts/gen-rules-docs.mjs            write the page
 *   node packages/eslint-config/scripts/gen-rules-docs.mjs --check    fail when the page is stale
 *   ... --out <file>                                                  use another file
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { ESLint } from "eslint";

import { createConfig } from "../index.mjs";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const projectRoot = path.join(repoRoot, "template");
const defaultOut = path.join(
  repoRoot,
  "docs/content/docs/standards/eslint-rules.mdx",
);
const COMMAND = "node packages/eslint-config/scripts/gen-rules-docs.mjs";
const CORE_PLUGIN = "@";

/**
 * One path per kind of file the config treats differently. The files need not exist: ESLint only
 * matches the path. `assertComplete` fails when a config block matches none of them.
 */
const SAMPLES = [
  { label: "screens", file: "src/features/a/screens/AScreen/AScreen.tsx" },
  { label: "shared components", file: "src/shared/components/A/A.tsx" },
  { label: "shared utilities", file: "src/shared/utils/a.ts" },
  { label: "services", file: "src/services/a/a.ts" },
  { label: "feature code", file: "src/features/a/hooks/useA.ts" },
  { label: "tests", file: "src/features/a/screens/AScreen/AScreen.test.tsx" },
  { label: "stories", file: "src/shared/components/A/A.stories.tsx" },
  { label: "scripts", file: "scripts/a.mjs" },
  { label: "root config files", file: "a.config.mjs" },
];
const SRC_LABELS = SAMPLES.filter(({ file }) => file.startsWith("src/")).map(
  ({ label }) => label,
);

/** Plugins in reading order; the rest follow by name. */
const FIRST_PLUGINS = ["rn-tempo", "boundaries", "project-structure"];

/** Descriptions for rules whose own text says the opposite of how the options here set them. */
const DESCRIPTIONS = {
  "arrow-body-style":
    "Disallow braces around an arrow function body that only returns a value",
};

const SEVERITY = { 1: "warn", 2: "error" };

function assertComplete(config, seen) {
  const missing = new Set(
    config
      .flatMap((block) => Object.keys(block.rules ?? {}))
      .filter((id) => !seen.has(id)),
  );
  if (missing.size > 0) {
    throw new Error(
      `No sample file reaches these rules, add one to SAMPLES: ${[...missing].join(", ")}`,
    );
  }
}

/** The plugin prefix of a rule id. Prefixes may hold a slash (`@tanstack/query`), so the longest wins. */
function ownerOf(id, plugins) {
  const owners = Object.keys(plugins).filter((name) =>
    id.startsWith(`${name}/`),
  );
  return (
    owners.toSorted((a, b) => b.length - a.length).at(0) ?? CORE_PLUGIN
  );
}

/** Every active rule: `{ id, owner, meta, levels }`, where `levels` maps a sample label to 1 or 2. */
async function collectRules() {
  const config = createConfig({
    root: projectRoot,
    structure: true,
    stories: true,
  });
  const eslint = new ESLint({
    cwd: projectRoot,
    overrideConfigFile: true,
    overrideConfig: config,
  });
  const seen = new Set();
  const rules = new Map();
  for (const { label, file } of SAMPLES) {
    const calculated = await eslint.calculateConfigForFile(file);
    for (const [id, [severity]] of Object.entries(calculated.rules)) {
      seen.add(id);
      if (severity === 0) continue;
      const owner = ownerOf(id, calculated.plugins);
      const name = owner === CORE_PLUGIN ? id : id.slice(owner.length + 1);
      const known = rules.get(id) ?? {
        id,
        owner,
        meta: calculated.plugins[owner]?.rules?.[name]?.meta,
        levels: {},
      };
      known.levels[label] = severity;
      rules.set(id, known);
    }
  }
  assertComplete(config, seen);
  return [...rules.values()];
}

function severityOf({ levels }) {
  return SEVERITY[Math.max(...Object.values(levels))];
}

const isTsx = (label) =>
  SAMPLES.find((sample) => sample.label === label).file.endsWith(".tsx");

/** Names the `src` part of a scope as shortly as the samples allow. */
function srcScope(labels) {
  const missing = SRC_LABELS.filter((label) => !labels.includes(label));
  if (missing.length === 0) return "`src`";
  if (labels.every(isTsx) && !missing.some(isTsx)) return "`.tsx` in `src`";
  if (missing.length < labels.length) {
    return `\`src\` except ${missing.join(" and ")}`;
  }
  return labels.join(", ");
}

function scopeOf({ levels }) {
  const labels = Object.keys(levels);
  if (labels.length === SAMPLES.length) return "everywhere";
  const inSrc = SRC_LABELS.filter((label) => labels.includes(label));
  const outside = labels.filter((label) => !SRC_LABELS.includes(label));
  return [inSrc.length > 0 ? srcScope(inSrc) : "", outside.join(", ")]
    .filter(Boolean)
    .join(" plus ");
}

/** Makes third-party text safe inside an MDX table cell, and keeps to the docs style (no em dashes). */
function cell(text) {
  return text
    .replaceAll(/\s+/g, " ")
    .replaceAll(/\s*[\u2013\u2014]\s*/g, ", ")
    .split(/(`[^`]*`)/)
    .map((part) =>
      part.startsWith("`")
        ? part.replaceAll("|", String.raw`\|`)
        : part.replaceAll(/[<>{}|\\]/g, (char) => `&#${char.codePointAt(0)};`),
    )
    .join("")
    .trim();
}

function ruleRow(rule) {
  const url = rule.meta?.docs?.url;
  const name = url ? `[\`${rule.id}\`](${url})` : `\`${rule.id}\``;
  const about = cell(
    DESCRIPTIONS[rule.id] ?? rule.meta?.docs?.description ?? "",
  );
  return `| ${name} | ${severityOf(rule)} | ${scopeOf(rule)} | ${about} |`;
}

function rank(owner) {
  const index = FIRST_PLUGINS.indexOf(owner);
  return index === -1 ? FIRST_PLUGINS.length : index;
}

function groupByOwner(rules) {
  return Object.entries(Object.groupBy(rules, ({ owner }) => owner))
    .toSorted(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "en"))
    .map(([owner, owned]) => ({
      title: owner === CORE_PLUGIN ? "ESLint core" : owner,
      owned: owned.toSorted((a, b) => a.id.localeCompare(b.id, "en")),
    }));
}

function render(rules) {
  const errors = rules.filter((rule) => severityOf(rule) === "error").length;
  const groups = groupByOwner(rules);
  const sections = groups.map(
    ({ title, owned }) => `## ${title}

| Rule | Severity | Where | What it checks |
| --- | --- | --- | --- |
${owned.map(ruleRow).join("\n")}
`,
  );
  return `---
title: ESLint rule list
description: Every ESLint rule the template turns on, with its severity, where it applies and the plugin that owns it.
---

{/* Generated by packages/eslint-config/scripts/gen-rules-docs.mjs. Do not edit by hand. */}

Use this page to look up a rule from a lint message. The template turns on ${rules.length} rules from ${groups.length} sources: ${errors} are errors and ${rules.length - errors} are warnings. \`yarn lint\` fails on both.

For the rules you will meet most, with code to compare, see [Rule examples](/docs/standards/rule-examples). For the project's own rules, see [Lint rules and architecture guards](/docs/standards/lint-rules).

"Where" says which files a rule checks: \`src\` is all app code, and "everywhere" also includes scripts and config files in the project root. The last column is the plugin's own description. Some rules have options that make them stricter or looser than it says.

<Callout title="This page is generated" type="info">
  It is read from \`@rn-tempo/eslint-config\`. After a change to the config, run \`${COMMAND}\` from the root of the template repository. Add \`--check\` to test that the page is up to date.
</Callout>

| Source | Rules |
| --- | --- |
${groups.map(({ title, owned }) => `| \`${title}\` | ${owned.length} |`).join("\n")}

${sections.join("\n")}`;
}

async function main() {
  const { values } = parseArgs({
    options: { check: { type: "boolean" }, out: { type: "string" } },
  });
  const out = path.resolve(values.out ?? defaultOut);
  const page = render(await collectRules());
  if (!values.check) {
    writeFileSync(out, page);
    console.log(`wrote ${path.relative(repoRoot, out)}`);
    return;
  }
  const isCurrent = existsSync(out) && readFileSync(out, "utf8") === page;
  if (isCurrent) {
    console.log(`up to date: ${path.relative(repoRoot, out)}`);
    return;
  }
  console.error(`${path.relative(repoRoot, out)} is stale. Run: ${COMMAND}`);
  process.exitCode = 1;
}

await main();
