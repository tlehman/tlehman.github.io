// Facts about pi_k(S^n) that hold in every row and column, shared by the page
// (store-2026-12-09.js) and the generator (build-table.mjs). Because these fill in most
// of the infinite table, the stored panes in ./table/ only hold the rest.

// The table is stored and loaded in square panes of PANE x PANE cells.
export const PANE = 16;

// Pane coordinates of cell (k, n), both 1-based; panes are 0-based.
export const paneOf = (k, n) => [Math.floor((k - 1) / PANE), Math.floor((n - 1) / PANE)];
export const paneKey = (k, n) => paneOf(k, n).join(',');

// { code, source } for cells settled by a general theorem, else null.
export function ruleCell(k, n) {
    if (n === 1) return k === 1 ? { code: '∞', source: 'degree' } : { code: '⋅', source: 'covering' };
    if (k < n) return { code: '⋅', source: 'cellular' };
    if (k === n) return { code: '∞', source: 'degree' };
    return null;
}
