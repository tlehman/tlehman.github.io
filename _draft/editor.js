// Local WYSIWYG editor for draft pages (see .claude/skills/draft/). Loaded
// only with ?edit on localhost, by the page itself:
//
//     if (EDIT) import('/_draft/editor.js').then((m) => m.startEditor({ defs }));
//
// Every element marked
//     <!--copy:ID--><TAG class="copy" data-copy="ID" data-placeholder="hint">…</TAG><!--/copy:ID-->
// becomes editable. Saving (⌘S, or 5 s after you stop typing) POSTs the
// changed blocks to _draft/draft.py, which rewrites those regions of this
// page's index.html. `defs` (optional) fills the "definition…" menu:
// [{ name, href, lean? }].

const INLINE = new Set(['EM', 'STRONG', 'A', 'CODE', 'SUB', 'SUP', 'BR']);
const BLOCK = new Set(['P', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'H3']);
const RENAME = { B: 'STRONG', I: 'EM', DIV: 'P' };

export function startEditor({ defs = [] } = {}) {
    const DEFS = defs;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/_draft/editor.css';
    document.head.appendChild(css);
    document.body.classList.add('editing');
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const blocks = [...document.querySelectorAll('[data-copy]')];
    const saved = new Map(blocks.map((b) => [b.dataset.copy, clean(b)]));
    let focused = null;

    const bar = document.createElement('div');
    bar.className = 'edit-bar';
    bar.innerHTML = `
        <button data-cmd="bold" title="Bold (⌘B)"><b>B</b></button>
        <button data-cmd="italic" title="Italic (⌘I)"><i>I</i></button>
        <button data-wrap="code" title="Code"><code>{}</code></button>
        <button data-wrap="sub" title="Subscript">x₁</button>
        <button data-wrap="sup" title="Superscript">x¹</button>
        <button data-cmd="insertUnorderedList" title="List">• list</button>
        <button data-act="link" title="Add or edit link (⌘K)">link</button>
        <button data-act="unlink" title="Remove link (⌘⇧K)">unlink</button>
        <select data-act="def" title="Link a definition"${DEFS.length ? '' : ' hidden'}>
            <option value="">definition…</option>
            ${DEFS.map((d, k) => `<option value="${k}">${d.name}</option>`).join('')}
        </select>
        <button data-tex="inline" title="Inline TeX \\( \\)">\\(x\\)</button>
        <button data-tex="display" title="Display TeX \\[ \\]">\\[x\\]</button>
        <button data-act="clear" title="Remove formatting and links from the selection (⌘\\)">clear</button>
        <span class="linkbox" hidden>
            <input type="url" placeholder="https://…  (empty removes the link)" />
            <button data-act="apply-link">apply</button>
        </span>
        <span class="sep"></span>
        <a href="./" target="_blank" title="Open the page without the editor">preview ↗</a>
        <button data-act="save" class="save" title="Saves 5 s after you stop typing; ⌘S saves now">Save</button>
        <span class="status"></span>`;
    document.body.appendChild(bar);
    const status = bar.querySelector('.status');

    const preview = document.createElement('div');
    preview.className = 'edit-preview';
    preview.hidden = true;
    document.body.appendChild(preview);

    for (const b of blocks) {
        b.contentEditable = 'true';
        b.spellcheck = true;
        b.addEventListener('focus', () => { focused = b; showPreview(b); });
        b.addEventListener('input', () => {
            b.classList.toggle('blank', b.textContent.trim() === '');
            if (b.dataset.copy === 'title') document.title = b.textContent.trim() || 'Untitled';
            showPreview(b);
            markDirty();
        });
        b.addEventListener('paste', (e) => {
            e.preventDefault();
            const text = e.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, text);
        });
        b.addEventListener('keydown', (e) => {
            // headings and captions are one line
            if (e.key === 'Enter' && /^(H1|H2|FIGCAPTION)$/.test(b.tagName)) e.preventDefault();
        });
    }

    // keep the selection when clicking toolbar buttons
    bar.addEventListener('mousedown', (e) => {
        if (e.target.closest('button')) e.preventDefault();
    });

    bar.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn || !focused) {
            if (btn?.dataset.act === 'save') save();
            return;
        }
        if (btn.dataset.cmd) document.execCommand(btn.dataset.cmd);
        if (btn.dataset.wrap) wrap(btn.dataset.wrap);
        if (btn.dataset.tex) tex(btn.dataset.tex);
        if (btn.dataset.act === 'link') return openLink();
        if (btn.dataset.act === 'apply-link') return applyLink();
        if (btn.dataset.act === 'unlink') unlink();
        if (btn.dataset.act === 'clear') clearFormat();
        if (btn.dataset.act === 'save') save();
        focused.dispatchEvent(new Event('input'));
    });

    bar.querySelector('[data-act="def"]').addEventListener('change', (e) => {
        const d = DEFS[e.target.value];
        e.target.value = '';
        if (!d || !focused) return;
        focused.focus();
        restore();
        const text = selectionText() || d.name;
        document.execCommand('insertHTML', false,
            `<a class="def" href="${escAttr(d.href)}"${d.lean ? ` title="Mathlib: ${escAttr(d.lean)}"` : ''}>${escHTML(text)}</a>`);
        focused.dispatchEvent(new Event('input'));
    });

    // the <select> steals focus; remember the range so the def lands where it should
    let lastRange = null;
    document.addEventListener('selectionchange', () => {
        const s = getSelection();
        if (s.rangeCount && focused && focused.contains(s.anchorNode)) {
            lastRange = s.getRangeAt(0).cloneRange();
            const a = linkAtSelection();
            status.textContent = a ? `→ ${a.getAttribute('href')}` : (dirty ? 'unsaved' : 'editing');
        }
    });
    function restore() {
        if (!lastRange) return;
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(lastRange);
    }

    function selectionText() {
        return getSelection().toString();
    }

    function wrap(tag) {
        const t = selectionText();
        if (!t) return;
        document.execCommand('insertHTML', false, `<${tag}>${escHTML(t)}</${tag}>`);
    }

    function tex(kind) {
        const t = selectionText() || ' ';
        const [l, r] = kind === 'inline' ? ['\\(', '\\)'] : ['\\[', '\\]'];
        document.execCommand('insertText', false, `${l}${t}${r}`);
    }

    // ---- links: ⌘K opens a small box in the toolbar; on an existing link it
    // edits the href, and an empty href removes the link

    const box = bar.querySelector('.linkbox');
    const input = box.querySelector('input');
    let linkRange = null, linkTarget = null;

    function linkAtSelection() {
        const s = getSelection();
        if (!s.rangeCount || !focused) return null;
        let n = s.anchorNode;
        if (n && n.nodeType === Node.TEXT_NODE) n = n.parentElement;
        const a = n?.closest?.('a');
        return a && focused.contains(a) ? a : null;
    }

    function select(range) {
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(range);
    }

    function openLink() {
        if (!focused) return;
        const s = getSelection();
        if (!s.rangeCount) return;
        linkRange = s.getRangeAt(0).cloneRange();
        linkTarget = linkAtSelection();
        input.value = linkTarget ? linkTarget.getAttribute('href') : '';
        box.hidden = false;
        input.focus();
        input.select();
    }

    function closeLink() {
        box.hidden = true;
        if (focused && linkRange) { focused.focus(); select(linkRange); }
    }

    function applyLink() {
        const href = input.value.trim();
        closeLink();
        if (!focused) return;
        if (linkTarget) {
            if (!href) {
                removeLink(linkTarget);
            } else {
                if (linkTarget.getAttribute('href') !== href) {
                    linkTarget.setAttribute('href', href);
                    linkTarget.classList.remove('def');
                    linkTarget.removeAttribute('title');
                }
            }
        } else if (href) {
            const t = selectionText() || href;
            document.execCommand('insertHTML', false, `<a href="${escAttr(href)}">${escHTML(t)}</a>`);
        }
        focused.dispatchEvent(new Event('input'));
    }

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applyLink(); }
        if (e.key === 'Escape') { e.preventDefault(); closeLink(); }
    });

    function removeLink(a) {
        const r = document.createRange();
        r.selectNodeContents(a);
        select(r);
        document.execCommand('unlink');
        if (a.isConnected && focused.contains(a)) a.replaceWith(...a.childNodes); // fallback
    }

    function unlink() {
        const a = linkAtSelection();
        if (a) removeLink(a);
        else document.execCommand('unlink'); // every link the selection touches
    }

    // Strip formatting from the selection: bold, italic, code, sub/sup and
    // links all become plain text. With just a caret, strip the innermost
    // formatted element around it.
    function clearFormat() {
        const s = getSelection();
        if (!s.rangeCount || !focused) return;
        if (s.isCollapsed) {
            let n = s.anchorNode;
            if (n.nodeType === Node.TEXT_NODE) n = n.parentElement;
            const el = n.closest('a, em, strong, b, i, u, s, code, sub, sup, span, font');
            if (!el || el === focused || !focused.contains(el)) return;
            const r = document.createRange();
            r.selectNode(el);
            select(r);
        }
        document.execCommand('insertText', false, s.toString());
    }

    function showPreview(b) {
        const html = clean(b);
        if (!/\\\(|\\\[|\$\$/.test(html)) { preview.hidden = true; return; }
        preview.innerHTML = html;
        renderMathInElement(preview, { throwOnError: false });
        const r = b.getBoundingClientRect();
        preview.style.top = `${window.scrollY + r.bottom + 6}px`;
        preview.style.left = `${window.scrollX + r.left}px`;
        preview.style.width = `${r.width}px`;
        preview.hidden = false;
    }

    // autosave: write index.html once typing has paused for 5 s
    const AUTOSAVE_MS = 5000;
    let dirty = false;
    let timer = null;
    function markDirty() {
        dirty = blocks.some((b) => clean(b) !== saved.get(b.dataset.copy));
        status.textContent = dirty ? 'unsaved' : 'saved';
        bar.classList.toggle('dirty', dirty);
        clearTimeout(timer);
        if (dirty) timer = setTimeout(save, AUTOSAVE_MS);
    }

    let saving = null;
    async function save() {
        clearTimeout(timer);
        if (saving) await saving; // one write at a time, in order
        saving = doSave();
        try { await saving; } finally { saving = null; }
    }

    async function doSave() {
        const payload = {};
        for (const b of blocks) {
            const html = clean(b);
            if (html !== saved.get(b.dataset.copy)) payload[b.dataset.copy] = html;
        }
        if (!Object.keys(payload).length) { status.textContent = 'nothing to save'; return; }
        status.textContent = 'saving…';
        try {
            const res = await fetch('/__draft/save', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ path: location.pathname, blocks: payload }),
            });
            const out = await res.json();
            if (!res.ok) throw new Error(out.error || res.status);
            for (const id of out.saved) saved.set(id, payload[id]);
            markDirty(); // re-arms the timer if you kept typing while it saved
            status.textContent = out.missing.length ? `saved; not found in file: ${out.missing.join(', ')}` : `saved ${out.saved.length}`;
        } catch (err) {
            status.textContent = `save failed: ${err.message} (will retry)`;
            timer = setTimeout(save, AUTOSAVE_MS);
        }
    }

    addEventListener('keydown', (e) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.key === 's') { e.preventDefault(); save(); }
        const key = e.key.toLowerCase();
        if (mod && key === 'k' && focused && !e.shiftKey) { e.preventDefault(); openLink(); }
        if (mod && key === 'k' && focused && e.shiftKey) { e.preventDefault(); unlink(); focused.dispatchEvent(new Event('input')); }
        if (mod && e.key === '\\' && focused) { e.preventDefault(); clearFormat(); focused.dispatchEvent(new Event('input')); }
    });
    addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
    status.textContent = 'editing';
}

