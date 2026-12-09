// Small pictures for the hover card in the table of homotopy groups.
// One animation at a time; renderMini(null) stops it.

let stop = null;
let hopf = null; // { renderer, scene, camera, group } reused between cards

export function renderMini(host, kind, cell) {
    if (stop) { stop(); stop = null; }
    if (!host || !kind) return;
    if (kind === 'hopf') return hopfMini(host);
    const c = document.createElement('canvas');
    const W = 300, H = 130;
    const dpr = devicePixelRatio || 1;
    c.width = W * dpr;
    c.height = H * dpr;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    host.appendChild(c);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const draw = { winding: winding(cell), contract, framed }[kind];
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
        g.clearRect(0, 0, W, H);
        g.fillStyle = '#fff';
        g.fillRect(0, 0, W, H);
        draw(g, ((now - t0) / 1000) % 1e6, W, H);
        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    stop = () => cancelAnimationFrame(raf);
}

function ring(g, x, y, r) {
    g.strokeStyle = '#999';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.stroke();
}

function dot(g, x, y, col, r = 4) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
}

function label(g, s, x, y) {
    g.fillStyle = '#444';
    g.font = '13px "Computer Modern Serif", serif';
    g.textAlign = 'center';
    g.fillText(s, x, y);
}

// A degree-d map of the circle: one trip around on the left, d on the right.
function winding({ k, n }) {
    const degs = [1, 2, 3, -1, 0];
    return (g, t, W, H) => {
        const cycle = 4;
        const d = degs[Math.floor(t / cycle) % degs.length];
        const s = (t % cycle) / cycle;
        const L = { x: 70, y: 62 }, R = { x: 230, y: 62 }, r = 40;
        ring(g, L.x, L.y, r);
        ring(g, R.x, R.y, r);
        g.lineWidth = 3;
        g.strokeStyle = '#c0392b';
        g.beginPath();
        g.arc(L.x, L.y, r, 0, 2 * Math.PI * s);
        g.stroke();
        // image trail: d windings, drawn as a slowly widening spiral so overlaps show
        g.beginPath();
        const steps = 200;
        for (let k = 0; k <= steps * s; k++) {
            const u = k / steps;
            const a = 2 * Math.PI * d * u;
            const rr = r - 10 + 14 * u;
            const x = R.x + rr * Math.cos(a), y = R.y + rr * Math.sin(a);
            k ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
        dot(g, L.x + r * Math.cos(2 * Math.PI * s), L.y + r * Math.sin(2 * Math.PI * s), '#222');
        const a = 2 * Math.PI * d * s, rr = r - 10 + 14 * s;
        dot(g, R.x + rr * Math.cos(a), R.y + rr * Math.sin(a), '#222');
        g.strokeStyle = '#bbb';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(118, 62); g.lineTo(178, 62); g.lineTo(172, 58); g.moveTo(178, 62); g.lineTo(172, 66);
        g.stroke();
        label(g, `degree ${d}`, 148, 50);
        label(g, n === 1 ? 'S¹ → S¹' : `a 1-dimensional slice of Sⁿ → Sⁿ`, 150, 122);
    };
}

// A loop that misses a point slides off to a constant.
function contract(g, t, W, H) {
    const cx = 150, cy = 62, R = 50;
    ring(g, cx, cy, R);
    const s = 0.5 - 0.5 * Math.cos(t * 1.4);
    const bx = cx - 22, by = cy + 12;
    g.strokeStyle = '#2471a3';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let k = 0; k <= 120; k++) {
        const u = (k / 120) * 2 * Math.PI;
        const rr = (1 - s) * (34 + 8 * Math.sin(3 * u));
        const x = bx + rr * (Math.cos(u) - 1) * 0.9 + 30 * (1 - s) * Math.sin(u) ** 2;
        const y = by + rr * Math.sin(u) * 0.8;
        k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    dot(g, bx, by, '#222');
    g.strokeStyle = '#c0392b';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx + 34, cy - 28, 4, 0, 2 * Math.PI);
    g.stroke();
    label(g, 'a missed point', cx + 92, cy - 24);
    label(g, 'everything else is ℝⁿ: shrink', cx, 124);
}

// The circle with its Lie-group framing: the normal turns once going around.
function framed(g, t) {
    const cx = 150, cy = 60, R = 42;
    ring(g, cx, cy, R);
    const N = 24;
    for (let k = 0; k < N; k++) {
        const u = (k / N) * 2 * Math.PI;
        const x = cx + R * Math.cos(u), y = cy + R * Math.sin(u);
        const nx = Math.cos(u), ny = Math.sin(u);
        // rotate the outward normal in the (normal, out-of-plane) plane by angle u;
        // the out-of-plane part is drawn foreshortened
        const tw = u + t * 0.6;
        const ax = nx * Math.cos(tw), ay = ny * Math.cos(tw) - 0.6 * Math.sin(tw);
        g.strokeStyle = `hsl(${(k / N) * 360}, 60%, 45%)`;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 16 * ax, y + 16 * ay);
        g.stroke();
    }
    label(g, 'framing turns once around: η', cx, 124);
}

// Hopf fibration: fibers over a few circles of latitude on S², pushed into R³
// by stereographic projection. Every two fibers link once.
async function hopfMini(host) {
    const THREE = await import('three');
    if (!hopf) {
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(devicePixelRatio || 1);
        renderer.setSize(300, 220);
        renderer.setClearColor(0xffffff);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 300 / 220, 0.1, 100);
        camera.position.set(0, -6, 3.5);
        camera.lookAt(0, 0, 0);
        scene.add(new THREE.AmbientLight(0xffffff, 0.7));
        const light = new THREE.DirectionalLight(0xffffff, 1.6);
        light.position.set(3, -4, 6);
        scene.add(light);
        const group = new THREE.Group();
        const lats = [0.35, 0.8, 1.25];
        lats.forEach((theta, li) => {
            const count = 9;
            for (let j = 0; j < count; j++) {
                const phi = (j / count) * 2 * Math.PI;
                const pts = [];
                for (let k = 0; k <= 160; k++) {
                    const psi = (k / 160) * 2 * Math.PI;
                    // (z1, z2) = (cos(θ/2) e^{iψ}, sin(θ/2) e^{i(ψ+φ)}) lies over one point of S²
                    const a = Math.cos(theta / 2), b = Math.sin(theta / 2);
                    const x1 = a * Math.cos(psi), y1 = a * Math.sin(psi);
                    const x2 = b * Math.cos(psi + phi), y2 = b * Math.sin(psi + phi);
                    const d = 1 - y2 + 1e-3;
                    pts.push(new THREE.Vector3(x1 / d, y1 / d, x2 / d));
                }
                const curve = new THREE.CatmullRomCurve3(pts, true);
                const geo = new THREE.TubeGeometry(curve, 160, 0.035, 6, true);
                const col = new THREE.Color().setHSL(j / count, 0.65, 0.35 + 0.12 * li);
                group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })));
            }
        });
        group.scale.setScalar(0.85);
        scene.add(group);
        hopf = { renderer, scene, camera, group };
    }
    if (!host.isConnected) return;
    host.appendChild(hopf.renderer.domElement);
    let raf;
    const tick = () => {
        hopf.group.rotation.z += 0.004;
        hopf.renderer.render(hopf.scene, hopf.camera);
        raf = requestAnimationFrame(tick);
    };
    tick();
    stop = () => cancelAnimationFrame(raf);
}
