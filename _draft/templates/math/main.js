// Entry point for this page. Import figure modules here and start them on
// their <figure> elements; keep three.js figures behind a dynamic import so
// the rest of the page survives a CDN failure.

// ?edit on localhost turns the copy blocks into an editor (_draft/draft.py).
const EDIT = new URLSearchParams(location.search).has('edit')
    && ['localhost', '127.0.0.1'].includes(location.hostname);

const $ = (s) => document.querySelector(s);
const copy = [...document.querySelectorAll('.copy')];
for (const el of copy) el.classList.toggle('blank', el.textContent.trim() === '');

// Definitions linked to the Mathlib Phrasebook / Mathlib docs, if the page has them:
// import { DEFS, autoLink } from './defs.js';
// if (!EDIT) autoLink(copy);
const DEFS = [];

// figures go here, e.g.
// import { myFigure } from './figures.js';
// myFigure($('#fig-example'));

renderMathInElement(document.body, {
    // in the editor, copy blocks keep their raw TeX so it can be edited
    ignoredClasses: EDIT ? ['copy'] : [],
    throwOnError: false,
});

if (EDIT) import('/_draft/editor.js').then((m) => m.startEditor({ defs: DEFS }));
