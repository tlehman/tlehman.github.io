// Canvas figures on the punctured disk X = {h < |z| < R}: base points,
// drawing a loop, and equivalence classes of loops (winding numbers).
// Loops are stored in polar coordinates about the hole, with the angle
// unwrapped, so straight-line interpolation of (theta, r) is a homotopy
// that never crosses the hole.

const W = 640, H = 380;
const C = { x: W / 2, y: H / 2 };
const R = 170, HOLE = 40;
const BASE_R = 110; // x0 sits at angle 0, radius BASE_R
const SAMPLES = 240;

const ink = { space: '#eef2f6', edge: '#9aa7b4', hole: '#fff', base: '#111', loop: '#2471a3', bad: '#c0392b' };

function setup(canvas) {
    const dpr = devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${W}px`;
    canvas.style.aspectRatio = `${W} / ${H}`;
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return g;
}

function pointer(canvas, e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

const toXY = (th, r) => ({ x: C.x + r * Math.cos(th), y: C.y - r * Math.sin(th) });
const toPolar = (p) => ({ th: Math.atan2(C.y - p.y, p.x - C.x), r: Math.hypot(p.x - C.x, p.y - C.y) });
const clampR = (r) => Math.min(R - 6, Math.max(HOLE + 6, r));

function drawSpace(g) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.beginPath();
    g.arc(C.x, C.y, R, 0, 2 * Math.PI);
    g.arc(C.x, C.y, HOLE, 0, 2 * Math.PI, true);
    g.fillStyle = ink.space;
    g.fill('evenodd');
    g.strokeStyle = ink.edge;
    g.lineWidth = 1.2;
    g.setLineDash([5, 4]);
    g.beginPath();
    g.arc(C.x, C.y, R, 0, 2 * Math.PI);
    g.stroke();
    g.beginPath();
    g.arc(C.x, C.y, HOLE, 0, 2 * Math.PI);
    g.stroke();
    g.setLineDash([]);
    label(g, 'X', C.x - R * 0.8, C.y - R * 0.8, 18);
}

function label(g, s, x, y, size = 15, color = '#222') {
    g.fillStyle = color;
    g.font = `italic ${size}px "Computer Modern Serif", serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s, x, y);
}

function dot(g, p, color = ink.base, r = 5) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(p.x, p.y, r, 0, 2 * Math.PI);
    g.fill();
}

// stroke a polar loop {th[], r[]}, coloured along t so you can see the parameter
function strokeLoop(g, L, { hue = true, width = 3, color = ink.loop, alpha = 1 } = {}) {
    g.lineWidth = width;
    g.lineCap = 'round';
    g.globalAlpha = alpha;
    for (let k = 1; k < L.th.length; k++) {
        const a = toXY(L.th[k - 1], L.r[k - 1]), b = toXY(L.th[k], L.r[k]);
        g.strokeStyle = hue ? tColor(k / (L.th.length - 1)) : color;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
    }
    g.globalAlpha = 1;
}

const tColor = (t) => `hsl(${Math.round(220 - 220 * t)}, 70%, 45%)`;

function windingOf(L) {
    return Math.round((L.th[L.th.length - 1] - L.th[0]) / (2 * Math.PI));
}

// A random loop at x0 winding w times around the hole.
export function randomLoop(w, seed = Math.random) {
    const th = [], r = [];
    const a = [1, 2, 3].map(() => (seed() - 0.5) * 1.6);
    const b = [1, 2, 3, 4].map(() => (seed() - 0.5) * 50);
    for (let k = 0; k <= SAMPLES; k++) {
        const t = k / SAMPLES;
        let dth = 0, dr = 0;
        a.forEach((c, j) => { dth += c * Math.sin((j + 1) * Math.PI * t); });
        b.forEach((c, j) => { dr += c * Math.sin((j + 1) * Math.PI * t); });
        if (w === 0) dr += 45 * Math.sin(Math.PI * t);
        th.push(2 * Math.PI * w * t + dth);
        r.push(clampR(BASE_R + dr));
    }
    return { th, r };
}

function lerpLoop(A, B, s) {
    return {
        th: A.th.map((v, k) => (1 - s) * v + s * B.th[k]),
        r: A.r.map((v, k) => (1 - s) * v + s * B.r[k]),
    };
}

// Resample a drawn polyline loop (in polar, unwrapped) to SAMPLES+1 points by arc length.
function resample(pts) {
    const xy = pts.map((p) => toXY(p.th, p.r));
    const cum = [0];
    for (let k = 1; k < xy.length; k++) cum.push(cum[k - 1] + Math.hypot(xy[k].x - xy[k - 1].x, xy[k].y - xy[k - 1].y));
    const total = cum[cum.length - 1] || 1;
    const th = [], r = [];
    let j = 0;
    for (let k = 0; k <= SAMPLES; k++) {
        const s = (k / SAMPLES) * total;
        while (j < cum.length - 2 && cum[j + 1] < s) j++;
        const u = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
        th.push(pts[j].th + u * (pts[j + 1].th - pts[j].th));
        r.push(pts[j].r + u * (pts[j + 1].r - pts[j].r));
    }
    return { th, r };
}

