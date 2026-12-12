(() => {
  const store = window.LearningStore;
  const { keys } = store;
  const main = document.getElementById("teacher-main");
  const nav = document.querySelector(".teacher-nav");
  const outline = document.getElementById("teacher-outline");
  const IMAGE_LIMIT = 1_000_000;
  let currentView = "overview";
  let currentTeacher = null;
  let selectedMaterialId = null;
  let selectedSubmaterialId = null;
  let selectedAssessmentId = null;
  let openRoomEditorOnEnter = false;
  let exportObjectURLs = [];
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const materials = () => store.read(keys.materials);
  const assessments = () => store.read(keys.assessments);
  const submissions = () => store.read(keys.submissions);
  const labSubmissions = () => store.read(keys.labSubmissions);
  const activities = () => store.read(keys.activities);
  const makeId = () => store.id();
  function webURL(value) {
    const url = new URL(String(value || "").trim());
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error("Gunakan link website yang diawali http:// atau https://.");
    return url.href;
  }
  const dateText = (stamp) => {
    const date = new Date(stamp);
    return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
  };
  function alphaLabel(index) {
    let number = index + 1; let label = "";
    while (number > 0) { number--; label = String.fromCharCode(65 + number % 26) + label; number = Math.floor(number / 26); }
    return label;
  }
  function conceptLevel(value) {
    const text = String(value || "").trim();
    if (/^\d+\.\s+\S/.test(text)) return 2;
    if (/^[a-z]\)\s+\S/.test(text)) return 3;
    return 0;
  }
  function conceptRows(block) {
    if (block.html) {
      const body = new DOMParser().parseFromString(`<body>${block.html}</body>`, "text/html").body;
      const rows = [...body.children].map((node, index) => ({ text: node.textContent.trim(), index })).filter((row) => row.text);
      if (rows.length) return rows;
      return body.textContent.split(/\r?\n/).map((line, index) => ({ text: line.trim(), index })).filter((row) => row.text);
    }
    return String(block.text || "").split(/\r?\n/).map((line, index) => ({ text: line.trim(), index })).filter((row) => row.text);
  }
  function outlineSubLabel(sub, index) { return /^[A-Z]\.\s+/.test(sub.title || "") ? sub.title : `${alphaLabel(index)}. ${sub.title}`; }
  function renderTeacherOutline() {
    const rooms = materials();
    outline.innerHTML = `<h2>DAFTAR ISI MATERI</h2>${rooms.length ? `<nav aria-label="Daftar isi materi"><ul>${rooms.map((room) => `<li class="teacher-outline-room"><strong>${escapeHTML(room.title)}</strong><ul>${(room.submaterials || []).map((sub, subIndex) => `<li><button type="button" data-outline-room="${escapeHTML(room.id)}" data-outline-sub="${escapeHTML(sub.id)}">${escapeHTML(outlineSubLabel(sub, subIndex))}</button>${sub.blocks?.length ? `<ul>${sub.blocks.flatMap((block) => {
      const items = [];
      if (conceptLevel(block.title)) items.push({ label: block.title.trim(), level: conceptLevel(block.title) });
      if (block.type === "text") conceptRows(block).forEach(({ text }) => { const level = conceptLevel(text); if (level) items.push({ label: text, level }); });
      return items.map((item) => `<li class="teacher-outline-level-${item.level}"><button type="button" data-outline-room="${escapeHTML(room.id)}" data-outline-sub="${escapeHTML(sub.id)}" data-outline-block="${escapeHTML(block.id)}">${escapeHTML(item.label)}</button></li>`);
    }).join("")}</ul>` : ""}</li>`).join("") || `<li class="teacher-outline-empty">Submateri belum ditambahkan</li>`}</ul></li>`).join("")}</ul></nav>` : `<p class="teacher-outline-empty">Daftar isi akan terisi setelah Guru menambahkan materi.</p>`}`;
  }
  outline.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-outline-room]"); if (!button) return;
    selectedMaterialId = button.dataset.outlineRoom; selectedSubmaterialId = button.dataset.outlineSub; currentView = "material-sub";
    await render();
    if (button.dataset.outlineBlock) main.querySelector(`#teacher-block-${CSS.escape(button.dataset.outlineBlock)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  const roleName = (type) => ({ text: "Teks / verbal", image: "Gambar", video: "Video", lab: "Eksperimen / lab virtual", lkpd: "Lembar kegiatan peserta didik" })[type] || type;
  const fontChoices = ["Times New Roman", "Calibri", "Arial", "Tahoma", "Century Gothic"];
  const sizeOptions = Array.from({ length: 20 }, (_, index) => index + 1).map((size) => `<option value="${size}" ${size === 12 ? "selected" : ""}>${size} pt</option>`).join("");
  const mathSymbols = ["±", "∞", "=", "≠", "≈", "×", "÷", "<", "≤", ">", "≥", "∓", "∝", "∼", "≅", "≡", "∀", "∈", "∉", "∪", "∩", "∅", "∂", "√", "∛", "π", "θ", "λ", "ρ", "Δ", "μ", "Ω", "°", "→", "↔", "∑", "∫"];
  const mathSlot = (className = "") => `<span class="equation-slot equation-empty ${className}" contenteditable="true"></span>`;
  const mathWidget = (className, content) => `<span class="equation-widget ${className}" contenteditable="false">${content}</span>`;
  const mathStructures = [
    ["Pecahan", mathWidget("equation-fraction", `${mathSlot("fraction-top")}<span class="fraction-bar"></span>${mathSlot("fraction-bottom")}`)],
    ["Pangkat", mathWidget("equation-superscript", `${mathSlot("base-slot")}${mathSlot("script-slot")}`)],
    ["Indeks bawah", mathWidget("equation-subscript", `${mathSlot("base-slot")}${mathSlot("script-slot")}`)],
    ["Pangkat & indeks", mathWidget("equation-subsup", `${mathSlot("base-slot")}<span class="subsup-slots">${mathSlot("script-slot")}${mathSlot("script-slot")}</span>`)],
    ["Akar", mathWidget("equation-root", `<span class="root-sign">√</span>${mathSlot("radicand-slot")}`)],
    ["Akar ke-n", mathWidget("equation-nth-root", `${mathSlot("root-index-slot")}<span class="root-sign">√</span>${mathSlot("radicand-slot")}`)],
    ["Integral", mathWidget("equation-limit-operator", `<span class="limit-stack">${mathSlot()}${mathSlot()}</span><span class="large-operator">∫</span>${mathSlot("operator-body-slot")}<span>d<i>x</i></span>`)],
    ["Sigma", mathWidget("equation-limit-operator", `<span class="limit-stack">${mathSlot()}${mathSlot()}</span><span class="large-operator">∑</span>${mathSlot("operator-body-slot")}`)],
    ["Kurung", mathWidget("equation-parentheses", `<span>(</span>${mathSlot("wide-slot")}<span>)</span>`)],
    ["Fungsi", mathWidget("equation-function", `<span>sin(</span>${mathSlot()}<span>)</span>`)],
    ["Aksen vektor", mathWidget("equation-accent", `<span class="accent-mark">→</span>${mathSlot("accent-slot")}`)],
    ["Limit", mathWidget("equation-limit-operator", `<span class="limit-stack">lim${mathSlot()}</span>${mathSlot("operator-body-slot")}`)],
    ["Matriks 2 × 2", mathWidget("equation-matrix", `<span>[</span><span class="matrix-grid">${mathSlot()}${mathSlot()}${mathSlot()}${mathSlot()}</span><span>]</span>`)]
  ];
  const richEquationClasses = new Set(["equation-line", "equation-align-row", "equation-widget", "equation-symbol", "equation-slot", "equation-empty", "equation-fraction", "fraction-top", "fraction-bottom", "fraction-bar", "equation-superscript", "equation-subscript", "equation-subsup", "subsup-slots", "base-slot", "script-slot", "equation-root", "equation-nth-root", "root-sign", "radicand-slot", "root-index-slot", "equation-limit-operator", "limit-stack", "large-operator", "operator-body-slot", "equation-parentheses", "wide-slot", "equation-function", "equation-accent", "accent-mark", "accent-slot", "equation-matrix", "matrix-grid"]);
  const richInlineTags = new Set(["SPAN", "B", "STRONG", "I", "EM", "U", "S", "SUB", "SUP", "BR", "MATH", "MROW", "MI", "MN", "MO", "MFRAC", "MSUP", "MSUB", "MSUBSUP", "MSQRT", "MROOT", "MFENCED", "MTABLE", "MTR", "MTD", "MUNDER", "MOVER", "MUNDEROVER"]);
  const richBlockTags = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TD"]);

  function normalizePastedHTML(html) {
    const upgraded = window.upgradeLegacyMathMarkup ? window.upgradeLegacyMathMarkup(html) : html;
    const doc = new DOMParser().parseFromString(`<body>${upgraded}</body>`, "text/html");
    const fragment = doc.createDocumentFragment();
    const fontNames = new Set(fontChoices);
    const cleanText = (value) => String(value || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B\uFEFF]/g, "");
    function applyFontStyle(source, target) {
      const style = source.style || {};
      const family = String(style.fontFamily || "").split(",")[0].replace(/["']/g, "").trim();
      if (fontNames.has(family)) target.style.fontFamily = family;
      const size = Number.parseFloat(style.fontSize || "");
      const unit = String(style.fontSize || "").replace(/^[\d.]+/, "").trim().toLowerCase();
      const pointSize = unit === "px" ? size * .75 : size;
      if (Number.isFinite(pointSize) && pointSize > 0) target.style.fontSize = `${Math.round(Math.min(20, Math.max(1, pointSize)) * 10) / 10}pt`;
    }
    function meaningful(node) {
      const text = node.textContent.replace(/\u00a0/g, " ").trim();
      return Boolean(text || node.querySelector(".equation-widget, .equation-line, img, table"));
    }
    function cleanNode(source) {
      if (source.nodeType === Node.TEXT_NODE) return doc.createTextNode(cleanText(source.nodeValue).replace(/\u00a0/g, " "));
      if (source.nodeType !== Node.ELEMENT_NODE) return doc.createDocumentFragment();
      const tag = source.tagName;
      if (["SCRIPT", "STYLE", "META", "LINK", "XML"].includes(tag)) return doc.createDocumentFragment();
      if (tag === "BR") return doc.createElement("br");
      if (richBlockTags.has(tag)) {
        const inline = doc.createDocumentFragment();
        for (const child of source.childNodes) {
          if (richBlockTags.has(child.tagName)) { inline.append(doc.createElement("br"), cleanNode(child)); }
          else inline.append(cleanNode(child));
        }
        return inline;
      }
      const isLegacyFont = tag === "FONT";
      if (!richInlineTags.has(tag) && !isLegacyFont) {
        const unwrapped = doc.createDocumentFragment();
        for (const child of source.childNodes) unwrapped.append(cleanNode(child));
        return unwrapped;
      }
      const target = doc.createElement(isLegacyFont ? "span" : tag.toLowerCase());
      const classes = [...(source.classList || [])].filter((name) => richEquationClasses.has(name));
      if (classes.length) target.className = classes.join(" ");
      if (source.hasAttribute("contenteditable") && classes.some((name) => ["equation-slot", "equation-widget"].includes(name))) target.setAttribute("contenteditable", source.getAttribute("contenteditable") === "false" ? "false" : "true");
      if (target.tagName === "SPAN") applyFontStyle(source, target);
      for (const child of source.childNodes) target.append(cleanNode(child));
      if (target.tagName === "SPAN" && source.style) {
        const bold = ["bold", "bolder"].includes(source.style.fontWeight) || Number.parseInt(source.style.fontWeight, 10) >= 600;
        const italic = source.style.fontStyle === "italic";
        const underline = /underline/.test(source.style.textDecoration || source.style.textDecorationLine || "");
        if (bold || italic || underline) {
          const wrapper = doc.createElement(bold ? "strong" : italic ? "em" : "u");
          if (bold && italic) { const emphasis = doc.createElement("em"); emphasis.append(target); wrapper.append(emphasis); }
          else if (bold && underline) { const underlineNode = doc.createElement("u"); underlineNode.append(target); wrapper.append(underlineNode); }
          else if (italic && underline) { const underlineNode = doc.createElement("u"); underlineNode.append(target); wrapper.append(underlineNode); }
          else wrapper.append(target);
          return wrapper;
        }
      }
      if (classes.includes("equation-widget") && classes.some((name) => ["equation-superscript", "equation-subscript", "equation-subsup"].includes(name)) && !target.querySelector(":scope > .base-slot")) {
        const base = [...target.children].find((child) => !child.classList.contains("subsup-slots") && !child.classList.contains("script-slot"));
        if (base) {
          const editableBase = doc.createElement("span"); editableBase.className = "equation-slot base-slot"; editableBase.setAttribute("contenteditable", "true"); editableBase.textContent = base.textContent;
          if (!editableBase.textContent.trim()) editableBase.classList.add("equation-empty");
          base.replaceWith(editableBase);
        }
      }
      return target;
    }
    function trimTrailingBreaks(paragraph) {
      while (paragraph.lastChild?.nodeType === Node.ELEMENT_NODE && paragraph.lastChild.tagName === "BR") paragraph.lastChild.remove();
    }
    function paragraphFrom(source) {
      const paragraph = doc.createElement("p");
      const align = ["left", "center", "right", "justify"].includes(source.style?.textAlign) ? source.style.textAlign : "";
      if (align) paragraph.style.textAlign = align;
      applyFontStyle(source, paragraph);
      if (source.classList?.contains("equation-align-row")) paragraph.classList.add("equation-align-row");
      if (/^H[1-6]$/.test(source.tagName)) paragraph.append(doc.createElement("strong"));
      const target = /^H[1-6]$/.test(source.tagName) ? paragraph.firstChild : paragraph;
      if (source.tagName === "LI") target.append(doc.createTextNode("• "));
      for (const child of source.childNodes) target.append(cleanNode(child));
      trimTrailingBreaks(paragraph);
      return paragraph;
    }
    function hasBlockChild(source) { return [...source.children].some((child) => richBlockTags.has(child.tagName)); }
    function processContainer(source, output) {
      let inlineRun = doc.createElement("p");
      const flush = () => { trimTrailingBreaks(inlineRun); if (meaningful(inlineRun)) output.append(inlineRun); inlineRun = doc.createElement("p"); };
      for (const child of source.childNodes) {
        if (child.nodeType === Node.ELEMENT_NODE && richBlockTags.has(child.tagName)) {
          const styledDivParagraph = child.tagName === "DIV" && (child.classList.contains("MsoNormal") || child.classList.contains("equation-align-row") || child.style.textAlign || child.style.marginTop || child.style.marginBottom);
          if (child.tagName === "DIV" && !hasBlockChild(child) && !styledDivParagraph) {
            if (meaningful(child)) {
              if (meaningful(inlineRun) && !/\s$/.test(inlineRun.textContent)) inlineRun.append(doc.createTextNode(" "));
              for (const part of child.childNodes) inlineRun.append(cleanNode(part));
            }
            continue;
          }
          flush();
          if (["DIV", "SECTION", "ARTICLE", "BLOCKQUOTE", "UL", "OL", "TABLE", "THEAD", "TBODY", "TFOOT", "TR"].includes(child.tagName) && hasBlockChild(child) && child.tagName !== "P") processContainer(child, output);
          else { const paragraph = paragraphFrom(child); if (meaningful(paragraph)) output.append(paragraph); }
        } else inlineRun.append(cleanNode(child));
      }
      flush();
    }
    processContainer(doc.body, fragment);
    const holder = doc.createElement("div"); holder.append(fragment);
    const paragraphs = [...holder.children].filter((node) => node.tagName === "P");
    for (let index = 1; index < paragraphs.length;) {
      const previous = paragraphs[index - 1]; const current = paragraphs[index];
      if (!previous.isConnected || !current.isConnected || previous.querySelector(".equation-widget, .equation-line, img, table") || current.querySelector(".equation-widget, .equation-line, img, table")) { index++; continue; }
      if (previous.style.fontFamily !== current.style.fontFamily || previous.style.fontSize !== current.style.fontSize || previous.style.textAlign !== current.style.textAlign) { index++; continue; }
      const previousText = previous.textContent.replace(/\u00a0/g, " ").trim(); const currentText = current.textContent.replace(/\u00a0/g, " ").trim();
      if (!previousText || !currentText || /[.!?…:;]$/.test(previousText) || !/^[a-zà-ÿ,;]/u.test(currentText) || /^[•\-–—]/.test(currentText)) { index++; continue; }
      if (!/\s$/.test(previous.textContent)) previous.append(doc.createTextNode(" "));
      while (current.firstChild) previous.append(current.firstChild);
      current.remove(); paragraphs.splice(index, 1);
    }
    return holder.innerHTML;
  }
  function getEditorLine(body, node) {
    let element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    while (element && element.parentElement !== body) element = element.parentElement;
    return element?.parentElement === body ? element : null;
  }
  window.normalizeLearningRichHTML = normalizePastedHTML;

  function richEditor(name, caption = false, value = "") {
    const fontOptions = fontChoices.map((font) => `<option value="${escapeHTML(font)}">${escapeHTML(font)}</option>`).join("");
    const editorValue = normalizePastedHTML(value);
    const formatTools = `<select aria-label="Jenis tulisan" data-editor-font>${fontOptions}</select><select aria-label="Ukuran tulisan" data-editor-size>${sizeOptions}</select><button type="button" data-editor-command="bold" title="Tebal"><b>B</b></button>`;
    const tools = caption
      ? formatTools
      : `${formatTools}<button type="button" data-editor-command="italic" title="Miring"><i>I</i></button><button type="button" data-editor-command="underline" title="Garis bawah"><u>U</u></button><span class="editor-tool-separator"></span><button type="button" data-editor-command="justifyLeft" title="Rata kiri">Rata kiri</button><button type="button" data-editor-command="justifyCenter" title="Rata tengah">Tengah</button><button type="button" data-editor-command="justifyRight" title="Rata kanan">Kanan</button><button type="button" data-editor-command="justifyFull" title="Rata kiri-kanan">Justify</button><details class="equation-menu"><summary>∑ Persamaan</summary><div class="equation-palette"><strong>Simbol</strong><div class="equation-symbol-grid">${mathSymbols.map((symbol) => `<button type="button" data-math-symbol="${escapeHTML(symbol)}" aria-label="Sisipkan simbol ${escapeHTML(symbol)}">${escapeHTML(symbol)}</button>`).join("")}</div><strong>Struktur matematika</strong><div class="equation-structure-grid">${mathStructures.map(([label, markup]) => `<button type="button" data-math-structure="${escapeHTML(markup)}">${escapeHTML(label)}</button>`).join("")}</div><small>Klik kotak bergaris pada persamaan untuk mengisi angka atau variabel.</small></div></details>`;
    return `<div class="rich-editor ${caption ? "caption-editor" : ""}"><div class="rich-editor-toolbar" role="toolbar" aria-label="Pemformatan teks">${tools}</div><div class="rich-editor-body" contenteditable="true" spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off" data-editor-body="${name}" role="textbox" aria-multiline="true">${editorValue}</div></div>`;
  }

  function bindRichEditors(scope = main) {
    scope.querySelectorAll(".rich-editor").forEach((editor) => {
      const body = editor.querySelector("[data-editor-body]");
      let savedRange = null;
      const saveSelection = () => {
        const selection = window.getSelection();
        if (selection?.rangeCount && body.contains(selection.anchorNode) && body.contains(selection.focusNode)) savedRange = selection.getRangeAt(0).cloneRange();
      };
      const restoreSelection = () => {
        body.focus();
        if (!savedRange) return;
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(savedRange);
      };
      const refreshSlot = (slot) => slot.classList.toggle("equation-empty", !slot.textContent.trim());
      body.addEventListener("keyup", saveSelection); body.addEventListener("mouseup", saveSelection);
      body.addEventListener("input", (event) => { const slot = event.target.closest?.(".equation-slot"); if (slot && body.contains(slot)) refreshSlot(slot); saveSelection(); });
      body.querySelectorAll(".equation-slot").forEach(refreshSlot);
      body.addEventListener("paste", (event) => {
        const clipboard = event.clipboardData;
        if (!clipboard) return;
        let html = clipboard.getData("text/html");
        const plain = clipboard.getData("text/plain");
        if (!html.trim() && !plain) return;
        if (!html.trim()) html = plain.split(/\r?\n/).filter((line) => line.trim()).map((line) => `<p>${escapeHTML(line)}</p>`).join("");
        const holder = document.createElement("div"); holder.innerHTML = normalizePastedHTML(html);
        const fragment = document.createDocumentFragment(); while (holder.firstChild) fragment.append(holder.firstChild);
        const pastedBlocks = [...fragment.childNodes];
        if (!pastedBlocks.length) return;
        event.preventDefault();
        const selection = window.getSelection();
        let range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
        if (!range || !body.contains(range.startContainer)) { range = document.createRange(); range.selectNodeContents(body); range.collapse(false); }
        range.deleteContents();
        const paragraphs = pastedBlocks.filter((node) => node.nodeType === Node.ELEMENT_NODE && node.tagName === "P");
        if (paragraphs.length <= 1) {
          const paragraph = paragraphs[0];
          const inline = document.createDocumentFragment();
          if (paragraph) {
            const style = paragraph.getAttribute("style") || "";
            if (style) { const span = document.createElement("span"); span.setAttribute("style", style); while (paragraph.firstChild) span.append(paragraph.firstChild); inline.append(span); }
            else while (paragraph.firstChild) inline.append(paragraph.firstChild);
          } else while (fragment.firstChild) inline.append(fragment.firstChild);
          const inserted = [...inline.childNodes]; range.insertNode(inline);
          if (paragraph?.style.textAlign) {
            const block = getEditorLine(body, inserted[0] || range.startContainer); if (block) block.style.textAlign = paragraph.style.textAlign;
          }
          if (inserted.length) { const caret = document.createRange(); caret.setStartAfter(inserted[inserted.length - 1]); caret.collapse(true); selection.removeAllRanges(); selection.addRange(caret); savedRange = caret.cloneRange(); }
        } else {
          const block = getEditorLine(body, range.startContainer); const parent = block?.parentNode || body; const next = block?.nextSibling || null;
          let tail = document.createDocumentFragment();
          if (block && block.contains(range.startContainer)) {
            const tailRange = document.createRange(); tailRange.selectNodeContents(block); tailRange.setStart(range.startContainer, range.startOffset); tail = tailRange.extractContents();
          }
          const hasBefore = block && (block.textContent.replace(/\u00a0/g, " ").trim() || block.querySelector(".equation-widget, img, table"));
          if (block && !hasBefore) block.remove();
          parent.insertBefore(fragment, next);
          const tailText = tail.textContent.replace(/\u00a0/g, " ").trim();
          if (tailText || tail.querySelector?.(".equation-widget, img, table")) { const after = document.createElement("p"); after.append(tail); parent.insertBefore(after, next); }
          const lastParagraph = pastedBlocks.filter((node) => node.nodeType === Node.ELEMENT_NODE).at(-1);
          if (lastParagraph) { const caret = document.createRange(); caret.selectNodeContents(lastParagraph); caret.collapse(false); selection.removeAllRanges(); selection.addRange(caret); savedRange = caret.cloneRange(); }
        }
        body.querySelectorAll(".equation-slot").forEach(refreshSlot);
        saveSelection();
      });
      editor.querySelectorAll("[data-editor-command]").forEach((button) => button.addEventListener("click", () => {
        restoreSelection();
        const alignment = { justifyLeft: "left", justifyCenter: "center", justifyRight: "right", justifyFull: "justify" }[button.dataset.editorCommand];
        if (!alignment || !alignEquationContent(body, alignment)) document.execCommand(button.dataset.editorCommand, false);
        saveSelection();
      }));
      editor.querySelector("[data-editor-font]")?.addEventListener("change", (event) => {
        restoreSelection(); const selection = window.getSelection();
        if (!selection?.rangeCount || !body.contains(selection.anchorNode) || selection.isCollapsed) return;
        const range = selection.getRangeAt(0); if (range.collapsed) return;
        const span = document.createElement("span"); span.style.fontFamily = event.target.value;
        try { range.surroundContents(span); } catch { span.append(range.extractContents()); range.insertNode(span); }
        selection.removeAllRanges(); const next = document.createRange(); next.selectNodeContents(span); selection.addRange(next);
        saveSelection();
      });
      editor.querySelector("[data-editor-size]")?.addEventListener("change", (event) => {
        restoreSelection(); const selection = window.getSelection();
        if (!selection?.rangeCount || !body.contains(selection.anchorNode) || selection.isCollapsed) return;
        const range = selection.getRangeAt(0); const span = document.createElement("span"); span.style.fontSize = `${Number(event.target.value)}pt`;
        try { range.surroundContents(span); } catch { span.append(range.extractContents()); range.insertNode(span); }
        selection.removeAllRanges(); const next = document.createRange(); next.selectNodeContents(span); selection.addRange(next); saveSelection();
      });
      const insertMath = (markup) => {
        body.focus();
        const selection = window.getSelection();
        let range = savedRange?.cloneRange();
        if (!range || !body.contains(range.startContainer)) {
          range = document.createRange();
          const lastLine = [...body.children].at(-1);
          if (lastLine && ["DIV", "P"].includes(lastLine.tagName) && lastLine.getAttribute("contenteditable") !== "false") range.selectNodeContents(lastLine);
          else range.selectNodeContents(body);
          range.collapse(false);
        }
        range.deleteContents();
        const fragment = range.createContextualFragment(markup);
        const insertedNodes = [...fragment.childNodes];
        if (!insertedNodes.length) return;
        range.insertNode(fragment);
        const caret = document.createRange(); caret.setStartAfter(insertedNodes[insertedNodes.length - 1]); caret.collapse(true);
        selection.removeAllRanges(); selection.addRange(caret); savedRange = caret.cloneRange();
      };
      editor.querySelectorAll("[data-math-symbol]").forEach((button) => button.addEventListener("click", () => insertMath(`<span class="equation-widget equation-symbol" contenteditable="false">${escapeHTML(button.dataset.mathSymbol)}</span>`)));
      editor.querySelectorAll("[data-math-structure]").forEach((button) => button.addEventListener("click", () => insertMath(button.dataset.mathStructure)));
    });
  }

  function alignEquationContent(body, alignment) {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !body.contains(selection.anchorNode)) return false;
    let line = selection.anchorNode.nodeType === Node.ELEMENT_NODE ? selection.anchorNode : selection.anchorNode.parentElement;
    while (line && line.parentElement !== body) line = line.parentElement;
    if (!line || line.parentElement !== body) return false;
    if (line.classList.contains("equation-align-row")) { line.style.textAlign = alignment; return true; }
    const isEquationBlock = (node) => {
      if (!node || !["DIV", "P"].includes(node.tagName)) return false;
      if (node.querySelector(".equation-widget, .equation-line")) return true;
      const text = node.textContent.trim();
      return text.length > 0 && text.length <= 36 && /[=<>≤≥±∓×÷∝√∛∑∫^/]/.test(text);
    };
    if (!isEquationBlock(line)) return false;
    const lines = [...body.children]; const index = lines.indexOf(line);
    let first = index; let last = index;
    while (first > 0 && isEquationBlock(lines[first - 1])) first--;
    while (last < lines.length - 1 && isEquationBlock(lines[last + 1])) last++;
    const group = lines.slice(first, last + 1);
    if (group.length === 1) {
      line.classList.add("equation-align-row"); line.style.textAlign = alignment; return true;
    }
    const row = document.createElement("div"); row.className = "equation-align-row"; row.style.textAlign = alignment;
    const moveInline = (block) => {
      for (const child of [...block.childNodes]) {
        if (child.nodeType === Node.ELEMENT_NODE && ["DIV", "P"].includes(child.tagName)) moveInline(child);
        else if (child.nodeType === Node.ELEMENT_NODE && child.tagName === "BR") child.remove();
        else row.append(child);
      }
    };
    body.insertBefore(row, group[0]); group.forEach(moveInline); group.forEach((node) => node.remove());
    const caret = document.createRange(); caret.selectNodeContents(row); caret.collapse(false);
    selection.removeAllRanges(); selection.addRange(caret);
    return true;
  }

  function pageHeader(title, description, action = "") {
    return `<div class="teacher-page-head"><div><span class="eyebrow">RUANG GURU · SMA</span><h1>${escapeHTML(title)}</h1><p>${escapeHTML(description)}</p></div>${action}</div>`;
  }
  function panelHeader(title, description, action = "") {
    return `<div class="teacher-panel-head"><div><h2>${escapeHTML(title)}</h2><p>${escapeHTML(description)}</p></div>${action}</div>`;
  }
  function emptyState(title, description, icon = "＋") {
    return `<div class="teacher-empty"><span class="empty-icon">${icon}</span><strong>${escapeHTML(title)}</strong><p>${escapeHTML(description)}</p></div>`;
  }
  function announce(message, isError = false) {
    const element = main.querySelector(".teacher-save-message");
    if (element) { element.textContent = message; element.hidden = false; element.classList.toggle("is-error", isError); }
  }
  function setActiveNav() {
    nav.querySelectorAll("[data-teacher-view]").forEach((button) => button.classList.toggle("active", button.dataset.teacherView === currentView || ((currentView === "material-room" || currentView === "material-sub") && button.dataset.teacherView === "materials") || (currentView === "assessment-room" && button.dataset.teacherView === "assessments")));
  }

  nav.addEventListener("click", (event) => {
    const button = event.target.closest("[data-teacher-view]");
    if (!button) return;
    currentView = button.dataset.teacherView;
    selectedMaterialId = null; selectedSubmaterialId = null; selectedAssessmentId = null;
    render();
  });

  function activityTable(items, limit = 40) {
    if (!items.length) return emptyState("Belum ada aktivitas siswa", "Aktivitas muncul saat siswa masuk, membuka materi, mengisi eksperimen, atau mengirim jawaban.", "◷");
    return `<div class="teacher-table-wrap"><table class="teacher-table"><thead><tr><th>Siswa</th><th>Aktivitas</th><th>Bagian</th><th>Waktu</th></tr></thead><tbody>${items.slice().reverse().slice(0, limit).map((item) => `<tr><td><strong>${escapeHTML(item.studentName || item.username)}</strong><small>${escapeHTML(item.username)}</small></td><td>${escapeHTML(item.kind)}</td><td>${escapeHTML(item.detail || "—")}</td><td>${escapeHTML(dateText(item.timestamp))}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function renderOverview() {
    const activityItems = activities(); const responseItems = submissions();
    const activeStudents = new Set(activityItems.map((item) => item.username)).size;
    const pending = responseItems.reduce((count, submission) => {
      const room = assessments().find((item) => item.id === submission.roomId);
      return count + (submission.answers || []).filter((answer) => room?.questions.find((question) => question.id === answer.questionId)?.type === "essay" && answer.score == null).length;
    }, 0);
    main.innerHTML = `${pageHeader("Pantau kegiatan belajar", "Kelola materi dan evaluasi yang akan tampil di ruang belajar siswa.", '<button class="teacher-primary" data-shortcut="materials">＋ Tambah materi</button>')}
      <div class="teacher-stat-grid"><article class="teacher-stat"><span class="stat-icon blue">♙</span><span class="stat-label">Siswa aktif</span><strong>${activeStudents}</strong><small>Siswa dengan aktivitas tercatat</small></article>
      <article class="teacher-stat"><span class="stat-icon aqua">▤</span><span class="stat-label">Room materi</span><strong>${materials().length}</strong><small>Bab besar yang tampil untuk siswa</small></article>
      <article class="teacher-stat"><span class="stat-icon cream-icon">✓</span><span class="stat-label">Room evaluasi</span><strong>${assessments().length}</strong><small>Room soal yang tersedia</small></article>
      <article class="teacher-stat"><span class="stat-icon coral">✎</span><span class="stat-label">Uraian menunggu nilai</span><strong>${pending}</strong><small>Jawaban yang belum dinilai</small></article></div>
      <section class="teacher-panel">${panelHeader("Aktivitas terbaru", "Riwayat masuk, materi dibuka, dan pengerjaan siswa.", '<button class="teacher-text-button" data-shortcut="activity">Lihat semua →</button>')}${activityTable(activityItems, 6)}</section>
      <div class="teacher-two-panels"><section class="teacher-panel teacher-shortcut"><span class="shortcut-icon">▤</span><div><h3>Siapkan bahan ajar</h3><p>Buat room materi, tambahkan submateri, lalu isi dengan teks, media, dan LKPD.</p></div><button class="teacher-secondary" data-shortcut="materials">Buka materi</button></section><section class="teacher-panel teacher-shortcut"><span class="shortcut-icon score-icon">✓</span><div><h3>Buat room soal</h3><p>Kelompokkan pilihan ganda dan uraian dalam room evaluasi tersendiri.</p></div><button class="teacher-secondary" data-shortcut="assessments">Buka evaluasi</button></section></div>`;
    main.querySelectorAll("[data-shortcut]").forEach((button) => button.addEventListener("click", () => { currentView = button.dataset.shortcut; render(); }));
  }

  function renderActivities() {
    const items = activities();
    const students = [...new Set(items.map((item) => item.username))];
    main.innerHTML = `${pageHeader("Aktivitas siswa", "Pantau saat siswa masuk, membuka materi, mengisi eksperimen, dan mengumpulkan tugas.")}
      <section class="teacher-panel">${panelHeader("Riwayat aktivitas", `${items.length} catatan tersimpan di browser ini.`, `<select id="activity-filter" class="teacher-filter"><option value="">Semua siswa</option>${students.map((username) => { const a = items.find((item) => item.username === username); return `<option value="${escapeHTML(username)}">${escapeHTML(a?.studentName || username)}</option>`; }).join("")}</select>`)}<div id="activity-table">${activityTable(items)}</div></section>`;
    main.querySelector("#activity-filter").addEventListener("change", (event) => {
      const filtered = event.target.value ? items.filter((item) => item.username === event.target.value) : items;
      main.querySelector("#activity-table").innerHTML = activityTable(filtered);
    });
  }

  async function renderLabSubmissionPanel(room, sub) {
    const labBlocks = (sub.blocks || []).filter((block) => block.type === "lab"); if (!labBlocks.length) return;
    const submissionsForSub = labSubmissions().filter((item) => item.roomId === room.id && item.subId === sub.id).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
    main.insertAdjacentHTML("beforeend", `<section class="teacher-panel lab-submissions-panel"><div class="teacher-panel-head"><div><h2>Hasil eksperimen siswa</h2><p>File Word/PDF dan data tabel yang dikumpulkan dari tab eksperimen.</p></div><span class="question-type-tag">${submissionsForSub.length} hasil</span></div><div class="lab-submissions-list" data-lab-submissions-list></div></section>`);
    const host = main.querySelector("[data-lab-submissions-list]");
    if (!submissionsForSub.length) { host.innerHTML = emptyState("Belum ada hasil eksperimen", "Hasil yang dikumpulkan siswa akan muncul di sini.", "▤"); return; }
    for (const submission of submissionsForSub) {
      const block = labBlocks.find((item) => item.id === submission.blockId); const studentName = submission.studentName || submission.username; const article = document.createElement("article"); article.className = "lab-submission-item";
      const head = document.createElement("div"); head.className = "lab-submission-item-head"; const identity = document.createElement("div"); const name = document.createElement("strong"); name.textContent = studentName; const detail = document.createElement("small"); detail.textContent = `${submission.username} · ${block?.title || "Eksperimen"} · ${dateText(submission.submittedAt)}`; identity.append(name, detail); head.append(identity);
      const url = submission.file?.id ? await store.fileURL(submission.file.id) : "";
      if (url) { const download = document.createElement("a"); download.className = "media-link"; download.href = url; download.download = submission.file.name || "hasil-eksperimen"; download.textContent = `Unduh ${submission.file.name || "hasil eksperimen"} ↓`; head.append(download); }
      article.append(head);
      for (const table of block?.lab?.tables || []) {
        const rows = submission.tableData?.[table.id]; if (!rows?.length) continue;
        const details = document.createElement("details"); details.className = "lab-submission-data"; const summary = document.createElement("summary"); summary.textContent = `Data: ${table.title}`; details.append(summary);
        const wrap = document.createElement("div"); wrap.className = "teacher-table-wrap"; const htmlTable = document.createElement("table"); htmlTable.className = "teacher-table"; const thead = document.createElement("thead"); const headerRow = document.createElement("tr"); table.columns.forEach((column) => { const th = document.createElement("th"); th.textContent = column; headerRow.append(th); }); thead.append(headerRow); htmlTable.append(thead);
        const tbody = document.createElement("tbody"); rows.forEach((row) => { const tr = document.createElement("tr"); row.forEach((value) => { const td = document.createElement("td"); td.textContent = value; tr.append(td); }); tbody.append(tr); }); htmlTable.append(tbody); wrap.append(htmlTable); details.append(wrap); article.append(details);
      }
      host.append(article);
    }
  }

  function materialRoomCard(room, index, total = 1) {
    return `<article class="teacher-room-card material-room-card"><div class="teacher-room-card-icon">${String(index + 1).padStart(2,"0")}</div><div class="teacher-room-card-info"><span class="room-card-kicker">BAB / ROOM MATERI</span><h3>${escapeHTML(room.title)}</h3><p>${room.submaterials?.length || 0} submateri${room.cp ? " · CP tersedia" : ""}${room.mapImage ? " · peta konsep" : ""}</p></div><div class="teacher-room-card-actions"><button type="button" class="room-order-button" data-move-material="up" data-index="${index}" title="Pindah ke atas" aria-label="Pindah ${escapeHTML(room.title)} ke atas" ${index === 0 ? "disabled" : ""}>↑</button><button type="button" class="room-order-button" data-move-material="down" data-index="${index}" title="Pindah ke bawah" aria-label="Pindah ${escapeHTML(room.title)} ke bawah" ${index === total - 1 ? "disabled" : ""}>↓</button><button type="button" class="teacher-text-button room-edit-button" data-edit-material="${escapeHTML(room.id)}">Edit</button><button type="button" class="teacher-secondary" data-manage-material="${escapeHTML(room.id)}">Kelola room →</button></div></article>`;
  }

  function renderMaterials() {
    const rooms = materials(); const tests = assessments();
    main.innerHTML = `${pageHeader("Materi pembelajaran", "Buat room Bab besar, lalu tambahkan submateri dan isi pembelajaran.", '<button type="button" class="teacher-primary" id="export-materials">↓ Ekspor bahan ajar &amp; latihan</button>')}
      <section class="teacher-panel export-materials-help"><strong>Siapkan materi dan latihan untuk GitHub Pages</strong><p>Ekspor menghasilkan satu file indeks dan beberapa bagian GZIP (maksimal 80 MiB per bagian), berisi room materi, media, serta soal dan opsi jawaban sebagai latihan publik. Kunci jawaban tidak disertakan. Unduh semua file lalu letakkan bersama <code>index.html</code> sebelum menerbitkan website.</p><div id="export-materials-status" class="teacher-save-message" role="status" hidden></div></section>
      <div class="material-management-layout"><section class="teacher-panel">${panelHeader("Room materi", "Room yang dibuat akan muncul langsung di ruang belajar siswa.")}
        <div class="teacher-room-list">${rooms.length ? rooms.map((room, index) => materialRoomCard(room, index, rooms.length)).join("") : emptyState("Belum ada room materi", "Buat room pertama untuk menyiapkan Bab besar.", "▤")}</div>
      </section><section class="teacher-panel">${panelHeader("Buat Bab / room materi", "Isi identitas awal materi sebelum menambahkan submateri.")}
        <form id="create-material-room" class="teacher-form"><label>Judul materi / Bab<input name="title" maxlength="160" required placeholder="Contoh: Gelombang Bunyi"></label><label>Capaian Pembelajaran (CP)<textarea name="cp" rows="4" maxlength="3000" placeholder="Tuliskan CP untuk materi ini"></textarea></label>${fileUploadField({ label: "Gambar peta konsep", name: "mapImage", accept: "image/*", hint: "Opsional. Unggah gambar peta konsep Bab besar." })}<p class="teacher-save-message" role="status" hidden></p><button class="teacher-primary" type="submit">Buat room materi →</button></form>
      </section></div>`;
    main.querySelector("#export-materials").addEventListener("click", async (event) => {
      const button = event.currentTarget; const status = main.querySelector("#export-materials-status");
      button.disabled = true; button.textContent = "Menyiapkan ekspor…"; status.hidden = true; status.classList.remove("is-error");
      exportObjectURLs.forEach((url) => URL.revokeObjectURL(url)); exportObjectURLs = [];
      try {
        const bundle = await store.exportMaterialsBundle();
        if (!globalThis.CompressionStream) throw new Error("Browser ini belum mendukung kompresi GZIP. Gunakan Edge atau Chrome versi terbaru.");
        const jsonBlob = new Blob([JSON.stringify(bundle)], { type: "application/json;charset=utf-8" });
        const compressed = await new Response(jsonBlob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
        const partLimit = 80 * 1024 * 1024; const partCount = Math.max(1, Math.ceil(compressed.size / partLimit));
        const partNames = Array.from({ length: partCount }, (_, index) => `physverse-bahan-ajar.part-${String(index + 1).padStart(3, "0")}.bin`);
        const manifest = { format: "physverse-parts", version: 1, compression: "gzip", parts: partNames, size: compressed.size };
        const downloads = [{ name: "physverse-bahan-ajar.manifest.json", blob: new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json;charset=utf-8" }) }];
        for (let index = 0; index < partCount; index++) downloads.push({ name: partNames[index], blob: compressed.slice(index * partLimit, Math.min((index + 1) * partLimit, compressed.size), "application/octet-stream") });
        const summary = document.createElement("p"); summary.className = "export-summary";
        const totalMB = (compressed.size / 1_000_000).toFixed(1).replace(".", ",");
        summary.textContent = `Paket siap: ${rooms.length} room materi, ${tests.length} room latihan, ${partCount} bagian GZIP (${totalMB} MB total). Kunci jawaban tidak disertakan. Unduh semua file di bawah, lalu letakkan bersama index.html.`;
        const links = document.createElement("div"); links.className = "export-download-list";
        for (const item of downloads) {
          const url = URL.createObjectURL(item.blob); exportObjectURLs.push(url);
          const anchor = document.createElement("a"); anchor.href = url; anchor.download = item.name; anchor.textContent = `Unduh ${item.name}`; links.append(anchor);
        }
        status.replaceChildren(summary, links);
        status.hidden = false;
      } catch (error) { status.textContent = error.message || "Ekspor belum berhasil. Pastikan penyimpanan berkas browser tersedia."; status.hidden = false; status.classList.add("is-error"); }
      finally { button.disabled = false; button.textContent = "↓ Ekspor bahan ajar & latihan"; }
    });
    main.querySelectorAll("[data-manage-material]").forEach((button) => button.addEventListener("click", () => { openRoomEditorOnEnter = false; selectedMaterialId = button.dataset.manageMaterial; currentView = "material-room"; render(); }));
    main.querySelectorAll("[data-edit-material]").forEach((button) => button.addEventListener("click", () => { openRoomEditorOnEnter = true; selectedMaterialId = button.dataset.editMaterial; currentView = "material-room"; render(); }));
    main.querySelectorAll("[data-move-material]").forEach((button) => button.addEventListener("click", () => {
      const rooms = materials(); const index = Number(button.dataset.index); const next = index + (button.dataset.moveMaterial === "up" ? -1 : 1);
      if (next < 0 || next >= rooms.length) return;
      [rooms[index], rooms[next]] = [rooms[next], rooms[index]];
      try { store.write(keys.materials, rooms); window.dispatchEvent(new Event("learning-content-updated")); render(); }
      catch { announce("Urutan Bab belum dapat disimpan.", true); }
    }));
    const createRoomForm = main.querySelector("#create-material-room"); bindFileUploadControls(createRoomForm);
    createRoomForm.addEventListener("submit", async (event) => {
      event.preventDefault(); const form = event.currentTarget; if (!form.reportValidity()) return;
      const button = form.querySelector("button[type=submit]"); button.disabled = true;
      try {
        const file = form.elements.mapImage.files?.[0];
        if (file && !file.type.startsWith("image/")) throw new Error("Peta konsep harus berupa file gambar.");
        const mapImage = file ? await store.saveFile(file) : null;
        const room = { id: makeId(), title: form.elements.title.value.trim(), cp: form.elements.cp.value.trim(), mapImage, createdAt: new Date().toISOString(), submaterials: [] };
        store.write(keys.materials, [...materials(), room]);
        window.dispatchEvent(new Event("learning-content-updated"));
        selectedMaterialId = room.id; currentView = "material-room"; render();
      } catch (error) { announce(error.message || "Room materi belum dapat disimpan.", true); }
      finally { button.disabled = false; }
    });
  }

  async function renderMaterialRoom() {
    const room = materials().find((item) => item.id === selectedMaterialId);
    if (!room) { currentView = "materials"; render(); return; }
    const showRoomEditor = openRoomEditorOnEnter; openRoomEditorOnEnter = false;
    const mapURL = room.mapImage?.id ? await store.fileURL(room.mapImage.id) : "";
    main.innerHTML = `${pageHeader(room.title, "Kelola struktur Bab dan submateri yang akan dibaca siswa.", "MATERI")}
      <div class="teacher-breadcrumb-actions"><button class="teacher-text-button" data-back-materials>← Semua room materi</button><span class="room-published">Tampil di ruang siswa</span></div>
      <section class="teacher-panel material-room-overview"><div class="material-room-summary"><div><span class="eyebrow">BAB BESAR</span><h2>${escapeHTML(room.title)}</h2>${room.cp ? `<p><strong>CP</strong><br>${escapeHTML(room.cp)}</p>` : "<p class='muted-copy'>Capaian Pembelajaran belum diisi.</p>"}</div>${mapURL ? `<figure><img id="teacher-map-preview" src="${mapURL}" alt="Peta konsep ${escapeHTML(room.title)}"><figcaption>Peta konsep</figcaption></figure>` : `<div class="map-placeholder">Tambahkan peta konsep saat membuat room</div>`}</div></section>
      <details class="teacher-panel room-edit-panel" ${showRoomEditor ? "open" : ""}><summary>Edit judul, CP, atau peta konsep</summary><form id="edit-material-room" class="teacher-form"><label>Judul materi / Bab<input name="title" maxlength="160" required value="${escapeHTML(room.title)}"></label><label>Capaian Pembelajaran (CP)<textarea name="cp" rows="4" maxlength="3000">${escapeHTML(room.cp || "")}</textarea></label>${fileUploadField({ label: "Ganti gambar peta konsep (opsional)", name: "mapImage", accept: "image/*", currentFile: room.mapImage, removeName: "removeMap", hint: "Pilih file baru untuk mengganti gambar yang tersimpan." })}<p class="teacher-save-message" role="status" hidden></p><button class="teacher-primary" type="submit">Simpan perubahan</button></form></details>
      <section class="teacher-panel">${panelHeader("Submateri", "Tambahkan submateri tanpa batas sesuai urutan Bab.")}
        <form id="create-submaterial" class="inline-create-form"><label>Judul submateri<input name="title" required maxlength="160" placeholder="Contoh: Pengertian Gelombang Bunyi"></label><button class="teacher-primary" type="submit">＋ Tambahkan submateri</button></form>
        <div class="teacher-submaterial-list">${room.submaterials?.length ? room.submaterials.map((sub, index) => `<article class="teacher-sub-card"><span class="submaterial-index">${String(index + 1).padStart(2,"0")}</span><div><strong>${escapeHTML(sub.title)}</strong><small>${sub.blocks?.length || 0} bagian isi</small></div><div class="teacher-item-actions"><button type="button" class="teacher-text-button" data-move-sub="up" data-index="${index}" ${index === 0 ? "disabled" : ""}>↑ Geser</button><button type="button" class="teacher-text-button" data-move-sub="down" data-index="${index}" ${index === room.submaterials.length - 1 ? "disabled" : ""}>↓ Geser</button><button type="button" class="teacher-text-button" data-edit-sub="${escapeHTML(sub.id)}">Edit</button><button type="button" class="teacher-text-button danger-text" data-delete-sub="${escapeHTML(sub.id)}">Hapus</button><button class="teacher-secondary" data-manage-sub="${escapeHTML(sub.id)}">Kelola isi →</button></div></article>`).join("") : emptyState("Belum ada submateri", "Buat submateri pertama untuk menambahkan teks, gambar, video, lab virtual, atau LKPD.")}</div>
      </section>`;
    main.querySelector("[data-back-materials]").addEventListener("click", () => { currentView = "materials"; selectedMaterialId = null; render(); });
    const editRoomForm = main.querySelector("#edit-material-room"); bindFileUploadControls(editRoomForm);
    editRoomForm.addEventListener("submit", async (event) => {
      event.preventDefault(); const form = event.currentTarget; if (!form.reportValidity()) return;
      try {
        const rooms = materials(); const target = rooms.find((item) => item.id === room.id); if (!target) return;
        const file = form.elements.mapImage.files?.[0]; if (file && !file.type.startsWith("image/")) throw new Error("Peta konsep harus berupa file gambar.");
        target.title = form.elements.title.value.trim(); target.cp = form.elements.cp.value.trim();
        if (file) target.mapImage = await store.saveFile(file); else if (form.elements.removeMap?.checked) target.mapImage = null;
        store.write(keys.materials, rooms); window.dispatchEvent(new Event("learning-content-updated")); render();
      } catch (error) { announce(error.message || "Perubahan belum dapat disimpan.", true); }
    });
    main.querySelectorAll("[data-manage-sub]").forEach((button) => button.addEventListener("click", () => { selectedSubmaterialId = button.dataset.manageSub; currentView = "material-sub"; render(); }));
    main.querySelectorAll("[data-edit-sub]").forEach((button) => button.addEventListener("click", () => {
      const sub = room.submaterials.find((item) => item.id === button.dataset.editSub); if (!sub) return;
      const title = window.prompt("Edit judul submateri:", sub.title); if (title?.trim()) { sub.title = title.trim(); store.write(keys.materials, materials()); window.dispatchEvent(new Event("learning-content-updated")); render(); }
    }));
    main.querySelectorAll("[data-delete-sub]").forEach((button) => button.addEventListener("click", () => {
      const sub = room.submaterials.find((item) => item.id === button.dataset.deleteSub); if (!sub || !window.confirm(`Hapus submateri “${sub.title}” beserta seluruh isinya?`)) return;
      room.submaterials = room.submaterials.filter((item) => item.id !== sub.id); store.write(keys.materials, materials()); window.dispatchEvent(new Event("learning-content-updated")); render();
    }));
    main.querySelectorAll("[data-move-sub]").forEach((button) => button.addEventListener("click", () => {
      const index = Number(button.dataset.index); const next = index + (button.dataset.moveSub === "up" ? -1 : 1); if (next < 0 || next >= room.submaterials.length) return;
      [room.submaterials[index], room.submaterials[next]] = [room.submaterials[next], room.submaterials[index]]; store.write(keys.materials, materials()); window.dispatchEvent(new Event("learning-content-updated")); render();
    }));
    main.querySelector("#create-submaterial").addEventListener("submit", (event) => {
      event.preventDefault(); const title = event.currentTarget.elements.title.value.trim(); if (!title) return;
      const rooms = materials(); const target = rooms.find((item) => item.id === room.id); if (!target) return;
      const submaterial = { id: makeId(), title, blocks: [] }; target.submaterials.push(submaterial);
      store.write(keys.materials, rooms); window.dispatchEvent(new Event("learning-content-updated"));
      selectedSubmaterialId = submaterial.id; currentView = "material-sub"; render();
    });
  }

  function fileUploadField({ label, name = "file", accept = "", currentFile = null, required = false, removeName = "removeFile", hint = "" }) {
    const currentName = currentFile?.name || "";
    return `<div class="file-upload-control" data-file-upload data-current-name="${escapeHTML(currentName)}"><label>${escapeHTML(label)}<input type="file" name="${escapeHTML(name)}" ${accept ? `accept="${escapeHTML(accept)}"` : ""} ${required ? "required" : ""}></label><div class="file-upload-selection"><span data-file-status>${currentName ? `File tersimpan: ${escapeHTML(currentName)}` : "Belum ada file dipilih."}</span><button type="button" class="file-clear-button" data-clear-file hidden>Hapus pilihan</button></div>${currentName ? `<label class="checkbox-line file-remove-current"><input type="checkbox" name="${escapeHTML(removeName)}" data-remove-existing> Hapus file tersimpan</label>` : ""}${hint ? `<small>${escapeHTML(hint)}</small>` : ""}</div>`;
  }

  function bindFileUploadControls(root) {
    root.querySelectorAll("[data-file-upload]").forEach((control) => {
      const input = control.querySelector('input[type="file"]'); const status = control.querySelector("[data-file-status]"); const clearButton = control.querySelector("[data-clear-file]"); const removeExisting = control.querySelector("[data-remove-existing]");
      const currentName = control.dataset.currentName || "";
      const update = () => {
        const selectedFile = input.files?.[0];
        status.textContent = selectedFile ? `File dipilih: ${selectedFile.name}` : removeExisting?.checked ? "File tersimpan akan dihapus saat disimpan." : currentName ? `File tersimpan: ${currentName}` : "Belum ada file dipilih.";
        clearButton.hidden = !selectedFile;
      };
      input.addEventListener("change", () => { if (input.files?.length && removeExisting) removeExisting.checked = false; update(); });
      removeExisting?.addEventListener("change", () => { if (removeExisting.checked) input.value = ""; update(); });
      clearButton.addEventListener("click", () => { input.value = ""; update(); input.dispatchEvent(new Event("change", { bubbles: true })); });
    });
  }

  function labTableEditorMarkup(table, index) {
    const columns = table.columns?.length ? table.columns : ["Besaran X", "Besaran Y"];
    const options = (selectedIndex) => columns.map((column, columnIndex) => `<option value="${columnIndex}" ${columnIndex === selectedIndex ? "selected" : ""}>${escapeHTML(column || `Kolom ${columnIndex + 1}`)}</option>`).join("");
    return `<article class="lab-table-editor" data-lab-table="${index}"><div class="lab-table-editor-head"><strong>Tabel ${index + 1}</strong><button type="button" class="teacher-text-button danger-text" data-remove-lab-table="${index}">Hapus tabel</button></div><label>Judul tabel<input data-lab-table-title maxlength="120" value="${escapeHTML(table.title || `Tabel Pengamatan ${index + 1}`)}"></label><div class="lab-table-dimensions"><label>Jumlah kolom<input data-lab-column-count type="number" min="2" max="8" value="${columns.length}"></label><label>Jumlah baris pengamatan<input data-lab-row-count type="number" min="1" max="30" value="${Math.min(30, Math.max(1, Number(table.rowCount) || 5))}"></label></div><div class="lab-column-editor">${columns.map((column, columnIndex) => `<label>Nama kolom ${columnIndex + 1}<input data-lab-column="${columnIndex}" maxlength="60" value="${escapeHTML(column)}"></label>`).join("")}</div><label class="checkbox-line lab-graph-toggle"><input type="checkbox" data-lab-graph ${table.graph?.enabled ? "checked" : ""}> Buat grafik otomatis dari tabel ini</label><div class="lab-graph-fields" data-lab-graph-fields ${table.graph?.enabled ? "" : "hidden"}><label>Judul grafik<input data-lab-graph-title maxlength="120" value="${escapeHTML(table.graph?.title || `Grafik ${table.title || `Pengamatan ${index + 1}`}`)}"></label><div class="lab-table-dimensions"><label>Sumbu X<select data-lab-x>${options(table.graph?.xIndex ?? 0)}</select></label><label>Sumbu Y<select data-lab-y>${options(table.graph?.yIndex ?? 1)}</select></label></div></div></article>`;
  }

  function bindLabTableEditor(fields, block = null) {
    const root = fields.querySelector("[data-lab-tables]"); const addButton = fields.querySelector("[data-add-lab-table]");
    const tables = (block?.lab?.tables || []).map((table, index) => ({
      id: table.id || makeId(), title: table.title || `Tabel Pengamatan ${index + 1}`,
      rowCount: Math.min(30, Math.max(1, Number(table.rowCount) || 5)),
      columns: (table.columns?.length ? table.columns : ["Besaran X", "Besaran Y"]).slice(0, 8).map((column) => String(column || "")),
      graph: { enabled: Boolean(table.graph?.enabled), title: table.graph?.title || "", xIndex: Number(table.graph?.xIndex ?? 0), yIndex: Number(table.graph?.yIndex ?? 1) }
    }));
    const redraw = () => { root.innerHTML = tables.map((table, index) => labTableEditorMarkup(table, index)).join("") || `<p class="form-note">Belum ada tabel. Tabel pengamatan bersifat opsional.</p>`; root.__labTables = tables; };
    const getTable = (target) => tables[Number(target.closest("[data-lab-table]")?.dataset.labTable)];
    redraw();
    addButton.addEventListener("click", () => { const index = tables.length; tables.push({ id: makeId(), title: `Tabel Pengamatan ${index + 1}`, rowCount: 5, columns: ["Besaran X", "Besaran Y"], graph: { enabled: true, title: `Grafik Pengamatan ${index + 1}`, xIndex: 0, yIndex: 1 } }); redraw(); });
    root.addEventListener("click", (event) => { const remove = event.target.closest("[data-remove-lab-table]"); if (!remove) return; tables.splice(Number(remove.dataset.removeLabTable), 1); redraw(); });
    root.addEventListener("input", (event) => {
      const table = getTable(event.target); if (!table) return;
      if (event.target.matches("[data-lab-table-title]")) table.title = event.target.value;
      else if (event.target.matches("[data-lab-row-count]")) table.rowCount = Math.min(30, Math.max(1, Number(event.target.value) || 1));
      else if (event.target.matches("[data-lab-column]")) table.columns[Number(event.target.dataset.labColumn)] = event.target.value;
      else if (event.target.matches("[data-lab-graph-title]")) table.graph.title = event.target.value;
      const card = event.target.closest("[data-lab-table]");
      if (event.target.matches("[data-lab-column]")) card.querySelectorAll("[data-lab-x], [data-lab-y]").forEach((select) => { const previous = select.value; [...select.options].forEach((option, index) => { option.textContent = table.columns[index] || `Kolom ${index + 1}`; }); select.value = previous; });
    });
    root.addEventListener("change", (event) => {
      const table = getTable(event.target); if (!table) return;
      if (event.target.matches("[data-lab-column-count]")) {
        const count = Math.min(8, Math.max(2, Number(event.target.value) || 2));
        table.columns = Array.from({ length: count }, (_, index) => table.columns[index] || `Kolom ${index + 1}`);
        table.graph.xIndex = Math.min(table.graph.xIndex, count - 1); table.graph.yIndex = Math.min(table.graph.yIndex, count - 1);
        if (table.graph.xIndex === table.graph.yIndex) table.graph.yIndex = (table.graph.xIndex + 1) % count;
        redraw();
      } else if (event.target.matches("[data-lab-graph]")) {
        table.graph.enabled = event.target.checked; event.target.closest("[data-lab-table]").querySelector("[data-lab-graph-fields]").hidden = !table.graph.enabled;
      } else if (event.target.matches("[data-lab-x]")) { table.graph.xIndex = Number(event.target.value); if (table.graph.xIndex === table.graph.yIndex) table.graph.yIndex = (table.graph.xIndex + 1) % table.columns.length; redraw(); }
      else if (event.target.matches("[data-lab-y]")) { table.graph.yIndex = Number(event.target.value); if (table.graph.xIndex === table.graph.yIndex) table.graph.xIndex = (table.graph.yIndex + 1) % table.columns.length; redraw(); }
    });
  }

  function labFormFields(block = null) {
    const lab = block?.lab || {};
    const legacyInstructions = lab.instructions || "";
    return `<label>Teks pengantar (tampil pada submateri)<textarea name="labIntroText" rows="4" maxlength="3000" placeholder="Teks yang dibaca siswa sebelum membuka eksperimen">${escapeHTML(lab.introText || block?.text || legacyInstructions)}</textarea></label><label>Tujuan Percobaan<textarea name="labObjective" rows="3" maxlength="2000" placeholder="Tuliskan tujuan percobaan">${escapeHTML(lab.objective || "")}</textarea></label><label>Langkah / Petunjuk Percobaan<textarea name="labSteps" rows="5" maxlength="4000" placeholder="Tuliskan langkah atau petunjuk yang diikuti siswa setelah membuka simulasi">${escapeHTML(lab.steps ?? legacyInstructions)}</textarea></label><label>Link eksperimen / lab virtual<input name="url" type="url" value="${escapeHTML(block?.url || "")}" required placeholder="https://..."></label>${fileUploadField({ label: "File Lembar Kegiatan Peserta Didik (opsional)", currentFile: block?.file, hint: "Unggah atau ganti LKPD yang menyertai eksperimen ini." })}<div class="lab-table-builder"><div class="lab-table-builder-heading"><div><strong>Tabel Pengamatan / Percobaan</strong><small>Opsional. Tambahkan satu atau beberapa tabel dan tentukan kolom serta jumlah barisnya.</small></div><button type="button" class="teacher-secondary" data-add-lab-table>＋ Tambahkan tabel</button></div><div data-lab-tables></div></div><label>Perintah Analisis Hasil Percobaan<textarea name="labAnalysis" rows="4" maxlength="3000" placeholder="Tuliskan pertanyaan atau perintah analisis">${escapeHTML(lab.analysis || "")}</textarea></label>`;
  }

  function blockFormFields(type, block = null) {
    if (type === "text") return `<label>Isi teks / verbal</label>${richEditor("text", false, block?.html || escapeHTML(block?.text || ""))}`;
    if (type === "image") return `${fileUploadField({ label: "Unggah gambar", accept: "image/*", currentFile: block?.file, required: !block?.file })}<label>Keterangan / caption</label>${richEditor("caption", true, block?.captionHtml || escapeHTML(block?.caption || ""))}`;
    if (type === "video") return `${fileUploadField({ label: "Unggah video atau GIF animasi dari perangkat", accept: "video/*,.gif,image/gif", currentFile: block?.file, required: !block?.file, hint: "Video akan diputar dengan kontrol. GIF animasi akan tampil bergerak langsung di halaman siswa." })}<label>Caption video (opsional)</label>${richEditor("caption", true, block?.captionHtml || escapeHTML(block?.caption || ""))}`;
    if (type === "lab") return labFormFields(block);
    return fileUploadField({ label: "File Lembar Kegiatan Peserta Didik", currentFile: block?.file, required: !block?.file, hint: "PDF atau format dokumen lainnya." });
  }

  function renderBlockList(sub) {
    if (!sub.blocks?.length) return emptyState("Belum ada isi submateri", "Tambahkan blok isi dari formulir di samping.", "＋");
    return `<div class="teacher-block-list">${sub.blocks.map((block, index) => `<article id="teacher-block-${escapeHTML(block.id)}" class="teacher-block-item"><span class="block-order">${String(index + 1).padStart(2,"0")}</span><div><span class="question-type-tag">${escapeHTML(roleName(block.type))}</span><strong>${escapeHTML(block.title || block.file?.name || roleName(block.type))}</strong>${block.caption ? `<small>${escapeHTML(block.caption)}</small>` : ""}${block.text ? `<small>${escapeHTML(block.text.slice(0,120))}${block.text.length > 120 ? "…" : ""}</small>` : ""}${block.url ? `<small>${escapeHTML(block.url)}</small>` : ""}</div><div class="teacher-item-actions"><button type="button" class="teacher-text-button" data-move-block="up" data-index="${index}" ${index === 0 ? "disabled" : ""}>↑</button><button type="button" class="teacher-text-button" data-move-block="down" data-index="${index}" ${index === sub.blocks.length - 1 ? "disabled" : ""}>↓</button><button type="button" class="teacher-text-button" data-edit-block="${escapeHTML(block.id)}">Edit</button><button type="button" class="teacher-text-button danger-text" data-delete-block="${escapeHTML(block.id)}">Hapus</button></div></article>`).join("")}</div>`;
  }

  async function renderMaterialSubmaterial() {
    const room = materials().find((item) => item.id === selectedMaterialId);
    const sub = room?.submaterials?.find((item) => item.id === selectedSubmaterialId);
    if (!room || !sub) { currentView = room ? "material-room" : "materials"; render(); return; }
    let editingBlockId = null;
    main.innerHTML = `${pageHeader(sub.title, `Bab: ${room.title}`, "SUBMATERI")}
      <div class="teacher-breadcrumb-actions"><button class="teacher-text-button" data-back-room>← Kembali ke ${escapeHTML(room.title)}</button><span class="room-published">Perubahan tampil langsung untuk siswa</span></div>
      <div class="material-management-layout submaterial-editor-layout"><section class="teacher-panel">${panelHeader("Isi submateri", "Bagian ditampilkan kepada siswa sesuai urutan penambahan.")}${renderBlockList(sub)}</section>
        <section class="teacher-panel">${panelHeader("Tambahkan isi", "Pilih jenis isi, lengkapi bidangnya, lalu simpan.")}
          <form id="add-content-block" class="teacher-form"><label>Jenis isi<select name="type" id="content-type"><option value="text">Teks / verbal</option><option value="image">Gambar + caption</option><option value="video">Video</option><option value="lab">Eksperimen / lab virtual + LKPD</option><option value="lkpd">File Lembar Kegiatan Peserta Didik</option></select></label><label>Judul / label bagian (opsional)<input name="title" maxlength="160" placeholder="Contoh: Simulasi gelombang"></label><div id="content-fields">${blockFormFields("text")}</div><p class="teacher-save-message" role="status" hidden></p><button class="teacher-primary" type="submit">Tambahkan bagian →</button></form>
        </section></div>`;
    await renderLabSubmissionPanel(room, sub);
    main.querySelector("[data-back-room]").addEventListener("click", () => { currentView = "material-room"; render(); });
    const form = main.querySelector("#add-content-block"); const typeSelect = form.elements.type; const fields = form.querySelector("#content-fields");
    const bindBlockFields = (type, selected = null) => { fields.innerHTML = blockFormFields(type, selected); bindRichEditors(fields); bindFileUploadControls(fields); if (type === "lab") bindLabTableEditor(fields, selected); };
    typeSelect.addEventListener("change", () => bindBlockFields(typeSelect.value));
    bindRichEditors(fields);
    main.querySelectorAll("[data-move-block]").forEach((button) => button.addEventListener("click", () => {
      const rooms = materials(); const target = rooms.find((item) => item.id === room.id)?.submaterials.find((item) => item.id === sub.id); const index = Number(button.dataset.index); const next = index + (button.dataset.moveBlock === "up" ? -1 : 1);
      if (!target || next < 0 || next >= target.blocks.length) return; [target.blocks[index], target.blocks[next]] = [target.blocks[next], target.blocks[index]]; store.write(keys.materials, rooms); window.dispatchEvent(new Event("learning-content-updated")); render();
    }));
    main.querySelectorAll("[data-delete-block]").forEach((button) => button.addEventListener("click", () => {
      if (!window.confirm("Hapus bagian isi ini?")) return; const rooms = materials(); const target = rooms.find((item) => item.id === room.id)?.submaterials.find((item) => item.id === sub.id); if (!target) return; target.blocks = target.blocks.filter((item) => item.id !== button.dataset.deleteBlock); store.write(keys.materials, rooms); window.dispatchEvent(new Event("learning-content-updated")); render();
    }));
    main.querySelectorAll("[data-edit-block]").forEach((button) => button.addEventListener("click", () => {
      const selected = sub.blocks.find((item) => item.id === button.dataset.editBlock); if (!selected) return; editingBlockId = selected.id; typeSelect.value = selected.type; form.elements.title.value = selected.title || ""; bindBlockFields(selected.type, selected); form.querySelector("button[type=submit]").textContent = "Simpan perubahan →"; form.scrollIntoView({ behavior: "smooth", block: "center" });
    }));
    form.addEventListener("submit", async (event) => {
      event.preventDefault(); if (!form.reportValidity()) return;
      const type = typeSelect.value; const oldBlock = editingBlockId ? sub.blocks.find((item) => item.id === editingBlockId) : null; const block = { id: oldBlock?.id || makeId(), type, title: form.elements.title.value.trim() };
      const fileInput = form.querySelector('input[type="file"]'); const file = fileInput?.files?.[0] || null;
      try {
        if (type === "image" && file && !file.type.startsWith("image/")) throw new Error("Berkas harus berupa gambar.");
        const isGif = file && (file.type === "image/gif" || /\.gif$/i.test(file.name));
        if (type === "video" && file && !file.type.startsWith("video/") && !isGif) throw new Error("Berkas harus berupa video atau GIF animasi.");
        if (type === "text") { const editor = fields.querySelector('[data-editor-body="text"]'); if (!editor.innerText.trim()) throw new Error("Isi teks materi terlebih dahulu."); block.html = editor.innerHTML; block.text = editor.innerText.trim(); }
        if (type === "image") { if (file) block.file = await store.saveFile(file); else block.file = form.elements.removeFile?.checked ? null : oldBlock?.file; if (!block.file) throw new Error("Pilih gambar materi atau gambar pengganti."); const editor = fields.querySelector('[data-editor-body="caption"]'); block.captionHtml = editor.innerHTML; block.caption = editor.innerText.trim(); }
        if (type === "video") {
          if (file) block.file = await store.saveFile(file); else block.file = form.elements.removeFile?.checked ? null : oldBlock?.file;
          if (!block.file) throw new Error("Pilih file video terlebih dahulu.");
          const captionEditor = fields.querySelector('[data-editor-body="caption"]'); block.captionHtml = captionEditor.innerHTML; block.caption = captionEditor.innerText.trim();
        }
        if (type === "lab") {
          block.url = webURL(form.elements.url.value);
          if (file) block.file = await store.saveFile(file); else if (form.elements.removeFile?.checked) block.file = null; else if (oldBlock?.file) block.file = oldBlock.file;
          const tableRoot = fields.querySelector("[data-lab-tables]");
          block.text = form.elements.labIntroText.value.trim();
          block.lab = {
            introText: block.text,
            steps: form.elements.labSteps.value.trim(),
            objective: form.elements.labObjective.value.trim(),
            analysis: form.elements.labAnalysis.value.trim(),
            tables: (tableRoot?.__labTables || []).map((table) => ({
              id: table.id || makeId(), title: table.title.trim() || "Tabel Pengamatan",
              rowCount: Math.min(30, Math.max(1, Number(table.rowCount) || 1)),
              columns: table.columns.map((column, index) => column.trim() || `Kolom ${index + 1}`),
              graph: { enabled: Boolean(table.graph.enabled), title: table.graph.title.trim() || `Grafik ${table.title.trim() || "Pengamatan"}`, xIndex: Number(table.graph.xIndex), yIndex: Number(table.graph.yIndex) }
            }))
          };
        }
        if (type === "lkpd") { if (file) block.file = await store.saveFile(file); else block.file = form.elements.removeFile?.checked ? null : oldBlock?.file; if (!block.file) throw new Error("Pilih berkas LKPD atau berkas pengganti."); }
        const rooms = materials(); const targetRoom = rooms.find((item) => item.id === room.id); const targetSub = targetRoom?.submaterials.find((item) => item.id === sub.id);
        if (!targetSub) throw new Error("Submateri tidak ditemukan.");
        if (editingBlockId) targetSub.blocks.splice(targetSub.blocks.findIndex((item) => item.id === editingBlockId), 1, block); else targetSub.blocks.push(block);
        store.write(keys.materials, rooms); window.dispatchEvent(new Event("learning-content-updated"));
        currentView = "material-sub"; render();
      } catch (error) { announce(error.message || "Bagian materi belum dapat disimpan.", true); }
    });
  }

  function renderAssessmentRoomList() {
    const rooms = assessments();
    main.innerHTML = `${pageHeader("Room soal dan evaluasi", "Buat room evaluasi terpisah, lalu tambahkan soal pilihan ganda dan uraian.")}
      <div class="material-management-layout"><section class="teacher-panel">${panelHeader("Room evaluasi", "Room akan terlihat oleh siswa setelah dibuat.")}
        <div class="teacher-room-list">${rooms.length ? rooms.map((room, index) => `<article class="teacher-room-card assessment-teacher-room"><div class="teacher-room-card-icon">${String(index + 1).padStart(2,"0")}</div><div class="teacher-room-card-info"><span class="room-card-kicker">SOAL &amp; EVALUASI</span><h3>${escapeHTML(room.title)}</h3><p>${room.questions?.length || 0} soal</p></div><button class="teacher-secondary" data-manage-assessment="${escapeHTML(room.id)}">Kelola room →</button></article>`).join("") : emptyState("Belum ada room soal", "Buat room evaluasi untuk mulai menambahkan pertanyaan.", "✓")}</div>
      </section><section class="teacher-panel">${panelHeader("Buat room soal", "Judul dan petunjuk akan ditampilkan kepada siswa.")}
        <form id="create-assessment-room" class="teacher-form"><label>Judul room soal / evaluasi<input name="title" required maxlength="160" placeholder="Contoh: Evaluasi Gelombang Bunyi"></label><label>Petunjuk pengerjaan (opsional)</label>${richEditor("instructions")}<p class="teacher-save-message" role="status" hidden></p><button class="teacher-primary" type="submit">Buat room soal →</button></form>
      </section></div>`;
    const createForm = main.querySelector("#create-assessment-room"); bindRichEditors(createForm);
    main.querySelectorAll("[data-manage-assessment]").forEach((button) => button.addEventListener("click", () => { selectedAssessmentId = button.dataset.manageAssessment; currentView = "assessment-room"; render(); }));
    main.querySelector("#create-assessment-room").addEventListener("submit", (event) => {
      event.preventDefault(); const form = event.currentTarget; if (!form.reportValidity()) return;
      const instructionsEditor = form.querySelector('[data-editor-body="instructions"]'); const instructionText = instructionsEditor.innerText.trim();
      const room = { id: makeId(), title: form.elements.title.value.trim(), instructions: instructionText, instructionsHtml: instructionText ? instructionsEditor.innerHTML : "", createdAt: new Date().toISOString(), questions: [] };
      try { store.write(keys.assessments, [...assessments(), room]); window.dispatchEvent(new Event("learning-content-updated")); selectedAssessmentId = room.id; currentView = "assessment-room"; render(); }
      catch { announce("Room soal belum dapat disimpan. Periksa penyimpanan browser.", true); }
    });
  }

  function questionFormFields(type, question = null) {
    if (type === "mcq") return `<div class="question-mode-fields"><label>Skor maksimum<input name="maxScore" type="number" min="1" max="100" step="0.5" value="${escapeHTML(question?.maxScore ?? 1)}" required></label><div class="mode-heading"><strong>Lima opsi jawaban</strong><span>Kunci benar memperoleh skor maksimum.</span></div>${[0,1,2,3,4].map((index) => `<div class="option-editor"><span class="option-letter">${String.fromCharCode(65+index)}</span><input name="option${index}" required maxlength="500" placeholder="Isi opsi ${String.fromCharCode(65+index)}" value="${escapeHTML(question?.options?.[index] || "")}"><label class="correct-choice"><input type="radio" name="correctOption" value="${index}" ${Number(question?.answerIndex || 0)===index?"checked":""}><span>${Number(question?.answerIndex || 0)===index?`Benar · ${question?.maxScore ?? 1} poin`:"Salah · 0 poin"}</span></label></div>`).join("")}<p class="form-note">Opsi yang tidak dipilih sebagai kunci dinilai 0 poin.</p></div>`;
    const legacyImage = question?.responseMode === "image";
    const selectedMode = legacyImage ? "legacy-image" : (question?.essayMode || "long");
    return `<div class="question-mode-fields"><label>Bentuk jawaban uraian<select name="essayMode"><option value="long" ${selectedMode==="long"?"selected":""}>Jawaban Panjang (teks)</option><option value="calculation" ${selectedMode==="calculation"?"selected":""}>Soal Hitungan (teks dan file jawaban)</option>${legacyImage?'<option value="legacy-image" selected>Unggah gambar (mode lama)</option>':""}</select></label><label>Skor maksimum<input name="maxScore" type="number" min="1" max="100" step="0.5" value="${escapeHTML(question?.maxScore ?? 10)}" required></label><p class="form-note">Jawaban uraian dinilai guru dengan memasukkan angka.</p><div class="calculation-answer-note" data-calculation-note ${selectedMode!=="calculation"?"hidden":""}>Siswa wajib mengisi jawaban teks dan mengunggah File Jawaban / Dokumen.</div></div>`;
  }

  async function renderAssessmentRoom() {
    const room = assessments().find((item) => item.id === selectedAssessmentId);
    if (!room) { currentView = "assessments"; render(); return; }
    const questionsHTML = [];
    for (const [index, question] of room.questions.entries()) {
      let imagePreview = "";
      if (question.image?.id) { const url = await store.fileURL(question.image.id); if (url) imagePreview = `<img class="teacher-question-image" src="${url}" alt="Gambar soal">${question.image.caption ? `<small>${escapeHTML(question.image.caption)}</small>` : ""}`; }
      const answerLine = question.type === "mcq" ? `<small>Nilai otomatis · maks. ${question.maxScore ?? 1} poin</small><div class="teacher-question-options">${question.options.map((option, optionIndex) => `<span class="${optionIndex===question.answerIndex?"is-correct":""}">${String.fromCharCode(65+optionIndex)}. ${escapeHTML(option)} ${optionIndex===question.answerIndex?`· Benar ${question.maxScore ?? 1} poin`:"· Salah 0 poin"}</span>`).join("")}</div>` : `<small>Uraian · ${question.responseMode === "image" ? "unggah gambar (format lama)" : (question.essayMode === "calculation" ? "teks dan file jawaban" : "jawaban panjang / teks")} · maks. ${question.maxScore} poin</small>`;
      const promptMarkup = question.promptHtml ? normalizePastedHTML(question.promptHtml) : escapeHTML(question.prompt);
      questionsHTML.push(`<article class="teacher-block-item assessment-question-item"><span class="block-order">${String(index+1).padStart(2,"0")}</span><div class="question-card-content"><span class="question-type-tag ${question.type}">${question.type === "mcq" ? "Pilihan ganda" : "Uraian"}</span><div class="teacher-question-prompt rich-content">${promptMarkup}</div>${imagePreview}${answerLine}</div><div class="teacher-item-actions question-item-actions"><button type="button" class="question-icon-button" data-edit-question="${escapeHTML(question.id)}" title="Edit soal" aria-label="Edit soal ${index+1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button type="button" class="question-icon-button danger" data-delete-question="${escapeHTML(question.id)}" title="Hapus soal" aria-label="Hapus soal ${index+1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg></button></div></article>`);
    }
    main.innerHTML = `${pageHeader(room.title, "Kelola petunjuk dan soal evaluasi siswa.", "ROOM SOAL")}
      <div class="teacher-breadcrumb-actions"><button class="teacher-text-button" data-back-assessments>← Semua room soal</button><span class="room-published">Tampil di ruang siswa</span></div>
      <details class="teacher-panel assessment-instructions-editor"><summary>Edit judul dan petunjuk room</summary><form id="edit-assessment-room" class="teacher-form"><label>Judul room soal / evaluasi<input name="title" required maxlength="160" value="${escapeHTML(room.title)}"></label><label>Petunjuk pengerjaan (opsional)</label>${richEditor("roomInstructions", false, room.instructionsHtml || escapeHTML(room.instructions || ""))}<p class="teacher-save-message" role="status" hidden></p><button class="teacher-primary" type="submit">Simpan judul dan petunjuk</button></form></details>
      <div class="material-management-layout"><section class="teacher-panel">${panelHeader("Daftar soal", "Soal tampil berurutan di satu lembar pengerjaan siswa.")}${questionsHTML.length ? `<div class="teacher-block-list">${questionsHTML.join("")}</div>` : emptyState("Room belum memiliki soal", "Tambahkan soal pertama melalui formulir.", "＋")}</section>
      <section class="teacher-panel">${panelHeader("Tambahkan soal", "Pilih bentuk soal dan isi pertanyaannya.")}
        <form id="add-question" class="teacher-form"><label>Jenis soal<select name="type" id="room-question-type"><option value="mcq">Pilihan ganda</option><option value="essay">Uraian</option></select></label><label>Isi soal</label>${richEditor("prompt")}<div class="form-note">Gunakan tombol ∑ Persamaan untuk simbol, pangkat, pecahan, akar, dan struktur matematika.</div><div id="prompt-image-field">${fileUploadField({ label: "Gambar pada soal (opsional, maksimal 1 MB)", name: "promptImage", accept: "image/*", hint: "Format gambar, maksimal 1 MB." })}</div><label>Caption gambar (opsional)<input name="imageCaption" maxlength="600" placeholder="Keterangan gambar"></label><div id="room-question-fields">${questionFormFields("mcq")}</div><p class="teacher-save-message" role="status" hidden></p><div class="question-form-actions"><button class="teacher-primary" type="submit">Tambahkan soal →</button><button class="teacher-secondary" type="button" data-cancel-question-edit hidden>Batalkan edit</button></div></form></section></div>`;
    const editRoomForm = main.querySelector("#edit-assessment-room"); bindRichEditors(editRoomForm);
    editRoomForm.addEventListener("submit", (event) => {
      event.preventDefault(); if (!editRoomForm.reportValidity()) return;
      const editor = editRoomForm.querySelector('[data-editor-body="roomInstructions"]');
      const rooms = assessments(); const target = rooms.find((item) => item.id === room.id); if (!target) return;
      target.title = editRoomForm.elements.title.value.trim(); target.instructions = editor.innerText.trim(); target.instructionsHtml = target.instructions ? editor.innerHTML : "";
      try { store.write(keys.assessments, rooms); window.dispatchEvent(new Event("learning-content-updated")); render(); }
      catch { const message = editRoomForm.querySelector(".teacher-save-message"); message.textContent = "Petunjuk belum dapat disimpan. Periksa penyimpanan browser."; message.hidden = false; message.classList.add("is-error"); }
    });
    main.querySelector("[data-back-assessments]").addEventListener("click", () => { currentView = "assessments"; selectedAssessmentId = null; render(); });
    const form = main.querySelector("#add-question"); bindFileUploadControls(form); bindRichEditors(form); const typeSelect = form.elements.type; const fields = form.querySelector("#room-question-fields"); const imageField = form.querySelector("#prompt-image-field"); const promptEditor = form.querySelector('[data-editor-body="prompt"]'); const formMessage = form.querySelector(".teacher-save-message"); const questionPanelTitle = form.closest(".teacher-panel").querySelector(".teacher-panel-head h2"); let editingQuestionId = null;
    typeSelect.addEventListener("change", () => { fields.innerHTML = questionFormFields(typeSelect.value); if (typeSelect.value === "essay") fields.querySelector('[name="essayMode"]')?.dispatchEvent(new Event("change", { bubbles: true })); });
    const updateEssayMode = () => {
      const mode = fields.querySelector('[name="essayMode"]')?.value;
      const note = fields.querySelector("[data-calculation-note]"); if (note) note.hidden = mode !== "calculation";
    };
    fields.addEventListener("change", (event) => { if (event.target.name === "essayMode") updateEssayMode(); });
    const updateKeyLabels = () => { const selected = Number(form.querySelector('[name="correctOption"]:checked')?.value || 0); const maxScore = Number(form.querySelector('[name="maxScore"]')?.value || 1); form.querySelectorAll(".correct-choice span").forEach((span, i) => { span.textContent = selected === i ? `Benar · ${maxScore} poin` : "Salah · 0 poin"; }); };
    form.addEventListener("input", (event) => { if (event.target.name === "maxScore") updateKeyLabels(); });
    form.addEventListener("change", (event) => { if (event.target.name === "correctOption") updateKeyLabels(); });
    const resetQuestionForm = () => {
      editingQuestionId = null; form.reset(); typeSelect.value = "mcq"; promptEditor.replaceChildren();
      fields.innerHTML = questionFormFields("mcq");
      imageField.innerHTML = fileUploadField({ label: "Gambar pada soal (opsional, maksimal 1 MB)", name: "promptImage", accept: "image/*", hint: "Format gambar, maksimal 1 MB." }); bindFileUploadControls(imageField);
      form.elements.imageCaption.value = ""; form.querySelector('[type="submit"]').textContent = "Tambahkan soal →"; form.querySelector("[data-cancel-question-edit]").hidden = true; questionPanelTitle.textContent = "Tambahkan soal";
      formMessage.hidden = true; formMessage.textContent = ""; formMessage.classList.remove("is-error");
    };
    const beginQuestionEdit = (question) => {
      editingQuestionId = question.id; typeSelect.value = question.type; fields.innerHTML = questionFormFields(question.type, question);
      promptEditor.innerHTML = normalizePastedHTML(question.promptHtml || escapeHTML(question.prompt || ""));
      imageField.innerHTML = fileUploadField({ label: "Gambar pada soal (opsional, maksimal 1 MB)", name: "promptImage", accept: "image/*", currentFile: question.image, hint: "Unggah gambar pengganti atau hapus gambar yang tersimpan." }); bindFileUploadControls(imageField);
      form.elements.imageCaption.value = question.image?.caption || ""; form.querySelector('[type="submit"]').textContent = "Simpan perubahan →"; form.querySelector("[data-cancel-question-edit]").hidden = false; questionPanelTitle.textContent = "Edit soal";
      if (question.type === "essay" && question.responseMode === "image") fields.querySelector('[name="essayMode"]').value = "legacy-image";
      if (question.type === "essay") updateEssayMode(); else updateKeyLabels();
      formMessage.hidden = true; formMessage.textContent = ""; form.scrollIntoView({ behavior: "smooth", block: "center" }); promptEditor.focus();
    };
    main.querySelectorAll("[data-edit-question]").forEach((button) => button.addEventListener("click", () => {
      const question = room.questions.find((item) => item.id === button.dataset.editQuestion); if (question) beginQuestionEdit(question);
    }));
    main.querySelectorAll("[data-delete-question]").forEach((button) => button.addEventListener("click", () => {
      const questionId = button.dataset.deleteQuestion; const question = room.questions.find((item) => item.id === questionId);
      if (!question || !window.confirm("Hapus soal ini dari room?")) return;
      const rooms = assessments(); const target = rooms.find((item) => item.id === room.id); if (!target) return;
      target.questions = target.questions.filter((item) => item.id !== questionId);
      try {
        store.write(keys.assessments, rooms);
        window.dispatchEvent(new Event("learning-content-updated"));
        if (editingQuestionId === questionId) resetQuestionForm();
        render();
      } catch { announce("Soal belum dapat dihapus. Periksa penyimpanan browser.", true); }
    }));
    form.querySelector("[data-cancel-question-edit]").addEventListener("click", resetQuestionForm);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!promptEditor.innerText.trim()) { formMessage.textContent = "Isi soal terlebih dahulu."; formMessage.hidden = false; formMessage.classList.add("is-error"); promptEditor.focus(); return; }
      if (promptEditor.innerText.trim().length > 3000) { formMessage.textContent = "Isi soal maksimal 3.000 karakter."; formMessage.hidden = false; formMessage.classList.add("is-error"); promptEditor.focus(); return; }
      if (!form.reportValidity()) return;
      const type = typeSelect.value; const data = new FormData(form); const promptImageFile = form.elements.promptImage.files?.[0]; const oldQuestion = editingQuestionId ? room.questions.find((item) => item.id === editingQuestionId) : null;
      try {
        if (promptImageFile && (!promptImageFile.type.startsWith("image/") || promptImageFile.size > IMAGE_LIMIT)) throw new Error("Gambar soal harus berupa gambar dengan ukuran maksimal 1 MB.");
        let image = null;
        if (promptImageFile) image = { ...await store.saveFile(promptImageFile), caption: form.elements.imageCaption.value.trim() };
        else if (oldQuestion?.image && !form.elements.removeFile?.checked) image = { ...oldQuestion.image, caption: form.elements.imageCaption.value.trim() };
        const question = { id: oldQuestion?.id || makeId(), type, prompt: promptEditor.innerText.trim(), promptHtml: promptEditor.innerHTML, image, createdAt: oldQuestion?.createdAt || new Date().toISOString(), ...(oldQuestion ? { updatedAt: new Date().toISOString() } : {}) };
        if (type === "mcq") {
          question.options = [0,1,2,3,4].map((i) => String(data.get(`option${i}`)).trim());
          question.answerIndex = Number(data.get("correctOption")); question.maxScore = Number(data.get("maxScore") || 1);
        } else {
          const selectedEssayMode = String(data.get("essayMode") || "long");
          if (selectedEssayMode === "legacy-image") { question.essayMode = undefined; question.responseMode = "image"; }
          else { question.essayMode = selectedEssayMode; question.responseMode = "text"; }
          question.maxScore = Number(data.get("maxScore"));
        }
        const rooms = assessments(); const target = rooms.find((item) => item.id === room.id); if (!target) throw new Error("Room soal tidak ditemukan.");
        if (editingQuestionId) { const questionIndex = target.questions.findIndex((item) => item.id === editingQuestionId); if (questionIndex < 0) throw new Error("Soal yang diedit tidak ditemukan."); target.questions.splice(questionIndex, 1, question); }
        else target.questions.push(question);
        store.write(keys.assessments, rooms); window.dispatchEvent(new Event("learning-content-updated")); currentView = "assessment-room"; render();
      } catch (error) { formMessage.textContent = error.message || "Soal belum dapat disimpan."; formMessage.hidden = false; formMessage.classList.add("is-error"); }
    });
  }

  function studentSummary(room, submission) {
    const max = (room.questions || []).reduce((sum, question) => sum + Number(question.maxScore ?? (question.type === "mcq" ? 1 : 10)), 0);
    let earned = 0; let pending = 0;
    for (const question of room.questions || []) {
      const answer = submission.answers.find((item) => item.questionId === question.id);
      if (!answer) { pending++; continue; }
      if (question.type === "mcq") earned += Number(answer.answerIndex) === Number(question.answerIndex) ? Number(question.maxScore ?? 1) : 0;
      else if (answer.score == null) pending++;
      else earned += Number(answer.score);
    }
    return { max, earned, pending, percent: max ? earned / max * 100 : 0 };
  }

  async function renderSubmissionCard(room, submission) {
    const accounts = store.read(keys.accounts); const student = accounts.find((item) => item.username === submission.username);
    const score = studentSummary(room, submission);
    const answerCards = [];
    for (const question of room.questions || []) {
      const answer = submission.answers.find((item) => item.questionId === question.id);
      if (!answer) continue;
      const studentAnswer = question.type === "mcq" ? Number(answer.answerIndex) : null;
      const isCorrect = question.type === "mcq" && studentAnswer === Number(question.answerIndex);
      let content = ""; let grade = "";
      if (question.type === "mcq") {
        content = `<div class="submitted-answer"><span class="answer-label">Jawaban siswa</span><strong>${String.fromCharCode(65+studentAnswer)}. ${escapeHTML(question.options[studentAnswer])}</strong><span class="answer-result ${isCorrect?"correct":"incorrect"}">${isCorrect?`Benar · ${question.maxScore ?? 1} poin`:"Salah · 0 poin"}</span><details class="answer-key"><summary>Lihat kunci jawaban</summary><span>${String.fromCharCode(65+question.answerIndex)}. ${escapeHTML(question.options[question.answerIndex])}</span></details></div>`;
      } else if (question.responseMode === "image") {
        const url = answer.image?.id ? await store.fileURL(answer.image.id) : "";
        content = url ? `<div class="submitted-answer"><span class="answer-label">Gambar jawaban (maks. 1 MB)</span><img class="student-answer-image" src="${url}" alt="Jawaban gambar ${escapeHTML(student?.firstName || submission.username)}"></div>` : `<p class="answer-unavailable">Gambar jawaban tidak tersedia.</p>`;
      } else {
        const answerFileURL = answer.file?.id ? await store.fileURL(answer.file.id) : "";
        const attachment = answerFileURL ? `<a class="submitted-answer-file" href="${escapeHTML(answerFileURL)}" download="${escapeHTML(answer.file.name || "Jawaban siswa")}">Unduh file jawaban: ${escapeHTML(answer.file.name || "Berkas")}</a>` : "";
        content = `<div class="submitted-answer"><span class="answer-label">${question.essayMode === "calculation" ? "Jawaban teks dan file" : "Jawaban uraian"}</span><p>${escapeHTML(answer.answerText || "—")}</p>${attachment}</div>`;
      }
      if (question.type === "essay") grade = `<form class="grade-form" data-submission="${escapeHTML(submission.id)}" data-question="${escapeHTML(question.id)}"><label>Nilai <span>(maks. ${question.maxScore} poin)</span><input name="score" type="number" min="0" max="${question.maxScore}" step="0.5" value="${answer.score ?? ""}" required placeholder="0–${question.maxScore}"></label><button class="teacher-primary" type="submit">${answer.score == null?"Simpan nilai":"Perbarui nilai"}</button><small>${answer.score == null?"Belum dinilai":`Dinilai ${escapeHTML(dateText(answer.gradedAt))}`}</small></form>`;
      const promptMarkup = question.promptHtml ? normalizePastedHTML(question.promptHtml) : escapeHTML(question.prompt);
      answerCards.push(`<article class="response-question-card"><div class="response-question"><span>SOAL ${escapeHTML(question.type === "mcq" ? "PILIHAN GANDA" : "URAIAN")}</span><div class="response-question-prompt rich-content">${promptMarkup}</div></div>${content}${grade}</article>`);
    }
    return `<section class="student-submission-card"><div class="submission-card-head"><div><strong>${escapeHTML(`${student?.firstName || ""} ${student?.lastName || ""}`.trim() || submission.studentName || submission.username)}</strong><small>${escapeHTML(submission.username)} · Dikumpulkan ${escapeHTML(dateText(submission.submittedAt))}</small></div><div class="submission-score"><strong>${score.percent.toFixed(1).replace(".",",")}%</strong><span>${score.pending ? "Nilai sementara · " : ""}${score.earned} / ${score.max} poin${score.pending ? ` · ${score.pending} uraian menunggu` : ""}</span></div></div><div class="submission-answers">${answerCards.join("")}</div></section>`;
  }

  async function renderResults() {
    const rooms = assessments(); const allSubmissions = submissions().slice().sort((a,b) => new Date(b.submittedAt)-new Date(a.submittedAt));
    main.innerHTML = `${pageHeader("Jawaban dan penilaian", "Tinjau semua pengumpulan siswa. Pilihan ganda dinilai otomatis dan uraian dinilai dengan angka.")}
      <section class="teacher-panel">${panelHeader("Rumus nilai", "Persentase dihitung per room evaluasi sesuai skor semua soal.")}<div class="score-formula">(Skor yang diperoleh / Skor maksimal) × 100</div></section>
      <section class="teacher-panel">${panelHeader("Pilih room evaluasi", "Jawaban dikelompokkan berdasarkan room soal.", `<select id="results-room-filter" class="teacher-filter"><option value="">Semua room</option>${rooms.map((room) => `<option value="${escapeHTML(room.id)}">${escapeHTML(room.title)}</option>`).join("")}</select>`)}<div id="results-container"></div></section>`;
    const container = main.querySelector("#results-container");
    async function fill(roomId = "") {
      const selectedRooms = roomId ? rooms.filter((room) => room.id === roomId) : rooms;
      const output = [];
      for (const room of selectedRooms) {
        const roomSubmissions = allSubmissions.filter((submission) => submission.roomId === room.id);
        output.push(`<div class="results-room-heading"><h3>${escapeHTML(room.title)}</h3><span>${roomSubmissions.length} pengumpulan</span></div>`);
        if (!roomSubmissions.length) output.push(emptyState("Belum ada jawaban", "Pengumpulan siswa untuk room ini akan muncul di sini.", "✓"));
        for (const submission of roomSubmissions) output.push(await renderSubmissionCard(room, submission));
      }
      container.innerHTML = output.length ? output.join("") : emptyState("Belum ada room evaluasi", "Buat room soal untuk mengumpulkan jawaban siswa.", "✓");
      bindGradeForms(container);
    }
    await fill();
    main.querySelector("#results-room-filter").addEventListener("change", (event) => fill(event.target.value));
  }

  function bindGradeForms(container) {
    container.querySelectorAll(".grade-form").forEach((form) => form.addEventListener("submit", (event) => {
      event.preventDefault(); if (!form.reportValidity()) return;
      const submission = submissions().find((item) => item.id === form.dataset.submission);
      const answer = submission?.answers.find((item) => item.questionId === form.dataset.question);
      const room = assessments().find((item) => item.id === submission?.roomId);
      const question = room?.questions.find((item) => item.id === form.dataset.question);
      const score = Number(new FormData(form).get("score"));
      if (!answer || !question || score < 0 || score > question.maxScore) return;
      answer.score = score; answer.gradedAt = new Date().toISOString(); answer.gradedBy = currentTeacher?.username || "guru";
      store.write(keys.submissions, submissions().map((item) => item.id === submission.id ? submission : item));
      window.dispatchEvent(new Event("learning-content-updated")); currentView = "results"; render();
    }));
  }

  async function render() {
    renderTeacherOutline();
    setActiveNav();
    if (currentView === "activity") renderActivities();
    else if (currentView === "materials") renderMaterials();
    else if (currentView === "material-room") await renderMaterialRoom();
    else if (currentView === "material-sub") await renderMaterialSubmaterial();
    else if (currentView === "assessments") renderAssessmentRoomList();
    else if (currentView === "assessment-room") await renderAssessmentRoom();
    else if (currentView === "results") await renderResults();
    else renderOverview();
  }

  window.addEventListener("gelombang-account-change", (event) => {
    if (event.detail?.role === "teacher") { currentTeacher = event.detail; currentView = "overview"; render(); }
  });
  window.addEventListener("storage", (event) => {
    if (![keys.materials, keys.assessments, keys.submissions, keys.activities, keys.labSubmissions].includes(event.key) || document.getElementById("teacher-site").hidden) return;
    if (event.key === keys.activities && currentView === "material-sub") return;
    if (event.key === keys.labSubmissions && currentView === "material-sub") {
      main.querySelector(".lab-submissions-panel")?.remove();
      const room = materials().find((item) => item.id === selectedMaterialId); const sub = room?.submaterials?.find((item) => item.id === selectedSubmaterialId);
      if (room && sub) renderLabSubmissionPanel(room, sub);
    } else render();
  });
})();
