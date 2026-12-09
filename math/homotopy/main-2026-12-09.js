import { DEFS, autoLink, renderGlossary } from './defs-2026-12-09.js';
import { wireForm, renderSpec, renderCredits, agentPrompt } from './groups-2026-12-09.js';
import { renderGrid } from './grid-2026-12-09.js';
import { basePointFigure, loopFigure, classFigure } from './figures2d-2026-12-09.js';

// ?edit on localhost turns the copy blocks into an editor (_draft/draft.py).
const EDIT = new URLSearchParams(location.search).has('edit')
    && ['localhost', '127.0.0.1'].includes(location.hostname);

const $ = (s) => document.querySelector(s);
const copy = [...document.querySelectorAll('.copy')];

for (const el of copy) el.classList.toggle('blank', el.textContent.trim() === '');
if (!EDIT) autoLink(copy);

renderGrid($('#pi-table')); // async: loads ./table/index.json, then panes as they scroll in
renderCredits($('#credit-list'));
renderGlossary($('#glossary'));
renderSpec($('#agent-spec'));
wireForm($('#submit-form'));

// for agents and the console: homotopyAgentPrompt(23, 3)
window.homotopyAgentPrompt = agentPrompt;

basePointFigure($('#fig-base'));
loopFigure($('#fig-loop'));
classFigure($('#fig-classes'));

// three.js comes from a CDN; keep the rest of the page alive if it can't load
import('./figures3d-2026-12-09.js').then(({ sphereFigure, torusFigure }) => {
    sphereFigure($('#fig-sphere'));
    torusFigure($('#fig-torus'));
}).catch((err) => {
    for (const id of ['#fig-sphere', '#fig-torus']) {
        $(`${id} .readout`).textContent = `3D figure unavailable: ${err.message}`;
    }
});

renderMathInElement(document.body, {
    ignoredClasses: EDIT ? ['copy', 'pi-card'] : ['pi-card'],
    ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'form'],
    throwOnError: false,
});

if (EDIT) import('/_draft/editor.js').then((m) => m.startEditor({ defs: DEFS }));
