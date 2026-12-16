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
//
// Pasting or dropping an image (PNG, JPEG, GIF, WebP) or a video (MP4,
// WebM) into a body block uploads it next to index.html as
// paste-<hash>.<ext> and inserts <img src="./paste-…"> or
// <video src="./paste-…" controls>. Click an image to give it alt text.
//
// Block quotes: the quote button (⌘⇧.) toggles the current paragraphs in
// and out of a <blockquote>; typing "> " at the start of a paragraph starts
// one, and Enter on an empty last line of a quote leaves it.

const INLINE = new Set(['EM', 'STRONG', 'A', 'CODE', 'SUB', 'SUP', 'BR', 'IMG']);
const ONE_LINE = /^(H1|H2|FIGCAPTION)$/;
const MEDIA = 'img, video';
// media this site serves: ./paste-….png next to the page, or /…
const LOCAL_SRC = (src) => /^(\.\/|\/)[\w./-]+$/.test(src) && !src.includes('..');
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
        <button data-act="quote" title="Block quote (⌘⇧.); or type &quot;&gt; &quot; at the start of a paragraph">❝ quote</button>
        <button data-act="link" title="Add or edit link (⌘K)">link</button>
        <button data-act="unlink" title="Remove link (⌘⇧K)">unlink</button>
        <select data-act="def" title="Link a definition"${DEFS.length ? '' : ' hidden'}>
            <option value="">definition…</option>
            ${DEFS.map((d, k) => `<option value="${k}">${d.name}</option>`).join('')}
        </select>
        <button data-tex="inline" title="Inline TeX \\( \\)">\\(x\\)</button>
        <button data-tex="display" title="Display TeX \\[ \\]">\\[x\\]</button>
        <button data-act="clear" title="Remove formatting and links from the selection (⌘\\)">clear</button>
        <span class="altbox" hidden>
            <input type="text" placeholder="alt text: what the image shows" />
            <button data-act="apply-alt">apply</button>
        </span>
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
        b.addEventListener('input', (e) => {
            if (e.inputType === 'insertText' && e.data === '`') backtickCode();
            if (e.inputType === 'insertText' && e.data === ' ') quoteMarker();
            b.classList.toggle('blank', b.textContent.trim() === '' && !b.querySelector(MEDIA));
            if (b.dataset.copy === 'title') document.title = b.textContent.trim() || 'Untitled';
            showPreview(b);
            markDirty();
        });
        b.addEventListener('paste', (e) => {
            e.preventDefault();
            const media = mediaFiles(e.clipboardData);
            if (media.length) return insertMedia(b, media);
            const text = e.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, text);
        });
        b.addEventListener('dragover', (e) => {
            if ([...e.dataTransfer.types].includes('Files')) e.preventDefault();
        });
        b.addEventListener('drop', (e) => {
            const media = mediaFiles(e.dataTransfer);
            if (!media.length) return;
            e.preventDefault();
            b.focus();
            const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY);
            const r = pos ? document.createRange() : document.caretRangeFromPoint?.(e.clientX, e.clientY);
            if (pos) r.setStart(pos.offsetNode, pos.offset);
            if (r && b.contains(r.startContainer)) { r.collapse(true); select(r); }
            insertMedia(b, media);
        });
        b.addEventListener('click', (e) => {
            if (e.target.tagName === 'IMG') openAlt(e.target);
        });
        b.addEventListener('keydown', (e) => {
            // headings and captions are one line
            if (e.key === 'Enter' && ONE_LINE.test(b.tagName)) e.preventDefault();
            if (e.key === 'Enter' && !e.shiftKey && leaveQuote()) e.preventDefault();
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
        if (btn.dataset.act === 'apply-alt') return applyAlt();
        if (btn.dataset.act === 'unlink') unlink();
        if (btn.dataset.act === 'clear') clearFormat();
        if (btn.dataset.act === 'quote') toggleQuote();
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

    // Markdown-style inline code: typing the closing backtick of `foo` turns
    // it into <code>foo</code>. A zero-width space after it puts the caret
    // outside the <code>, so what you type next is plain; clean() drops it.
    function backtickCode() {
        const s = getSelection();
        const node = s.anchorNode;
        if (!s.isCollapsed || node?.nodeType !== Node.TEXT_NODE) return;
        if (node.parentElement.closest('code')) return;
        const end = s.anchorOffset; // just after the closing backtick
        const open = node.data.lastIndexOf('`', end - 2);
        if (open < 0) return;
        const inner = node.data.slice(open + 1, end - 1);
        if (!inner.trim()) return;
        const r = document.createRange();
        r.setStart(node, open);
        r.setEnd(node, end);
        select(r);
        document.execCommand('insertHTML', false, `<code>${escHTML(inner)}</code>\u200B`);
    }

    // ---- block quotes

    function caretBlock() {
        // the paragraph-level element (direct child of a quote or the block)
        const s = getSelection();
        if (!s.rangeCount || !focused) return null;
        let n = s.anchorNode;
        if (n?.nodeType === Node.TEXT_NODE) n = n.parentElement;
        while (n && n !== focused && !(n.parentElement === focused || n.parentElement?.tagName === 'BLOCKQUOTE')) n = n.parentElement;
        return n && n !== focused ? n : null;
    }

    function quoteAround() {
        const s = getSelection();
        if (!s.rangeCount || !focused) return null;
        let n = s.anchorNode;
        if (n?.nodeType === Node.TEXT_NODE) n = n.parentElement;
        const q = n?.closest?.('blockquote');
        return q && focused.contains(q) ? q : null;
    }

    // every <blockquote> holds <p>s, so Enter inside it makes another <p>
    function normalizeQuote(q) {
        let p = null;
        for (const c of [...q.childNodes]) {
            if (c.nodeType === Node.ELEMENT_NODE && BLOCK.has(RENAME[c.tagName] || c.tagName)) { p = null; continue; }
            if (c.nodeName === 'BR') { c.remove(); p = null; continue; }
            if (!p) { p = document.createElement('p'); q.insertBefore(p, c); }
            p.appendChild(c);
        }
        if (!q.firstChild) q.appendChild(document.createElement('p')).appendChild(document.createElement('br'));
    }

    function caretInto(el, atEnd = false) {
        const r = document.createRange();
        r.selectNodeContents(el);
        r.collapse(!atEnd);
        select(r);
    }

    function toggleQuote() {
        if (!focused || ONE_LINE.test(focused.tagName)) return;
        const s = getSelection();
        const keep = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
        // moving nodes resets live ranges inside them, so remember plain values
        const at = keep && [keep.startContainer, keep.startOffset, keep.endContainer, keep.endOffset];
        const q = quoteAround();
        if (q) {
            q.replaceWith(...q.childNodes); // unquote: its paragraphs go back to the block
        } else {
            // wrap the paragraphs the selection touches
            const r = keep;
            const tops = [...focused.children].filter((c) => r && r.intersectsNode(c));
            if (!tops.length || focused.firstChild?.nodeType === Node.TEXT_NODE) {
                document.execCommand('formatBlock', false, 'blockquote');
                const nq = quoteAround();
                if (nq) normalizeQuote(nq);
            } else {
                const nq = document.createElement('blockquote');
                tops[0].before(nq);
                for (const t of tops) {
                    if (t.tagName === 'BLOCKQUOTE') nq.append(...t.childNodes), t.remove();
                    else nq.appendChild(t);
                }
                normalizeQuote(nq);
            }
        }
        if (at && focused.contains(at[0]) && focused.contains(at[2])) {
            const r = document.createRange();
            r.setStart(at[0], at[1]);
            r.setEnd(at[2], at[3]);
            select(r);
        }
    }

    // "> " typed at the very start of a paragraph turns it into a quote
    function quoteMarker() {
        const s = getSelection();
        if (!focused || !s.rangeCount || ONE_LINE.test(focused.tagName) || quoteAround()) return;
        // the first line typed into an empty block is bare text, not a <p>
        const blk = caretBlock() || focused;
        const r = document.createRange();
        r.selectNodeContents(blk);
        r.setEnd(s.anchorNode, s.anchorOffset);
        if (!/^>[\s\u00a0]$/.test(r.toString())) return;
        select(r);
        document.execCommand('delete');
        toggleQuote();
        const p = caretBlock();
        if (p && !p.textContent) caretInto(p);
    }

    // Enter on an empty last line of a quote moves that line out below it
    function leaveQuote() {
        const q = quoteAround();
        const blk = caretBlock();
        if (!q || !blk || blk.parentElement !== q || blk !== q.lastElementChild) return false;
        if (blk.textContent.replace(/\u200B/g, '').trim() || blk.querySelector(MEDIA)) return false;
        const p = document.createElement('p');
        p.appendChild(document.createElement('br'));
        q.after(p);
        blk.remove();
        if (!q.textContent.trim() && !q.querySelector(MEDIA)) q.remove();
        caretInto(p);
        focused.dispatchEvent(new Event('input'));
        return true;
    }

    function tex(kind) {
        const t = selectionText() || ' ';
        const [l, r] = kind === 'inline' ? ['\\(', '\\)'] : ['\\[', '\\]'];
        document.execCommand('insertText', false, `${l}${t}${r}`);
    }

    // ---- images and videos: upload each pasted/dropped file, then insert at the caret

    function mediaFiles(dt) {
        return [...(dt?.files || [])].filter((f) => /^(image\/(png|jpeg|gif|webp)|video\/(mp4|webm|quicktime))$/.test(f.type));
    }

    async function insertMedia(b, files) {
        if (ONE_LINE.test(b.tagName)) { status.textContent = 'images and videos go in body blocks, not headings or captions'; return; }
        const s = getSelection();
        const at = s.rangeCount && b.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
        const tags = [];
        for (const [k, f] of files.entries()) {
            status.textContent = `uploading ${f.type.split('/')[0]} ${k + 1}/${files.length} (${(f.size / 1e6).toFixed(1)} MB)…`;
            try {
                const res = await fetch(`/__draft/media?path=${encodeURIComponent(location.pathname)}`, {
                    method: 'POST',
                    headers: { 'content-type': f.type },
                    body: f,
                });
                const out = await res.json();
                if (!res.ok) throw new Error(out.error || res.status);
                tags.push(out.kind === 'video'
                    ? `<video src="${escAttr(out.src)}" controls playsinline preload="metadata"></video>`
                    : `<img src="${escAttr(out.src)}" alt="">`);
            } catch (err) {
                status.textContent = `upload failed: ${err.message}`;
                return;
            }
        }
        b.focus();
        if (at) select(at);
        document.execCommand('insertHTML', false, tags.join(''));
        b.dispatchEvent(new Event('input'));
        status.textContent = tags.some((t) => t.startsWith('<img')) ? 'added; click an image to set its alt text' : 'video added';
    }

    const altBox = bar.querySelector('.altbox');
    const altInput = altBox.querySelector('input');
    let altTarget = null;

    function openAlt(img) {
        altTarget = img;
        altInput.value = img.getAttribute('alt') || '';
        altBox.hidden = false;
        altInput.focus();
        altInput.select();
    }

    function applyAlt() {
        altBox.hidden = true;
        if (!altTarget?.isConnected) return;
        altTarget.setAttribute('alt', altInput.value.trim());
        const b = altTarget.closest('[data-copy]');
        altTarget = null;
        b?.dispatchEvent(new Event('input'));
    }

    altInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applyAlt(); }
        if (e.key === 'Escape') { e.preventDefault(); altBox.hidden = true; altTarget = null; }
    });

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
        if (mod && e.shiftKey && (e.key === '.' || e.key === '>') && focused) { e.preventDefault(); toggleQuote(); focused.dispatchEvent(new Event('input')); }
        if (mod && e.key === '\\' && focused) { e.preventDefault(); clearFormat(); focused.dispatchEvent(new Event('input')); }
    });
    addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
    status.textContent = 'editing';
}

