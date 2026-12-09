// Generates ./table/, the sparse store behind the page's infinite table.
//
//   node math/homotopy/build-table.mjs
//
// Run it after changing toda.js or credits-2026-12-09.js. It writes
//   table/index.json   pane size, the list of panes that exist, and the
//                      stable stems pi_j^s (valid for n >= j + 2)
//   table/<p>,<q>.json one file per 16x16 pane that holds any stored cell:
//                      pane p covers k in [16p+1, 16p+16], q likewise for n
// A cell is stored only when nothing else gives it: not by ruleCell()
// (rules-2026-12-09.js), not by pi_k(S^2) = pi_k(S^3), not by the stable stem. Every
// stored value comes from toda.js (Toda 1962, as reproduced on Wikipedia) or
// credits-2026-12-09.js (checked submissions). Panes not listed in index.json are not
// fetched: their cells are rules, stable stems, or unknown.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TODA } from './toda.js';
import { CREDITS } from './credits-2026-12-09.js';
import { PANE, paneKey, ruleCell } from './rules-2026-12-09.js';

const outDir = fileURLToPath(new URL('./table/', import.meta.url));
const problems = [];
const stems = {};
const cells = new Map(); // "k,n" -> { group, source, credit? }

for (const [jText, row] of Object.entries(TODA)) {
    const j = Number(jText);
    stems[j] = row.stable;
    const explicit = Object.keys(row).filter((c) => c !== 'stable').map(Number);
    for (let n = 3; n < j + 2; n++) {
        if (!explicit.includes(n)) problems.push(`stem ${j}: no value for n = ${n} below the stable range`);
    }
    for (const n of explicit) {
        const k = n + j;
        const group = row[n];
        const rule = ruleCell(k, n);
        if (rule) {
            if (rule.code !== group) problems.push(`pi_${k}(S^${n}): toda.js has ${group}, the rule gives ${rule.code}`);
            continue;
        }
        if (n === 2) {
            const s3 = k === 3 ? '∞' : TODA[j - 1]?.[3];
            if (s3 !== group) problems.push(`pi_${k}(S^2) = ${group} but pi_${k}(S^3) = ${s3}`);
            continue;
        }
        if (n >= j + 2 && group === row.stable) continue;
        cells.set(`${k},${n}`, { group, source: 'toda' });
    }
}

for (const [key, c] of Object.entries(CREDITS)) {
    const { group, ...credit } = c;
    cells.set(key, { group, source: 'credit', credit });
}

const panes = new Map();
for (const [key, cell] of cells) {
    const [k, n] = key.split(',').map(Number);
    const p = paneKey(k, n);
    if (!panes.has(p)) panes.set(p, {});
    panes.get(p)[key] = cell;
}

const byCell = (a, b) => {
    const [ak, an] = a.split(',').map(Number);
    const [bk, bn] = b.split(',').map(Number);
    return an - bn || ak - bk;
};

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f.endsWith('.json')) rmSync(outDir + f);

const paneNames = [...panes.keys()].sort(byCell);
for (const p of paneNames) {
    const sorted = Object.fromEntries(Object.entries(panes.get(p)).sort(([a], [b]) => byCell(a, b)));
    writeFileSync(`${outDir}${p}.json`, lines({ cells: sorted }));
}
writeFileSync(`${outDir}index.json`, `${JSON.stringify({
    generator: 'math/homotopy/build-table.mjs',
    sources: ['Toda (1962), via Wikipedia, Homotopy groups of spheres § Table of homotopy groups', 'credits-2026-12-09.js'],
    paneSize: PANE,
    panes: paneNames,
    stems,
}, null, 1)}\n`);

// one cell per line: small diffs when a cell changes
function lines({ cells: cs }) {
    const body = Object.entries(cs).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
    return `{"cells": {\n${body}\n}}\n`;
}

console.log(`${cells.size} stored cells in ${paneNames.length} panes (${PANE}x${PANE}): ${paneNames.join(' ')}`);
for (const p of problems) console.warn(`warning: ${p}`);
if (problems.length) process.exitCode = 1;
