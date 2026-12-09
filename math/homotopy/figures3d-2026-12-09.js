// three.js figures: based homotopies of loops on the 2-sphere and the 2-torus.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function stage(root) {
    const box = root.querySelector('.three-container');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(devicePixelRatio || 1);
    renderer.setClearColor(0xffffff);
    box.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1.6, 0.1, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enableZoom = false;
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 5, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-5, -2, -4);
    scene.add(fill);
    const resize = () => {
        const w = box.clientWidth;
        const h = Math.round(w / 1.6);
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(box);
    resize();
    let visible = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(box);
    return { renderer, scene, camera, controls, isVisible: () => visible };
}

// a tube along points, replacing the previous one in `holder`
function setTube(holder, pts, radius, color) {
    const old = holder.children[0];
    if (old) { holder.remove(old); old.geometry.dispose(); }
    const curve = new THREE.CatmullRomCurve3(pts, false);
    const geo = new THREE.TubeGeometry(curve, pts.length, radius, 8, false);
    holder.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.4 })));
}

function ball(r, color) {
    return new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshStandardMaterial({ color }));
}

function animator(root, update) {
    const slider = root.querySelector('input[type=range]');
    const play = root.querySelector('[data-act="play"]');
    let playing = true, dir = 1, last = performance.now();
    play.addEventListener('click', () => { playing = !playing; });
    slider.addEventListener('input', () => { playing = false; });
    return {
        restart() { slider.value = 0; dir = 1; playing = true; },
        step(now) {
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            let s = +slider.value;
            if (playing) {
                s += dir * dt * 0.3;
                if (s >= 1) { s = 1; dir = -1; }
                if (s <= 0) { s = 0; dir = 1; }
                slider.value = s;
            }
            play.textContent = playing ? '❚❚' : '▶';
            update(s);
        },
    };
}

const N = 260;

// ------------------------------------------------------------ the 2-sphere

export function sphereFigure(root) {
    const { renderer, scene, camera, controls, isVisible } = stage(root);
    const out = root.querySelector('.readout');
    camera.position.set(0.6, 1.2, 3.6);
    controls.target.set(0, 0, 0);

    const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(1, 64, 48),
        new THREE.MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.85 })
    );
    scene.add(sphere);
    const grid = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.SphereGeometry(1.001, 24, 12)),
        new THREE.LineBasicMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.45 })
    );
    scene.add(grid);

    const p = new THREE.Vector3(0.25, 0.75, 0.6).normalize();
    const base = ball(0.045, 0x111111);
    base.position.copy(p).multiplyScalar(1.01);
    scene.add(base);
    const anti = new THREE.Mesh(
        new THREE.TorusGeometry(0.06, 0.012, 8, 32),
        new THREE.MeshStandardMaterial({ color: 0xc0392b })
    );
    anti.position.copy(p).multiplyScalar(-1.01);
    anti.lookAt(p.clone().multiplyScalar(-3));
    scene.add(anti);
    const missToggle = root.querySelector('[data-act="miss"]');
    missToggle.addEventListener('change', () => { anti.visible = missToggle.checked; });
    anti.visible = missToggle.checked;

    const holder = new THREE.Group();
    scene.add(holder);

    // the loop, stored as (distance from p, unit tangent direction at p)
    let logs = [];

    function newLoop() {
        const e = randomTangent(p);
        const rho = (0.22 + 0.24 * Math.random()) * Math.PI; // angular radius of the circle
        const c = p.clone().multiplyScalar(Math.cos(rho)).addScaledVector(e, Math.sin(rho));
        const e1 = p.clone().addScaledVector(c, -p.dot(c)).normalize();
        const e2 = new THREE.Vector3().crossVectors(c, e1);
        const amps = [1, 2, 3, 5].map(() => (Math.random() - 0.5) * 0.18);
        logs = [];
        for (let k = 0; k <= N; k++) {
            const t = k / N;
            let r = rho;
            amps.forEach((a, j) => { r += a * Math.sin((j + 1) * Math.PI * t); });
            const a = 2 * Math.PI * t;
            const q = c.clone().multiplyScalar(Math.cos(r))
                .addScaledVector(e1, Math.sin(r) * Math.cos(a))
                .addScaledVector(e2, Math.sin(r) * Math.sin(a))
                .normalize();
            const d = Math.acos(THREE.MathUtils.clamp(p.dot(q), -1, 1));
            const u = q.clone().addScaledVector(p, -p.dot(q));
            logs.push({ d, u: u.lengthSq() > 1e-12 ? u.normalize() : e.clone() });
        }
        anim.restart();
    }

    let lastS = -1;
    const anim = animator(root, (s) => {
        if (s === lastS) return;
        lastS = s;
        const pts = logs.map(({ d, u }) => {
            const dd = (1 - s) * d;
            return p.clone().multiplyScalar(Math.cos(dd)).addScaledVector(u, Math.sin(dd)).multiplyScalar(1.012);
        });
        setTube(holder, pts, 0.018, 0x2471a3);
        const reach = Math.max(...logs.map((l) => l.d)) * (1 - s);
        out.textContent = `s = ${s.toFixed(2)}   ·   farthest point of the loop from x₀: ${(reach / Math.PI).toFixed(2)}π`;
    });

    root.querySelector('[data-act="new"]').addEventListener('click', () => { newLoop(); lastS = -1; });
    newLoop();

    renderer.setAnimationLoop((now) => {
        if (!isVisible()) return;
        anim.step(now);
        controls.update();
        renderer.render(scene, camera);
    });
}

