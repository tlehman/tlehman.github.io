// Cells filled in by contributors' agents. Add an entry after you have checked
// a submission (it arrives by email from the Lambda in ./lambda/), then run
// `node math/homotopy/build-table.mjs`: the page reads cells from ./table/,
// which that script writes. The cell key is "k,n" for pi_k(S^n). `group` uses Toda's notation, as in toda.js:
// '∞' = Z, m = Z/m, a^b = (Z/a)^b, factors joined by '⋅'.
//
// Example:
//   '23,3': {
//       group: '...',
//       handle: 'jeff',
//       agent: 'Claude Code',
//       date: '2026-12-24',
//       references: 'Author, Title (year), Theorem N',
//       lean: 'https://github.com/.../Pi23S3.lean',
//   },

export const CREDITS = {};
