// The table's data on the page: rules-2026-12-09.js for the general cases, then the
// sparse panes in ./table/ (written by build-table.mjs), fetched on demand.

import { paneKey, ruleCell } from './rules-2026-12-09.js';

const base = new URL('./table/', import.meta.url);
let index = null;
let listed = new Set();
const panes = new Map(); // key -> cells object, or a Promise while loading
const failed = new Set();
const listeners = new Set();

export async function loadIndex() {
    const res = await fetch(new URL('index.json', base));
    if (!res.ok) throw new Error(`table/index.json: ${res.status}`);
    index = await res.json();
    listed = new Set(index.panes);
    return index;
}

// fn(key) runs whenever a pane finishes loading (or fails).
export function onPane(fn) { listeners.add(fn); }
export const paneFailed = (key) => failed.has(key);

// true when the pane's cells can be looked up now; otherwise starts the fetch.
export function ensurePane(key) {
    if (!listed.has(key)) return true;
    const p = panes.get(key);
    if (p && !(p instanceof Promise)) return true;
    if (!p) {
        panes.set(key, fetch(new URL(`${key}.json`, base))
            .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then((d) => panes.set(key, d.cells))
            .catch((err) => { console.error(`table pane ${key}:`, err); failed.add(key); panes.set(key, {}); })
            .then(() => { for (const fn of listeners) fn(key); }));
    }
    return false;
}

// { code, source, credit?, viaHopf? }; code is Toda notation, null if not
// known. source: covering, cellular, degree, toda, credit, unknown, loading.
export function lookup(k, n) {
    const rule = ruleCell(k, n);
    if (rule) return rule;
    if (n === 2) {
        const b = lookup(k, 3);
        return { ...b, source: b.source === 'degree' ? 'toda' : b.source, viaHopf: true };
    }
    const key = paneKey(k, n);
    if (!ensurePane(key)) return { code: null, source: 'loading' };
    const c = panes.get(key)?.[`${k},${n}`];
    if (c) return { code: c.group, source: c.source, credit: c.credit };
    const j = k - n;
    const s = index?.stems[j];
    if (s != null && n >= j + 2) return { code: s, source: 'toda' };
    return { code: null, source: 'unknown' };
}

export const stableStem = (j) => index?.stems[j] ?? null;
export const maxStem = () => (index ? Math.max(...Object.keys(index.stems).map(Number)) : 19);