function randomTangent(p) {
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    return v.addScaledVector(p, -v.dot(p)).normalize();
}

// ------------------------------------------------------------ the 2-torus

export function torusFigure(root) {
    const { renderer, scene, camera, controls, isVisible } = stage(root);
    const out = root.querySelector('.readout');
    const cover = root.querySelector('canvas.cover');
    const g = cover.getContext('2d');
    const dpr = devicePixelRatio || 1;
    const CW = 260, CH = 260;
    cover.width = CW * dpr;
    cover.height = CH * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    camera.position.set(0, -3.4, 3.2);
    controls.target.set(0, 0, 0);
    const R = 1.25, r = 0.5;
    const torus = new THREE.Mesh(
        new THREE.TorusGeometry(R, r, 48, 128),
        new THREE.MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.85 })
    );
    scene.add(torus);
    const wire = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.TorusGeometry(R, r * 1.002, 12, 36)),
        new THREE.LineBasicMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.4 })
    );
    scene.add(wire);
    const at = (u, v, lift = 1.03) => new THREE.Vector3(
        (R + r * lift * Math.cos(v)) * Math.cos(u),
        (R + r * lift * Math.cos(v)) * Math.sin(u),
        r * lift * Math.sin(v)
    );
    const base = ball(0.05, 0x111111);
    base.position.copy(at(0, 0, 1.04));
    scene.add(base);
    const holder = new THREE.Group();
    scene.add(holder);

    let a = 1, b = 1;
    let A, B, mode = 'straighten';
    const TAU = 2 * Math.PI;

    function wiggly(a, b) {
        const cs = [1, 2, 3].map(() => [(Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2]);
        return Array.from({ length: N + 1 }, (_, k) => {
            const t = k / N;
            let du = 0, dv = 0;
            cs.forEach(([x, y], j) => { du += x * Math.sin((j + 1) * Math.PI * t); dv += y * Math.sin((j + 1) * Math.PI * t); });
            return [TAU * a * t + du, TAU * b * t + dv];
        });
    }
    const straight = (a, b) => Array.from({ length: N + 1 }, (_, k) => [TAU * a * k / N, TAU * b * k / N]);
    const concat = (p, q) => Array.from({ length: N + 1 }, (_, k) => {
        const t = k / N;
        return t <= 0.5 ? [TAU * p[0] * 2 * t, TAU * p[1] * 2 * t]
            : [TAU * (p[0] + q[0] * (2 * t - 1)), TAU * (p[1] + q[1] * (2 * t - 1))];
    });

    function set(m) {
        mode = m;
        if (m === 'straighten') { A = wiggly(a, b); B = straight(a, b); }
        if (m === 'commute') { A = concat([1, 0], [0, 1]); B = concat([0, 1], [1, 0]); }
        if (m === 'mismatch') { A = straight(1, 0); B = straight(0, 1); }
        root.querySelector('.ab').textContent = `(${a}, ${b})`;
        anim.restart();
        lastS = -1;
    }

    root.querySelectorAll('[data-d]').forEach((btn) => btn.addEventListener('click', () => {
        const [which, inc] = btn.dataset.d.split(':');
        if (which === 'a') a = Math.max(-3, Math.min(3, a + +inc));
        else b = Math.max(-3, Math.min(3, b + +inc));
        set('straighten');
    }));
    root.querySelector('[data-act="new"]').addEventListener('click', () => set('straighten'));
    root.querySelector('[data-act="commute"]').addEventListener('click', () => set('commute'));
    root.querySelector('[data-act="mismatch"]').addEventListener('click', () => set('mismatch'));

    function drawCover(L) {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, CW, CH);
        const all = [...A, ...B, [0, 0]];
        const xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
        const pad = 1.2;
        const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad;
        const y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
        const sc = Math.min(CW / (x1 - x0), CH / (y1 - y0));
        const X = (u) => (u - x0) * sc + (CW - (x1 - x0) * sc) / 2;
        const Y = (v) => CH - ((v - y0) * sc + (CH - (y1 - y0) * sc) / 2);
        // lattice of lifts of the base point, and the unit squares
        g.strokeStyle = '#e3e8ee';
        g.lineWidth = 1;
        for (let i = Math.floor(x0 / TAU); i <= Math.ceil(x1 / TAU); i++) {
            g.beginPath(); g.moveTo(X(i * TAU), 0); g.lineTo(X(i * TAU), CH); g.stroke();
        }
        for (let j = Math.floor(y0 / TAU); j <= Math.ceil(y1 / TAU); j++) {
            g.beginPath(); g.moveTo(0, Y(j * TAU)); g.lineTo(CW, Y(j * TAU)); g.stroke();
        }
        for (let i = Math.floor(x0 / TAU); i <= Math.ceil(x1 / TAU); i++)
            for (let j = Math.floor(y0 / TAU); j <= Math.ceil(y1 / TAU); j++) {
                g.fillStyle = '#999';
                g.beginPath(); g.arc(X(i * TAU), Y(j * TAU), 2.5, 0, TAU); g.fill();
            }
        const line = (P, col, w) => {
            g.strokeStyle = col; g.lineWidth = w;
            g.beginPath();
            P.forEach(([u, v], k) => (k ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
            g.stroke();
        };
        line(A, '#bbb', 1);
        line(B, '#bbb', 1);
        const ok = sameEnd();
        line(L, ok ? '#2471a3' : '#c0392b', 2.5);
        g.fillStyle = '#111';
        g.beginPath(); g.arc(X(0), Y(0), 4, 0, TAU); g.fill();
        g.fillStyle = '#555';
        g.font = '12px "Computer Modern Serif", serif';
        g.fillText('universal cover ℝ²', 8, 16);
    }

    const sameEnd = () => A[N][0] === B[N][0] && A[N][1] === B[N][1];

    let lastS = -1;
    const anim = animator(root, (s) => {
        if (s === lastS) return;
        lastS = s;
        const L = A.map(([u, v], k) => [(1 - s) * u + s * B[k][0], (1 - s) * v + s * B[k][1]]);
        const pts = L.map(([u, v]) => at(u, v));
        const ok = sameEnd();
        setTube(holder, pts, 0.028, ok ? 0x2471a3 : 0xc0392b);
        drawCover(L);
        const desc = {
            straighten: `class (${a}, ${b}): a wiggly loop straightening out`,
            commute: 'a·b (first around, then through) ≃ b·a',
            mismatch: '(1, 0) → (0, 1): the end leaves the base point',
        }[mode];
        out.textContent = `s = ${s.toFixed(2)}   ·   ${desc}`;
    });
    set('straighten');

    renderer.setAnimationLoop((now) => {
        if (!isVisible()) return;
        anim.step(now);
        controls.update();
        renderer.render(scene, camera);
    });
}