export const shared = { drawn: null, listeners: [] };

// ------------------------------------------------------------ 1. base points

export function basePointFigure(root) {
    const canvas = root.querySelector('canvas');
    const g = setup(canvas);
    const out = root.querySelector('.readout');
    const side = root.querySelector('[data-act="side"]');
    let x0 = { th: 0, r: BASE_R };
    let x1 = { th: 2.4, r: 120 };
    let around = 0; // extra turns of the connecting path
    let drag = null;

    function path() {
        // polar interpolation from x0 to x1, choosing the angular branch
        let d = x1.th - x0.th;
        d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        d += 2 * Math.PI * around;
        const pts = [];
        for (let k = 0; k <= 120; k++) {
            const t = k / 120;
            pts.push(toXY(x0.th + d * t, x0.r + (x1.r - x0.r) * t + 18 * Math.sin(Math.PI * t)));
        }
        return pts;
    }

    function draw() {
        drawSpace(g);
        const p = path();
        g.strokeStyle = '#7d3c98';
        g.lineWidth = 2.5;
        g.setLineDash([7, 5]);
        g.beginPath();
        p.forEach((q, k) => (k ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
        g.stroke();
        g.setLineDash([]);
        const a = toXY(x0.th, x0.r), b = toXY(x1.th, x1.r);
        dot(g, a, ink.base, 7);
        dot(g, b, '#7d3c98', 6);
        label(g, 'x₀', a.x + 16, a.y - 14, 17);
        label(g, 'x₁', b.x + 16, b.y - 14, 17, '#7d3c98');
        out.textContent = `x₀ = (${(a.x - C.x).toFixed(0)}, ${(C.y - a.y).toFixed(0)})   ·   path from x₀ to x₁ goes ${around === 0 ? 'the short way' : around > 0 ? `${around} extra turn${around > 1 ? 's' : ''} counterclockwise` : `${-around} extra turn${around < -1 ? 's' : ''} clockwise`}`;
    }

    canvas.addEventListener('pointerdown', (e) => {
        const p = pointer(canvas, e);
        const da = Math.hypot(p.x - toXY(x0.th, x0.r).x, p.y - toXY(x0.th, x0.r).y);
        const db = Math.hypot(p.x - toXY(x1.th, x1.r).x, p.y - toXY(x1.th, x1.r).y);
        drag = da < db ? (da < 30 ? 'x0' : null) : (db < 30 ? 'x1' : null);
        if (drag) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const q = toPolar(pointer(canvas, e));
        q.r = clampR(q.r);
        if (drag === 'x0') x0 = q; else x1 = q;
        draw();
    });
    canvas.addEventListener('pointerup', () => { drag = null; });
    side.addEventListener('click', () => {
        around = around >= 1 ? -1 : around + 1;
        draw();
    });
    draw();
}

// ------------------------------------------------------------ 2. drawing loops

export function loopFigure(root) {
    const canvas = root.querySelector('canvas');
    const g = setup(canvas);
    const out = root.querySelector('.readout');
    const x0 = { th: 0, r: BASE_R };
    let stroke = null; // points while drawing
    let loop = randomLoop(1);
    let t0 = performance.now();

    function finish() {
        // close the stroke: x0 -> drawn points -> back to x0 along the short way round
        const pts = [x0, ...stroke];
        const last = pts[pts.length - 1];
        let back = x0.th - last.th;
        back = ((back + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        const steps = 30;
        for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            pts.push({ th: last.th + back * t, r: last.r + (x0.r - last.r) * t });
        }
        loop = resample(pts);
        shared.drawn = loop;
        shared.listeners.forEach((f) => f(loop));
        t0 = performance.now();
    }

    canvas.addEventListener('pointerdown', (e) => {
        canvas.setPointerCapture(e.pointerId);
        const q = toPolar(pointer(canvas, e));
        let d = q.th - x0.th;
        d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        stroke = [{ th: x0.th + d, r: clampR(q.r) }];
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!stroke) return;
        const q = toPolar(pointer(canvas, e));
        const prev = stroke[stroke.length - 1];
        // unwrap the angle so the stroke keeps count of turns around the hole
        let d = q.th - prev.th;
        d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        stroke.push({ th: prev.th + d, r: clampR(q.r) });
    });
    const end = () => {
        if (stroke && stroke.length > 3) finish();
        stroke = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    function frame(now) {
        drawSpace(g);
        const b = toXY(x0.th, x0.r);
        if (stroke) {
            g.strokeStyle = ink.loop;
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(b.x, b.y);
            stroke.forEach((p) => { const q = toXY(p.th, p.r); g.lineTo(q.x, q.y); });
            g.stroke();
            out.textContent = 'drawing… let go and the loop closes back at x₀';
        } else {
            strokeLoop(g, loop);
            const t = (((now - t0) / 4000) % 1);
            const k = Math.round(t * SAMPLES);
            dot(g, toXY(loop.th[k], loop.r[k]), '#000', 6);
            // the parameter interval [0, 1] below the space
            const x = 120, y = H - 22, w = W - 240;
            for (let j = 0; j < w; j++) {
                g.fillStyle = tColor(j / w);
                g.fillRect(x + j, y - 3, 1, 6);
            }
            dot(g, { x: x + t * w, y }, '#000', 5);
            label(g, '0', x - 12, y, 14);
            label(g, '1', x + w + 12, y, 14);
            label(g, `γ(${t.toFixed(2)})`, x + t * w, y - 14, 13);
            out.textContent = `winding number around the hole: ${windingOf(loop)}`;
        }
        dot(g, b, ink.base, 7);
        label(g, 'x₀', b.x + 16, b.y - 14, 17);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

// ------------------------------------------------------------ 3. classes

export function classFigure(root) {
    const canvas = root.querySelector('canvas');
    const g = setup(canvas);
    const out = root.querySelector('.readout');
    const slider = root.querySelector('input[type=range]');
    const play = root.querySelector('[data-act="play"]');
    const x0 = { th: 0, r: BASE_R };
    let A = randomLoop(1), B = randomLoop(1);
    let playing = true;
    let dir = 1;

    // the loop currently on screen, if it is one (mid-way between classes it isn't)
    function current() {
        const s = +slider.value;
        if (windingOf(A) === windingOf(B)) return lerpLoop(A, B, s);
        return s < 0.5 ? A : B;
    }

    function setPair(a, b) {
        A = a;
        B = b;
        slider.value = 0;
        dir = 1;
    }

    root.querySelectorAll('[data-w]').forEach((btn) =>
        btn.addEventListener('click', () => {
            const w = +btn.dataset.w;
            setPair(current(), randomLoop(w));
            playing = true;
        })
    );
    root.querySelector('[data-act="another"]').addEventListener('click', () => {
        const cur = current();
        setPair(cur, randomLoop(windingOf(cur)));
        playing = true;
    });
    const mine = root.querySelector('[data-act="mine"]');
    mine.disabled = !shared.drawn;
    shared.listeners.push(() => { mine.disabled = false; });
    mine.addEventListener('click', () => {
        if (!shared.drawn) return;
        setPair(shared.drawn, randomLoop(windingOf(shared.drawn)));
        playing = true;
    });
    play.addEventListener('click', () => { playing = !playing; });
    slider.addEventListener('input', () => { playing = false; });

    let last = performance.now();
    function frame(now) {
        const dt = (now - last) / 1000;
        last = now;
        let s = +slider.value;
        if (playing) {
            s += dir * dt * 0.35;
            if (s >= 1) { s = 1; dir = -1; }
            if (s <= 0) { s = 0; dir = 1; }
            slider.value = s;
        }
        play.textContent = playing ? '❚❚' : '▶';
        drawSpace(g);
        strokeLoop(g, A, { hue: false, color: '#888', width: 1.5, alpha: 0.5 });
        strokeLoop(g, B, { hue: false, color: '#888', width: 1.5, alpha: 0.5 });
        const L = lerpLoop(A, B, s);
        const same = windingOf(A) === windingOf(B);
        strokeLoop(g, L, { hue: false, color: same ? ink.loop : ink.bad, width: 3.2 });
        const b = toXY(x0.th, x0.r);
        if (!same) {
            // the end of the deformed loop has come away from x0: it is no longer a loop
            const e = toXY(L.th[SAMPLES], L.r[SAMPLES]);
            g.strokeStyle = ink.bad;
            g.setLineDash([4, 4]);
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(e.x, e.y);
            g.lineTo(b.x, b.y);
            g.stroke();
            g.setLineDash([]);
            dot(g, e, ink.bad, 5);
        }
        dot(g, b, ink.base, 7);
        label(g, 'x₀', b.x + 16, b.y - 14, 17);
        out.textContent = same
            ? `H(s, ·) at s = ${s.toFixed(2)}   ·   class [γ] = ${windingOf(A)}`
            : `s = ${s.toFixed(2)}   ·   from class ${windingOf(A)} to class ${windingOf(B)}: the end leaves x₀`;
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}
