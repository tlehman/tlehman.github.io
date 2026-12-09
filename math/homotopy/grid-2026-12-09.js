// The infinite table of pi_k(S^n): a scrolling grid that grows as you scroll
// right or down, drawn one PANE x PANE pane at a time. Panes near the view
// are mounted, far ones dropped; a pane's stored cells (./table/) are fetched
// the first time it comes near, and it fades in when they arrive.

import { PANE } from './rules-2026-12-09.js';
import { loadIndex, lookup, onPane, paneFailed } from './store-2026-12-09.js';
import { cellText, describe, miniKind, parse, piName, sup, toTeX, agentPrompt } from './groups-2026-12-09.js';
import { renderMini } from './minis-2026-12-09.js';

const CW = 64;            // cell width, px
const CH = 22;            // cell height, px
const PW = PANE * CW;     // pane width
const PH = PANE * CH;     // pane height
const MAX = 100000;       // largest k and n: browsers cap an element's size near 2^24 px
const AHEAD = 1;          // panes mounted beyond the visible ones
const KEEP = 3;           // panes kept before being dropped

export async function renderGrid(host) {
    host.classList.add('pi-grid');
    host.innerHTML = `
        <div class="controls grid-controls">
            <label>k <input name="k" type="number" min="1" max="${MAX}" value="1"></label>
            <label>n <input name="n" type="number" min="1" max="${MAX}" value="1"></label>
            <button data-act="go">Go to cell</button>
            <button data-act="home">Back to the start</button>
        </div>
        <div class="frame">
            <div class="corner"><i>n</i>╲<i>k</i></div>
            <div class="colhead"><div class="track"></div></div>
            <div class="rowhead"><div class="track"></div></div>
            <div class="body" tabindex="0" aria-label="Table of homotopy groups πₖ(Sⁿ); arrow keys move, Enter opens a cell"><div class="space"></div></div>
        </div>
        <div class="readout">Loading the table…</div>`;
    const $ = (s) => host.querySelector(s);
    const body = $('.body');
    const space = $('.space');
    const colTrack = $('.colhead .track');
    const rowTrack = $('.rowhead .track');
    const readout = $('.readout');

    try {
        await loadIndex();
    } catch (err) {
        readout.textContent = `Couldn't load the table: ${err.message}`;
        return;
    }

    const mounted = new Map();   // "p,q" -> pane element
    const cols = new Map();      // p -> column-header chunk
    const rows = new Map();      // q -> row-header chunk
    let extentK = 4 * PANE;      // grid size so far; grows with scrolling
    let extentN = 3 * PANE;
    let cursor = { k: 1, n: 1 }; // the keyboard's cell
    let frame = 0;

    function grow(k, n) {
        extentK = Math.min(MAX, Math.max(extentK, Math.ceil(k / PANE + 2) * PANE));
        extentN = Math.min(MAX, Math.max(extentN, Math.ceil(n / PANE + 2) * PANE));
        space.style.width = `${extentK * CW}px`;
        space.style.height = `${extentN * CH}px`;
    }

    function fill(el, k, n) {
        const { code, source } = lookup(k, n);
        const cls = ['cell', source];
        const fs = parse(code);
        if (fs && fs.length === 0) cls.push('zero');
        else if (fs && fs.some((f) => f.order === Infinity)) cls.push('inf');
        if (k > n && n >= k - n + 2) cls.push('stable');
        if (el.classList.contains('hl')) cls.push('hl');
        el.className = cls.join(' ');
        el.textContent = source === 'loading' ? '' : cellText(code);
    }

    function mountPane(p, q) {
        const pane = document.createElement('div');
        pane.className = 'pane';
        pane.style.left = `${p * PW}px`;
        pane.style.top = `${q * PH}px`;
        let html = '';
        for (let b = 0; b < PANE; b++) {
            for (let a = 0; a < PANE; a++) {
                const k = p * PANE + a + 1;
                const n = q * PANE + b + 1;
                html += `<div data-k="${k}" data-n="${n}" tabindex="-1" style="left:${a * CW}px;top:${b * CH}px" aria-label="${piName(k, n)}"></div>`;
            }
        }
        pane.innerHTML = html;
        fillPane(pane);
        space.append(pane);
        return pane;
    }

    function fillPane(pane) {
        let loading = false;
        for (const el of pane.children) {
            fill(el, +el.dataset.k, +el.dataset.n);
            if (el.classList.contains('loading')) loading = true;
        }
        pane.classList.toggle('loading', loading);
    }

    function chunk(map, track, i, axis) {
        if (map.has(i)) return;
        const el = document.createElement('div');
        el.className = 'chunk';
        el.style[axis === 'k' ? 'left' : 'top'] = `${i * (axis === 'k' ? PW : PH)}px`;
        let html = '';
        for (let a = 0; a < PANE; a++) {
            const v = i * PANE + a + 1;
            html += axis === 'k'
                ? `<div data-k="${v}" style="left:${a * CW}px">${v}</div>`
                : `<div data-n="${v}" style="top:${a * CH}px">S${sup(v)}</div>`;
        }
        el.innerHTML = html;
        track.append(el);
        map.set(i, el);
    }

    function update() {
        frame = 0;
        const x = body.scrollLeft;
        const y = body.scrollTop;
        const w = body.clientWidth;
        const h = body.clientHeight;
        grow((x + 2 * w) / CW, (y + 2 * h) / CH);
        colTrack.style.transform = `translateX(${-x}px)`;
        rowTrack.style.transform = `translateY(${-y}px)`;

        const p0 = Math.max(0, Math.floor(x / PW) - AHEAD);
        const p1 = Math.floor((x + w) / PW) + AHEAD;
        const q0 = Math.max(0, Math.floor(y / PH) - AHEAD);
        const q1 = Math.floor((y + h) / PH) + AHEAD;
        const maxP = Math.ceil(MAX / PANE) - 1;
        for (let q = q0; q <= Math.min(q1, maxP); q++) {
            chunk(rows, rowTrack, q, 'n');
            for (let p = p0; p <= Math.min(p1, maxP); p++) {
                chunk(cols, colTrack, p, 'k');
                if (!mounted.has(`${p},${q}`)) mounted.set(`${p},${q}`, mountPane(p, q));
            }
        }
        const far = (i, lo, hi) => i < lo - KEEP || i > hi + KEEP;
        for (const [key, el] of mounted) {
            const [p, q] = key.split(',').map(Number);
            if ((far(p, p0, p1) || far(q, q0, q1)) && !el.contains(document.activeElement) && !el.contains(pinned)) {
                el.remove();
                mounted.delete(key);
            }
        }
        for (const [i, el] of cols) if (far(i, p0, p1)) { el.remove(); cols.delete(i); }
        for (const [i, el] of rows) if (far(i, q0, q1)) { el.remove(); rows.delete(i); }

        const k0 = Math.floor(x / CW) + 1;
        const n0 = Math.floor(y / CH) + 1;
        const k1 = Math.min(MAX, Math.floor((x + w) / CW));
        const n1 = Math.min(MAX, Math.floor((y + h) / CH));
        const more = [k1 < MAX && 'right', n1 < MAX && 'down'].filter(Boolean).join(' or ');
        readout.textContent = `Showing k = ${k0}–${k1}, n = ${n0}–${n1}. ${more ? `Scroll ${more} for more.` : `The page stops at ${MAX.toLocaleString()}.`}`;
        if (!card.hidden) place(pinned || current);
    }

    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    body.addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);

    onPane((key) => {
        // a pane's file arrived: fill in its cells (n = 2 reads n = 3, which is in the same pane)
        const el = mounted.get(key);
        if (el) fillPane(el);
        if (paneFailed(key)) readout.textContent = `Couldn't load pane ${key}; its cells show as unknown.`;
        if (current?.isConnected && !card.hidden) show(current, !!pinned);
    });

    // ------------------------------------------------------------ navigation

    const cellEl = (k, n) => space.querySelector(`.cell[data-k="${k}"][data-n="${n}"]`);

    function reveal(k, n, center) {
        grow(k, n);
        const cx = (k - 1) * CW;
        const cy = (n - 1) * CH;
        const w = body.clientWidth;
        const h = body.clientHeight;
        if (center) {
            body.scrollLeft = cx - w / 2 + CW / 2;
            body.scrollTop = cy - h / 2 + CH / 2;
        } else {
            if (cx < body.scrollLeft) body.scrollLeft = cx;
            else if (cx + CW > body.scrollLeft + w) body.scrollLeft = cx + CW - w;
            if (cy < body.scrollTop) body.scrollTop = cy;
            else if (cy + CH > body.scrollTop + h) body.scrollTop = cy + CH - h;
        }
        update();
        return cellEl(k, n);
    }

    function moveTo(k, n, { center = false, pin = false } = {}) {
        k = Math.min(MAX, Math.max(1, k));
        n = Math.min(MAX, Math.max(1, n));
        cursor = { k, n };
        const el = reveal(k, n, center);
        if (!el) return;
        el.focus({ preventScroll: true });
        show(el, pin);
    }

    body.addEventListener('focus', () => {
        const el = cellEl(cursor.k, cursor.n) || reveal(cursor.k, cursor.n, false);
        el?.focus({ preventScroll: true });
    });

    body.addEventListener('keydown', (e) => {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        const big = { PageDown: [0, PANE], PageUp: [0, -PANE], Home: [-Infinity, 0] }[e.key];
        const d = step || big;
        if (d) {
            e.preventDefault();
            const k = d[0] === -Infinity ? 1 : cursor.k + d[0];
            moveTo(k, cursor.n + d[1], { pin: !!pinned });
        } else if (e.key === 'Enter' && e.target.matches('.cell')) {
            e.preventDefault();
            moveTo(cursor.k, cursor.n, { pin: true });
        }
    });

    const form = { k: $('input[name=k]'), n: $('input[name=n]') };
    const go = () => moveTo(Math.round(+form.k.value) || 1, Math.round(+form.n.value) || 1, { center: true, pin: true });
    $('[data-act="go"]').onclick = go;
    for (const i of Object.values(form)) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    $('[data-act="home"]').onclick = () => {
        hide();
        body.scrollLeft = 0;
        body.scrollTop = 0;
        cursor = { k: 1, n: 1 };
    };

    // ------------------------------------------------------------ card

    const card = document.getElementById('pi-card');
    let pinned = null;
    let current = null;

    function highlight(k, n, el) {
        host.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
        colTrack.querySelector(`[data-k="${k}"]`)?.classList.add('hl');
        rowTrack.querySelector(`[data-n="${n}"]`)?.classList.add('hl');
        el.classList.add('hl');
    }

    function show(el, pin) {
        const k = +el.dataset.k;
        const n = +el.dataset.n;
        current = el;
        pinned = pin ? el : null;
        cursor = { k, n };
        form.k.value = k;
        form.n.value = n;
        const { code, source } = lookup(k, n);
        const desc = describe(k, n).map((p) => `<p>${p}</p>`).join('');
        const tag = { toda: 'Toda 1962', credit: 'contributed', unknown: 'unknown here', loading: 'loading' }[source] || 'classical';
        card.innerHTML = `
            <button class="close" aria-label="close">×</button>
            <div class="head">\\(\\pi_{${k}}(S^{${n}}) \\cong ${toTeX(code)}\\)</div>
            <div class="tags"><span>stem ${k - n}</span><span>${tag}</span></div>
            ${desc}
            <div class="mini"></div>
            ${source === 'unknown' ? `<div class="actions">
                <button data-act="copy">Copy agent prompt</button>
                <button data-act="form">Submit a result</button>
                <span class="copied"></span></div>` : ''}`;
        renderMathInElement(card, { throwOnError: false });
        renderMini(card.querySelector('.mini'), miniKind(k, n), { k, n });
        card.hidden = false;
        card.classList.toggle('pinned', !!pin);
        place(el);
        highlight(k, n, el);

        card.querySelector('.close').onclick = hide;
        const copy = card.querySelector('[data-act="copy"]');
        if (copy) {
            copy.onclick = async () => {
                const who = { handle: localStorage.getItem('pi-handle') || '', agent: localStorage.getItem('pi-agent') || '' };
                await navigator.clipboard.writeText(agentPrompt(k, n, who));
                card.querySelector('.copied').textContent = 'copied';
            };
            card.querySelector('[data-act="form"]').onclick = () => {
                const f = document.getElementById('submit-form');
                f.k.value = k;
                f.n.value = n;
                hide();
                f.scrollIntoView({ behavior: 'smooth', block: 'start' });
            };
        }
    }

    function place(el) {
        if (!el || !el.isConnected) { hide(); return; }
        const r = el.getBoundingClientRect();
        const cw = card.offsetWidth;
        const ch = card.offsetHeight;
        let x = r.right + 10;
        if (x + cw > innerWidth - 8) x = r.left - cw - 10;
        x = Math.max(8, x);
        const y = Math.min(r.top, innerHeight - ch - 8);
        card.style.left = `${x}px`;
        card.style.top = `${Math.max(8, y)}px`;
    }

    function hide() {
        pinned = null;
        current = null;
        card.hidden = true;
        renderMini(null);
        host.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
    }

    body.addEventListener('mouseover', (e) => {
        const el = e.target.closest('.cell');
        if (el && !pinned) show(el, false);
    });
    body.addEventListener('mouseleave', () => { if (!pinned) hide(); });
    body.addEventListener('click', (e) => {
        const el = e.target.closest('.cell');
        if (!el) return;
        el.focus({ preventScroll: true });
        show(el, true);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
    document.addEventListener('click', (e) => {
        if (pinned && !card.contains(e.target) && !host.contains(e.target)) hide();
    });
    addEventListener('scroll', () => { if (!card.hidden) place(pinned || current); }, { passive: true });

    update();
}