// ------------------------------------------------------------ sanitizing

// The block's HTML reduced to a small vocabulary, so what lands in
// index.html is plain, readable markup.
export function clean(el) {
    const oneLine = /^(H1|H2|FIGCAPTION)$/.test(el.tagName);
    const out = document.createElement('div');
    for (const child of el.childNodes) append(out, child, oneLine);
    // a lone empty paragraph or stray <br> means the block is empty
    let html = out.innerHTML.replace(/&nbsp;/g, ' ').trim();
    if (out.textContent.trim() === '') html = '';
    return html;
}

function append(parent, node, oneLine) {
    if (node.nodeType === Node.TEXT_NODE) {
        parent.appendChild(document.createTextNode(node.nodeValue));
        return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    let tag = RENAME[node.tagName] || node.tagName;
    const keep = INLINE.has(tag) || (!oneLine && BLOCK.has(tag));
    if (!keep) {
        // unwrap: keep the children (SPAN, FONT, stray block tags in headings, ...)
        for (const c of node.childNodes) append(parent, c, oneLine);
        if (oneLine && BLOCK.has(tag)) parent.appendChild(document.createTextNode(' '));
        return;
    }
    const el = document.createElement(tag);
    if (tag === 'A') {
        const href = node.getAttribute('href') || '';
        if (/^(https?:|\/|#|\.)/.test(href)) el.setAttribute('href', href);
        if (node.classList.contains('def')) el.className = 'def';
        if (node.title) el.title = node.title;
    }
    for (const c of node.childNodes) append(el, c, oneLine);
    if (tag === 'P' && !el.textContent.trim() && !el.querySelector('br')) return;
    parent.appendChild(el);
}

const escHTML = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const escAttr = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