// ------------------------------------------------------------ sanitizing

// The block's HTML reduced to a small vocabulary, so what lands in
// index.html is plain, readable markup.
export function clean(el) {
    const oneLine = ONE_LINE.test(el.tagName);
    const out = document.createElement('div');
    for (const child of el.childNodes) append(out, child, oneLine);
    // a lone empty paragraph or stray <br> means the block is empty
    let html = out.innerHTML.replace(/&nbsp;/g, ' ').replace(/\u200B/g, '').trim();
    if (out.textContent.trim() === '' && !out.querySelector(MEDIA)) html = '';
    return html;
}

function append(parent, node, oneLine) {
    if (node.nodeType === Node.TEXT_NODE) {
        parent.appendChild(document.createTextNode(node.nodeValue));
        return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    let tag = RENAME[node.tagName] || node.tagName;
    if (tag === 'IMG' || tag === 'VIDEO') {
        const src = node.getAttribute('src') || '';
        if (oneLine || !LOCAL_SRC(src)) return;
        const m = document.createElement(tag);
        m.setAttribute('src', src);
        if (tag === 'IMG') {
            m.setAttribute('alt', node.getAttribute('alt') || '');
        } else {
            m.setAttribute('controls', '');
            m.setAttribute('playsinline', '');
            m.setAttribute('preload', 'metadata');
        }
        parent.appendChild(m);
        return;
    }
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
    if (tag === 'P' && !el.textContent.trim() && !el.querySelector('br, img, video')) return;
    parent.appendChild(el);
}

const escHTML = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const escAttr = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
