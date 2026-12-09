// Definitions used on the page, each linked to its Lean/Mathlib phrasing.
// The Mathlib Phrasebook is preferred; it has no homotopy chapter yet, so the
// homotopy-specific terms link to the Mathlib API docs for the declaration.
// `terms` are matched case-insensitively (an optional trailing "s" too) when
// the page auto-links the first use of each definition in your copy.

const PB = 'https://leanprover-community.github.io/mathlib-phrasebook/';
const DOCS = 'https://leanprover-community.github.io/mathlib4_docs/';

export const DEFS = [
    {
        name: 'topological space',
        terms: ['topological space', 'topology'],
        href: PB + 'Topological-spaces/Basic-language/',
        lean: 'TopologicalSpace X',
        source: 'Phrasebook',
    },
    {
        name: 'continuous map',
        terms: ['continuous map', 'continuous function', 'continuous'],
        href: PB + 'Topological-spaces/Continuous-maps/',
        lean: 'Continuous f, C(X, Y)',
        source: 'Phrasebook',
    },
    {
        name: 'path-connected',
        terms: ['path-connected', 'path connected', 'connected', 'compact', 'Hausdorff'],
        href: PB + 'Topological-spaces/Properties-of-Topological-Spaces/',
        lean: 'PathConnectedSpace X',
        source: 'Phrasebook',
    },
    {
        name: 'group',
        terms: ['group'],
        href: PB + 'Groups/',
        lean: 'Group G',
        source: 'Phrasebook',
    },
    {
        name: 'covering space',
        terms: ['covering space', 'covering map', 'universal cover'],
        href: PB + 'Covering-spaces/',
        lean: 'IsCoveringMap p',
        source: 'Phrasebook',
    },
    {
        name: 'H-space',
        terms: ['H-space'],
        href: PB + 'H-spaces/',
        lean: 'HSpace X',
        source: 'Phrasebook',
    },
    {
        name: 'path',
        terms: ['path'],
        href: DOCS + 'Mathlib/Topology/Path.html#Path',
        lean: 'Path x y',
        source: 'Mathlib docs',
    },
    {
        name: 'loop',
        terms: ['loop', 'self-loop'],
        href: DOCS + 'Mathlib/Topology/Path.html#Path',
        lean: 'Path x₀ x₀',
        source: 'Mathlib docs',
    },
    {
        name: 'homotopy',
        terms: ['homotopy', 'homotopies'],
        href: DOCS + 'Mathlib/Topology/Homotopy/Basic.html#ContinuousMap.Homotopy',
        lean: 'ContinuousMap.Homotopy f g',
        source: 'Mathlib docs',
    },
    {
        name: 'homotopic paths',
        terms: ['homotopic'],
        href: DOCS + 'Mathlib/Topology/Homotopy/Path.html#Path.Homotopic',
        lean: 'Path.Homotopic p q',
        source: 'Mathlib docs',
    },
    {
        name: 'equivalence class of paths',
        terms: ['equivalence class', 'homotopy class'],
        href: DOCS + 'Mathlib/Topology/Homotopy/Path.html#Path.Homotopic.Quotient',
        lean: 'Path.Homotopic.Quotient x y',
        source: 'Mathlib docs',
    },
    {
        name: 'fundamental group',
        terms: ['fundamental group'],
        href: DOCS + 'Mathlib/AlgebraicTopology/FundamentalGroupoid/FundamentalGroup.html#FundamentalGroup',
        lean: 'FundamentalGroup X x₀',
        source: 'Mathlib docs',
    },
    {
        name: 'homotopy group',
        terms: ['homotopy group'],
        href: DOCS + 'Mathlib/Topology/Homotopy/HomotopyGroup.html#HomotopyGroup',
        lean: 'π_ n X x',
        source: 'Mathlib docs',
    },
    {
        name: 'contractible',
        terms: ['contractible'],
        href: DOCS + 'Mathlib/Topology/Homotopy/Contractible.html#ContractibleSpace',
        lean: 'ContractibleSpace X',
        source: 'Mathlib docs',
    },
    {
        name: 'homotopy equivalence',
        terms: ['homotopy equivalence', 'homotopy equivalent'],
        href: DOCS + 'Mathlib/Topology/Homotopy/Equiv.html#ContinuousMap.HomotopyEquiv',
        lean: 'X ≃ₕ Y',
        source: 'Mathlib docs',
    },
    {
        name: 'sphere',
        terms: ['sphere'],
        href: DOCS + 'Mathlib/Topology/MetricSpace/Pseudo/Defs.html#Metric.sphere',
        lean: 'Metric.sphere (0 : EuclideanSpace ℝ (Fin (n+1))) 1',
        source: 'Mathlib docs',
    },
    {
        name: 'circle',
        terms: ['circle'],
        href: DOCS + 'Mathlib/Analysis/Complex/Circle.html#Circle',
        lean: 'Circle',
        source: 'Mathlib docs',
    },
    {
        name: 'torus',
        terms: ['torus'],
        href: DOCS + 'Mathlib/Topology/Instances/AddCircle/Defs.html#AddCircle',
        lean: 'AddCircle (1 : ℝ) × AddCircle (1 : ℝ)',
        source: 'Mathlib docs',
    },
];

export function defLink(name, text) {
    const d = DEFS.find((d) => d.name === name);
    if (!d) return text ?? name;
    return `<a class="def" href="${d.href}" title="Mathlib: ${d.lean}">${text ?? name}</a>`;
}

// Link the first use of each definition inside the given elements. Skips text
// already in links, code, or TeX delimiters. Longest phrases win.
export function autoLink(elements) {
    const entries = DEFS.flatMap((d) => d.terms.map((t) => ({ t, d })))
        .sort((a, b) => b.t.length - a.t.length);
    const done = new Set();
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const el of elements) {
        for (const { t, d } of entries) {
            if (done.has(d.name)) continue;
            const re = new RegExp(`(^|[^\\w-])(${esc(t)}s?)(?![\\w-])`, 'i');
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
                acceptNode(n) {
                    if (n.parentElement.closest('a, code, pre, .katex')) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                },
            });
            let node;
            while ((node = walker.nextNode())) {
                const text = node.nodeValue;
                const m = re.exec(stripMath(text));
                if (!m) continue;
                const start = m.index + m[1].length;
                const a = document.createElement('a');
                a.className = 'def';
                a.href = d.href;
                a.title = `Mathlib: ${d.lean}`;
                a.textContent = text.slice(start, start + m[2].length);
                const after = node.splitText(start);
                after.nodeValue = after.nodeValue.slice(m[2].length);
                node.parentNode.insertBefore(a, after);
                done.add(d.name);
                break;
            }
        }
    }
}

// Blank out \( ... \) and \[ ... \] spans (same length) so terms inside TeX
// are never matched, while indices still line up with the original text.
function stripMath(s) {
    return s.replace(/\\\(.*?\\\)|\\\[.*?\\\]|\$\$.*?\$\$/gs, (m) => ' '.repeat(m.length));
}

export function renderGlossary(ul) {
    ul.innerHTML = DEFS.map((d) =>
        `<li><a href="${d.href}">${d.name}</a> <code>${d.lean}</code> <span class="src">${d.source}</span></li>`
    ).join('');
}
