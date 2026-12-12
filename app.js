(() => {
  const store = window.LearningStore;
  const { keys } = store;
  const page = document.getElementById("main-content");
  const nav = document.getElementById("lesson-nav");
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const progressBar = document.getElementById("progress-bar");
  const progressLabel = document.getElementById("progress-label");
  const visitedLabel = document.getElementById("visited-label");
  const IMAGE_LIMIT = 1_000_000;
  const LAB_REPORT_LIMIT = 5 * 1024 * 1024;
  let pendingOutlineAnchor = "";
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const materials = () => store.read(keys.materials);
  const assessments = () => store.read(keys.assessments);
  const submissions = () => store.read(keys.submissions);
  const hash = () => decodeURIComponent(location.hash || "#beranda").replace(/^#/, "");

  function routeTo(route) { location.hash = route || "beranda"; closeMenu(); }
  function closeMenu() {
    sidebar.classList.remove("open"); backdrop.classList.remove("show");
    document.getElementById("menu-toggle").setAttribute("aria-expanded", "false");
  }
  function openMenu() {
    sidebar.classList.add("open"); backdrop.classList.add("show");
    document.getElementById("menu-toggle").setAttribute("aria-expanded", "true");
  }

  function progressKey() {
    const account = store.currentAccount();
    return `gelombang-bunyi-progress:${account?.username || "lokal"}`;
  }
  function visitedMaterials() {
    try { return new Set(JSON.parse(localStorage.getItem(progressKey()) || "[]")); }
    catch { return new Set(); }
  }
  function markMaterialVisited(id) {
    const visited = visitedMaterials(); visited.add(id);
    try { localStorage.setItem(progressKey(), JSON.stringify([...visited])); } catch { /* Continue this session without stored progress. */ }
    updateProgress();
  }
  function updateProgress() {
    const all = materials(); const visited = visitedMaterials();
    const percent = all.length ? Math.round((all.filter((room) => visited.has(room.id)).length / all.length) * 100) : 0;
    progressBar.style.width = `${percent}%`;
    progressLabel.textContent = `Progres materi ${percent}%`;
    visitedLabel.textContent = `${all.filter((room) => visited.has(room.id)).length} dari ${all.length} materi dibuka`;
  }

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
  function submaterialLabel(sub, index) {
    return /^[A-Z]\.\s+/.test(sub.title || "") ? sub.title : `${alphaLabel(index)}. ${sub.title}`;
  }
  function roomOutline(room) {
    return (room.submaterials || []).map((sub, subIndex) => {
      const items = [];
      for (const block of sub.blocks || []) {
        if (conceptLevel(block.title) > 0) items.push({ label: block.title.trim(), level: conceptLevel(block.title), anchor: `student-block-${block.id}` });
        if (block.type === "text") conceptRows(block).forEach(({ text, index }) => {
          const level = conceptLevel(text); if (level) items.push({ label: text, level, anchor: `concept-${block.id}-${index}` });
        });
      }
      return { sub, label: submaterialLabel(sub, subIndex), items };
    });
  }

  function makeNav() {
    const rooms = materials(); const tests = assessments(); const routeParts = hash().split("/");
    const routeType = routeParts[0]; const currentRoomId = ["materi", "eksperimen"].includes(routeType) ? routeParts[1] || "" : ""; const currentSubId = ["materi", "eksperimen"].includes(routeType) ? routeParts[2] || "" : "";
    nav.innerHTML = `<button class="nav-link" data-route="beranda"><span class="nav-number">⌂</span><span>Beranda</span></button>
      <div class="nav-section-label">MATERI</div>
      ${rooms.length ? rooms.map((room, i) => {
        const activeRoom = currentRoomId === room.id; const outline = roomOutline(room);
        return `<button class="nav-link ${activeRoom ? "active" : ""}" data-route="materi/${encodeURIComponent(room.id)}"><span class="nav-number">${i + 1}</span><span>${escapeHTML(room.title)}</span></button><details class="nav-outline-room" ${activeRoom ? "open" : ""}><summary>Daftar isi · ${escapeHTML(room.title)}</summary><ul>${outline.map(({ sub, label, items }) => {
          const activeSub = activeRoom && currentSubId === sub.id; const subRoute = `materi/${encodeURIComponent(room.id)}/${encodeURIComponent(sub.id)}`;
          return `<li class="outline-sub"><button type="button" data-outline-route="${subRoute}" ${activeSub ? 'aria-current="page"' : ""}>${escapeHTML(label)}</button>${activeSub && items.length ? `<ul>${items.map((item) => `<li class="outline-level-${item.level}"><button type="button" data-outline-route="${subRoute}" data-outline-anchor="${escapeHTML(item.anchor)}">${escapeHTML(item.label)}</button></li>`).join("")}</ul>` : ""}</li>`;
        }).join("") || `<li class="outline-sub"><span class="nav-empty">Belum ada submateri.</span></li>`}</ul></details>`;
      }).join("") : `<p class="nav-empty">Materi akan tampil setelah Guru menambahkannya.</p>`}
      <div class="nav-section-label nav-assessment-label">SOAL &amp; EVALUASI</div>
      ${tests.length ? tests.map((room, i) => `<button class="nav-link" data-route="soal/${encodeURIComponent(room.id)}"><span class="nav-number">${i + 1}</span><span>${escapeHTML(room.title)}</span></button>`).join("") : `<p class="nav-empty">Room soal belum tersedia.</p>`}`;
    nav.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => routeTo(button.dataset.route)));
    nav.querySelectorAll("[data-outline-route]").forEach((button) => button.addEventListener("click", () => {
      const route = button.dataset.outlineRoute; const anchor = button.dataset.outlineAnchor;
      if (hash() === route) { if (anchor) page.querySelector(`#${CSS.escape(anchor)}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }
      else { pendingOutlineAnchor = anchor || ""; routeTo(route); }
      closeMenu();
    }));
    updateProgress();
  }

  function pageHeader(title, description, label = "RUANG BELAJAR · SISWA SMA") {
    return `<div class="page-top"><button data-go="beranda">Beranda</button><span>›</span><span>${escapeHTML(label)}</span></div><h1 class="lesson-title">${escapeHTML(title)}</h1>${description ? `<p class="lesson-deck">${escapeHTML(description)}</p>` : ""}`;
  }

  function emptyCard(title, description, icon = "◌") {
    return `<div class="student-empty-state"><span class="empty-icon">${icon}</span><strong>${escapeHTML(title)}</strong><p>${escapeHTML(description)}</p></div>`;
  }

  function renderHome() {
    const rooms = materials(); const tests = assessments();
    const roomCards = rooms.length ? `<div class="student-room-grid">${rooms.map((room) => `<button class="student-room-card" data-open-material="${escapeHTML(room.id)}"><span class="room-card-kicker">BAHAN AJAR</span><strong>${escapeHTML(room.title)}</strong><span>${room.submaterials?.length || 0} submateri <i>→</i></span></button>`).join("")}</div>` : emptyCard("Belum ada materi", "Materi yang dibuat Guru akan muncul di sini.", "▤");
    const testCards = tests.length ? `<div class="student-room-grid">${tests.map((test) => `<button class="student-room-card assessment-room-card" data-open-assessment="${escapeHTML(test.id)}"><span class="room-card-kicker">${test.publicPractice ? "LATIHAN PUBLIK" : "SOAL &amp; EVALUASI"}</span><strong>${escapeHTML(test.title)}</strong><span>${test.questions?.length || 0} soal <i>→</i></span></button>`).join("")}</div>` : emptyCard("Belum ada soal atau evaluasi", "Room soal akan muncul setelah Guru menambahkannya.", "✓");
    page.innerHTML = `<div class="page-wrap"><section class="student-welcome"><div><span class="hero-kicker">RUANG BELAJAR · SISWA SMA</span><h1>Selamat Datang di PHYSVERSE!</h1><h2>Saatnya Jelajahi Dunia Gelombang Bunyi!</h2><p>Pelajari konsep, temukan fenomena, dan uji pemahamanmu melalui pengalaman belajar fisika yang lebih seru.</p></div><span class="welcome-wave" aria-hidden="true">∿</span></section>
      <section class="student-library-section"><div class="section-heading"><div><h2>Materi pembelajaran</h2><p>Pilih room materi untuk melihat submateri dan media pembelajaran.</p></div></div>${roomCards}</section>
      <section class="student-library-section"><div class="section-heading"><div><h2>Soal dan evaluasi</h2><p>Pengerjaan dan pengumpulan soal tersedia di setiap room evaluasi.</p></div></div>${testCards}</section></div>`;
    page.querySelectorAll("[data-open-material]").forEach((button) => button.addEventListener("click", () => routeTo(`materi/${encodeURIComponent(button.dataset.openMaterial)}`)));
    page.querySelectorAll("[data-open-assessment]").forEach((button) => button.addEventListener("click", () => routeTo(`soal/${encodeURIComponent(button.dataset.openAssessment)}`)));
  }

  async function renderBlock(block, room = null, sub = null) {
    const article = document.createElement("article"); article.className = "content-card student-content-card";
    if (conceptLevel(block.title)) article.id = `student-block-${block.id}`;
    const typeLabels = { text: "Uraian", image: "Gambar", video: "Video", lab: "Eksperimen / Lab Virtual", lkpd: "Lembar Kegiatan Peserta Didik" };
    const label = document.createElement("div"); label.className = "content-type"; label.textContent = typeLabels[block.type] || "Materi"; article.append(label);
    if (block.title) { const title = document.createElement("h3"); title.className = "student-block-title"; title.textContent = block.title; article.append(title); }
    if (block.type === "text") {
      const body = document.createElement("div"); body.className = "content-copy";
      if (block.html) body.innerHTML = sanitizeRichHTML(block.html); else {
        String(block.text || "").split(/\r?\n/).forEach((line) => { const paragraph = document.createElement("p"); paragraph.textContent = line; body.append(paragraph); });
      }
      if (block.html && !body.children.length && body.textContent.trim()) {
        const lines = body.textContent.split(/\r?\n/); body.replaceChildren(...lines.map((line) => { const paragraph = document.createElement("p"); paragraph.textContent = line; return paragraph; }));
      }
      [...body.children].forEach((element, index) => { if (conceptLevel(element.textContent)) element.id = `concept-${block.id}-${index}`; });
      article.append(body);
    } else if (block.type === "image") {
      const url = await store.fileURL(block.file?.id);
      if (url) {
        const figure = document.createElement("figure"); figure.className = "figure";
        const img = document.createElement("img"); img.src = url; img.alt = block.caption || block.title || "Gambar materi"; img.addEventListener("click", () => openImage(url, block.caption || block.title));
        figure.append(img);
        if (block.captionHtml || block.caption) { const caption = document.createElement("figcaption"); caption.innerHTML = block.captionHtml ? sanitizeRichHTML(block.captionHtml) : escapeHTML(block.caption); figure.append(caption); }
        article.append(figure);
      } else article.append(Object.assign(document.createElement("p"), { className: "media-hint", textContent: "Gambar tidak dapat dimuat." }));
    } else if (block.type === "video") {
      if (block.url) {
        const hint = document.createElement("p"); hint.className = "media-hint";
        hint.textContent = "Video ini memakai tautan eksternal. Untuk pemutaran langsung di halaman, Guru dapat menggantinya dengan file video.";
        article.append(hint);
        if (block.captionHtml || block.caption) { const caption = document.createElement("div"); caption.className = "media-caption"; caption.innerHTML = block.captionHtml ? sanitizeRichHTML(block.captionHtml) : escapeHTML(block.caption); article.append(caption); }
        article.append(linkButton(block.url, "Buka video eksternal di tab baru ↗"));
      } else if (block.file?.id) {
        const url = await store.fileURL(block.file.id);
        if (url) {
          const isGif = block.file.type === "image/gif" || /\.gif$/i.test(block.file.name || "");
          if (isGif) {
            const gif = document.createElement("img"); gif.className = "student-video student-video-gif"; gif.src = url; gif.alt = block.caption || block.title || "GIF animasi materi"; article.append(gif);
          } else {
            const video = document.createElement("video"); video.className = "student-video"; video.controls = true; video.src = url; article.append(video);
          }
          if (block.captionHtml || block.caption) { const caption = document.createElement("div"); caption.className = "media-caption"; caption.innerHTML = block.captionHtml ? sanitizeRichHTML(block.captionHtml) : escapeHTML(block.caption); article.append(caption); }
        }
        else article.append(Object.assign(document.createElement("p"), { className: "media-hint", textContent: "Video tidak dapat dimuat." }));
      }
    } else if (block.type === "lab") {
      if (block.url) {
        const introText = block.lab?.introText || block.text || block.lab?.instructions || "Eksperimen virtual telah disiapkan Guru.";
        const text = document.createElement("p"); text.className = "lab-preview-text"; text.textContent = introText; article.append(text);
        const open = document.createElement("button"); open.type = "button"; open.className = "primary-button student-open-experiment"; open.textContent = "Buka Eksperimen ↗";
        const status = document.createElement("span"); status.className = "experiment-open-status"; status.setAttribute("role", "status");
        open.addEventListener("click", () => {
          const experimentURL = new URL(location.href); experimentURL.hash = `eksperimen/${encodeURIComponent(room?.id || "")}/${encodeURIComponent(sub?.id || "")}/${encodeURIComponent(block.id)}`;
          const opened = window.open("about:blank", "_blank");
          const learner = store.currentAccount();
          if (opened) {
            if (learner) { try { opened.sessionStorage.setItem(keys.session, JSON.stringify({ username: learner.username, role: learner.role })); } catch { /* The browser normally clones the opener session for the new tab. */ } }
            opened.location.href = experimentURL.href;
          }
          if (!opened) { status.textContent = "Tab baru diblokir oleh browser. "; const fallback = document.createElement("a"); fallback.href = experimentURL.href; fallback.target = "_blank"; fallback.rel = "opener"; fallback.textContent = "Coba buka eksperimen"; status.append(fallback); }
        });
        article.append(open, status);
      }
      if (block.file?.id) article.append(await fileAttachment(block.file));
    } else if (block.type === "lkpd" && block.file?.id) article.append(await fileAttachment(block.file));
    return article;
  }

  function linkButton(url, label) {
    const link = document.createElement("a"); link.className = "media-link"; link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = label; return link;
  }
  function upgradeLegacyMath(doc) {
    const slot = (child, className = "") => {
      const element = doc.createElement("span"); element.className = `equation-slot ${className}`.trim(); element.setAttribute("contenteditable", "true");
      element.textContent = String(child?.textContent || "").replace(/□/g, "").trim(); if (!element.textContent) element.classList.add("equation-empty"); return element;
    };
    const widget = (name) => { const element = doc.createElement("span"); element.className = `equation-widget ${name}`; element.setAttribute("contenteditable", "false"); return element; };
    const append = (parent, name, text) => { const child = doc.createElement("span"); child.className = name; child.textContent = text; parent.append(child); };
    const structures = [...doc.querySelectorAll("mfrac, msup, msub, msubsup, msqrt, mroot, mfenced, munder, mover, munderover")].reverse();
    for (const node of structures) {
      if (!node.isConnected) continue;
      const children = [...node.children]; const base = children[0]; let result;
      if (node.tagName === "MFRAC") {
        result = widget("equation-fraction"); result.append(slot(children[0], "fraction-top")); const bar = doc.createElement("span"); bar.className = "fraction-bar"; result.append(bar, slot(children[1], "fraction-bottom"));
      } else if (["MSUP", "MSUB", "MSUBSUP"].includes(node.tagName)) {
        result = widget(node.tagName === "MSUP" ? "equation-superscript" : node.tagName === "MSUB" ? "equation-subscript" : "equation-subsup");
        result.append(slot(children[0], "base-slot"));
        if (node.tagName === "MSUBSUP") { const stack = doc.createElement("span"); stack.className = "subsup-slots"; stack.append(slot(children[2], "script-slot"), slot(children[1], "script-slot")); result.append(stack); }
        else result.append(slot(children[1], "script-slot"));
      } else if (node.tagName === "MSQRT" || node.tagName === "MROOT") {
        result = widget(node.tagName === "MROOT" ? "equation-nth-root" : "equation-root");
        if (node.tagName === "MROOT") result.append(slot(children[1], "root-index-slot"));
        append(result, "root-sign", "√"); result.append(slot(children[0], "radicand-slot"));
      } else if (node.tagName === "MFENCED") {
        result = widget("equation-parentheses"); append(result, "equation-fence", node.getAttribute("open") || "("); result.append(slot(node, "wide-slot")); append(result, "equation-fence", node.getAttribute("close") || ")");
      } else {
        result = widget("equation-limit-operator"); const stack = doc.createElement("span"); stack.className = "limit-stack";
        append(stack, "equation-base", String(base?.textContent || "").trim());
        const limits = children.slice(1); if (node.tagName === "MUNDER") stack.append(slot(limits[0])); else if (node.tagName === "MOVER") stack.append(slot(limits[0])); else { stack.append(slot(limits[1]), slot(limits[0])); }
        result.append(stack);
      }
      node.replaceWith(result);
    }
    const mathNodes = [...doc.querySelectorAll("math, mrow, mi, mn, mo, mtext, mspace, mstyle")].reverse();
    for (const node of mathNodes) {
      if (!node.isConnected) continue;
      if (["MATH", "MROW", "MSTYLE"].includes(node.tagName)) node.replaceWith(...node.childNodes);
      else node.replaceWith(doc.createTextNode(node.textContent || ""));
    }
    const topBlocks = [...doc.body.children].filter((node) => ["DIV", "P"].includes(node.tagName));
    for (const block of topBlocks) {
      const previous = block.previousElementSibling;
      if (!previous || !["DIV", "P"].includes(previous.tagName) || !previous.querySelector(".equation-widget")) continue;
      const slots = [...block.querySelectorAll(".equation-slot")];
      if (!slots.length || slots.some((slotNode) => slotNode.textContent.trim())) continue;
      const textOutsideMath = block.cloneNode(true);
      textOutsideMath.querySelectorAll(".equation-widget, .equation-line").forEach((node) => node.remove());
      if (textOutsideMath.textContent.trim()) continue;
      if (previous.textContent && !/\s$/.test(previous.textContent)) previous.append(doc.createTextNode(" "));
      while (block.firstChild) previous.append(block.firstChild);
      block.remove();
    }
  }
  function normalizeAlignedEquationRows(doc) {
    const blocks = [...doc.body.children];
    const isEquationBlock = (node) => {
      if (!node || !["DIV", "P"].includes(node.tagName)) return false;
      if (node.classList.contains("equation-align-row") || node.querySelector(".equation-widget, .equation-line")) return true;
      const text = node.textContent.trim();
      return text.length > 0 && text.length <= 36 && /[=<>≤≥±∓×÷∝√∛∑∫^/]/.test(text);
    };
    const flatten = (parent, row) => {
      for (const child of [...parent.childNodes]) {
        if (child.nodeType === Node.ELEMENT_NODE && ["DIV", "P"].includes(child.tagName)) flatten(child, row);
        else if (child.nodeType === Node.ELEMENT_NODE && child.tagName === "BR") child.remove();
        else row.append(child);
      }
    };
    for (let index = 0; index < blocks.length;) {
      if (!isEquationBlock(blocks[index]) || blocks[index].classList.contains("equation-align-row")) { index++; continue; }
      let end = index;
      while (end + 1 < blocks.length && isEquationBlock(blocks[end + 1])) end++;
      const group = blocks.slice(index, end + 1);
      const alignment = group.map((node) => node.style.textAlign).find((value) => ["left", "center", "right", "justify"].includes(value));
      if (group.length > 1 && alignment) {
        const row = doc.createElement("div"); row.className = "equation-align-row"; row.style.textAlign = alignment;
        doc.body.insertBefore(row, group[0]); group.forEach((node) => flatten(node, row)); group.forEach((node) => node.remove());
      }
      index = end + 1;
    }
  }
  function sanitizeRichHTML(value) {
    const normalized = window.normalizeLearningRichHTML ? window.normalizeLearningRichHTML(value) : value;
    const doc = new DOMParser().parseFromString(`<body>${normalized}</body>`, "text/html");
    upgradeLegacyMath(doc);
    normalizeAlignedEquationRows(doc);
    const allowed = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "DIV", "SPAN", "MATH", "MROW", "MI", "MN", "MO", "MFRAC", "MSUP", "MSUB", "MSUBSUP", "MSQRT", "MROOT", "MFENCED", "MTABLE", "MTR", "MTD", "MUNDER", "MOVER", "MUNDEROVER"]);
    const fonts = new Set(["Times New Roman", "Calibri", "Arial", "Tahoma", "Century Gothic"]);
    const equationClasses = new Set(["equation-line", "equation-align-row", "equation-widget", "equation-symbol", "equation-slot", "equation-empty", "equation-fraction", "fraction-top", "fraction-bottom", "fraction-bar", "equation-superscript", "equation-subscript", "equation-subsup", "subsup-slots", "base-slot", "script-slot", "equation-root", "equation-nth-root", "root-sign", "radicand-slot", "root-index-slot", "equation-limit-operator", "limit-stack", "large-operator", "operator-body-slot", "equation-parentheses", "wide-slot", "equation-function", "equation-accent", "accent-mark", "accent-slot", "equation-matrix", "matrix-grid"]);
    const visit = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          visit(child);
          if (!allowed.has(child.tagName)) { child.replaceWith(...child.childNodes); continue; }
          const style = child.style || {};
          const font = fonts.has(String(style.fontFamily || "").replaceAll('"', "")) ? style.fontFamily : "";
          const fontSize = /^(?:[1-9]|1[0-9]|20)pt$/.test(style.fontSize || "") ? style.fontSize : "";
          const align = ["left", "right", "center", "justify"].includes(style.textAlign) ? style.textAlign : "";
          const safeClasses = [...child.classList].filter((className) => equationClasses.has(className));
          for (const attr of [...child.attributes]) {
            if (child.tagName === "MFENCED" && attr.name === "open" && ["[", "{", "("].includes(attr.value)) continue;
            if (child.tagName === "MFENCED" && attr.name === "close" && ["]", "}", ")"].includes(attr.value)) continue;
            child.removeAttribute(attr.name);
          }
          if (font) child.setAttribute("style", `font-family:${font}`);
          if (fontSize) child.setAttribute("style", `${child.getAttribute("style") || ""};font-size:${fontSize}`);
          if (align) child.setAttribute("style", `${child.getAttribute("style") || ""};text-align:${align}`);
          if (safeClasses.length) child.className = safeClasses.join(" ");
        } else if (child.nodeType !== Node.TEXT_NODE) child.remove();
      }
    };
    visit(doc.body);
    return doc.body.innerHTML;
  }
  window.upgradeLegacyMathMarkup = (value) => {
    const doc = new DOMParser().parseFromString(`<body>${value || ""}</body>`, "text/html");
    upgradeLegacyMath(doc);
    normalizeAlignedEquationRows(doc);
    return doc.body.innerHTML;
  };
  async function fileAttachment(file) {
    const wrap = document.createElement("div"); wrap.className = "student-file-attachment";
    const url = await store.fileURL(file.id);
    if (!url) { wrap.textContent = "Berkas tidak dapat dimuat."; return wrap; }
    const anchor = linkButton(url, `Unduh ${file.name || "berkas"} ↓`); anchor.download = file.name || "berkas"; wrap.append(anchor);
    if ((file.type || "").includes("pdf")) { const frame = document.createElement("iframe"); frame.className = "document-frame"; frame.src = url; frame.title = file.name || "Lembar Kegiatan Peserta Didik"; wrap.append(frame); }
    return wrap;
  }

  async function renderMaterial(id, subId = "", trackActivity = true) {
    const room = materials().find((item) => item.id === id);
    if (!room) { renderHome(); return; }
    const submaterials = room.submaterials || [];
    const selectedIndex = submaterials.findIndex((sub) => sub.id === subId);
    const selectedSub = selectedIndex >= 0 ? submaterials[selectedIndex] : null;
    markMaterialVisited(room.id);
    if (trackActivity) store.recordActivity(selectedSub ? "Membuka submateri" : "Membuka materi", selectedSub ? `${room.title} · ${submaterialLabel(selectedSub, selectedIndex)}` : room.title);
    if (selectedSub) {
      const previous = submaterials[selectedIndex - 1]; const next = submaterials[selectedIndex + 1];
      const subRoute = (sub) => `materi/${encodeURIComponent(room.id)}/${encodeURIComponent(sub.id)}`;
      page.innerHTML = `<div class="page-wrap">${pageHeader(submaterialLabel(selectedSub, selectedIndex), room.title, "SUBMATERI")}
        <div class="student-submaterial-controls"><button class="secondary-button" type="button" data-go-room>← Kembali ke daftar submateri</button><span>Submateri ${selectedIndex + 1} dari ${submaterials.length}</span></div>
        <section class="student-submaterial-detail"><div class="student-block-list" data-selected-sub></div></section>
        <div class="student-submaterial-pagination"><button class="secondary-button" type="button" data-nav-sub="${previous ? subRoute(previous) : ""}" ${previous ? "" : "disabled"}>← Sebelumnya</button><button class="teacher-primary" type="button" data-nav-sub="${next ? subRoute(next) : ""}" ${next ? "" : "disabled"}>Submateri berikutnya →</button></div>
        <div class="page-end"><button class="secondary-button" data-go="beranda">← Kembali ke ruang belajar</button></div></div>`;
      const target = page.querySelector("[data-selected-sub]");
      for (const block of selectedSub.blocks || []) target.append(await renderBlock(block, room, selectedSub));
      page.querySelector("[data-go-room]").addEventListener("click", () => routeTo(`materi/${encodeURIComponent(room.id)}`));
      page.querySelectorAll("[data-nav-sub]").forEach((button) => button.addEventListener("click", () => { if (button.dataset.navSub) routeTo(button.dataset.navSub); }));
    } else {
      const mapURL = room.mapImage?.id ? await store.fileURL(room.mapImage.id) : "";
      const subCards = submaterials.length ? `<div class="student-submaterial-grid">${submaterials.map((sub, index) => {
        const firstText = sub.blocks?.find((block) => block.type === "text" && block.text)?.text || "";
        const summary = firstText.replace(/\s+/g, " ").trim(); const excerpt = summary.length > 125 ? `${summary.slice(0, 125)}…` : summary;
        return `<button class="student-submaterial-card" type="button" data-open-sub="${escapeHTML(sub.id)}"><span class="submaterial-index">SUBMATERI ${String(index + 1).padStart(2, "0")}</span><strong>${escapeHTML(submaterialLabel(sub, index))}</strong><span class="student-submaterial-summary">${escapeHTML(excerpt || `${sub.blocks?.length || 0} bagian materi tersedia.`)}</span><span class="student-submaterial-open">Buka submateri <i>→</i></span></button>`;
      }).join("")}</div>` : emptyCard("Belum ada submateri", "Submateri akan tampil setelah Guru menambahkannya.", "＋");
      page.innerHTML = `<div class="page-wrap">${pageHeader(room.title, "Pilih submateri untuk mulai belajar.", "MATERI")}
        ${room.cp ? `<section class="room-cp"><span class="eyebrow">CAPAIAN PEMBELAJARAN</span><p>${escapeHTML(room.cp)}</p></section>` : ""}
        ${mapURL ? `<figure class="room-concept"><img id="room-map" src="${mapURL}" alt="Peta konsep ${escapeHTML(room.title)}"><figcaption>Peta konsep ${escapeHTML(room.title)}</figcaption></figure>` : ""}
        <section class="student-submaterial-menu"><div class="student-submaterial-menu-heading"><div><span class="eyebrow">MATERI PEMBELAJARAN</span><h2>Daftar submateri</h2><p>Pilih satu bagian untuk melihat penjelasan, gambar, video, dan kegiatan yang disiapkan Guru.</p></div></div>${subCards}</section>
        <div class="page-end"><button class="secondary-button" data-go="beranda">← Kembali ke ruang belajar</button></div></div>`;
      if (mapURL) page.querySelector("#room-map").addEventListener("click", () => openImage(mapURL, `Peta konsep ${room.title}`));
      page.querySelectorAll("[data-open-sub]").forEach((button) => button.addEventListener("click", () => routeTo(`materi/${encodeURIComponent(room.id)}/${encodeURIComponent(button.dataset.openSub)}`)));
    }
    page.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => routeTo(button.dataset.go)));
    if (pendingOutlineAnchor) { page.querySelector(`#${CSS.escape(pendingOutlineAnchor)}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); pendingOutlineAnchor = ""; }
  }

  function renderExperimentGraph(host, config, rows) {
    host.replaceChildren();
    const heading = document.createElement("h3"); heading.textContent = config.graph.title || `Grafik ${config.title || "Pengamatan"}`; host.append(heading);
    const xIndex = Number(config.graph.xIndex); const yIndex = Number(config.graph.yIndex);
    const points = rows.map((row) => { const rawX = String(row[xIndex] || "").trim(); const rawY = String(row[yIndex] || "").trim(); return { x: rawX ? Number(rawX.replace(",", ".")) : NaN, y: rawY ? Number(rawY.replace(",", ".")) : NaN }; }).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (!points.length) { const note = document.createElement("p"); note.className = "experiment-graph-note"; note.textContent = "Masukkan angka pada kolom sumbu X dan Y untuk melihat grafik."; host.append(note); return; }
    const width = 720; const height = 360; const left = 76; const right = 24; const top = 25; const bottom = 68; const plotWidth = width - left - right; const plotHeight = height - top - bottom;
    let xMin = Math.min(...points.map((point) => point.x)); let xMax = Math.max(...points.map((point) => point.x)); let yMin = Math.min(...points.map((point) => point.y)); let yMax = Math.max(...points.map((point) => point.y));
    if (xMin === xMax) { xMin -= 1; xMax += 1; } if (yMin === yMax) { yMin -= 1; yMax += 1; }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", `0 0 ${width} ${height}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", heading.textContent);
    const element = (name, attrs, text = "") => { const node = document.createElementNS("http://www.w3.org/2000/svg", name); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value))); if (text) node.textContent = text; svg.append(node); return node; };
    for (let tick = 0; tick <= 4; tick++) {
      const x = left + plotWidth * tick / 4; const y = top + plotHeight * tick / 4;
      element("line", { x1: x, y1: top, x2: x, y2: top + plotHeight, class: "experiment-chart-grid" });
      element("line", { x1: left, y1: y, x2: left + plotWidth, y2: y, class: "experiment-chart-grid" });
      element("text", { x, y: top + plotHeight + 20, "text-anchor": "middle", class: "experiment-chart-label" }, String(Number((xMin + (xMax - xMin) * tick / 4).toPrecision(4))));
      element("text", { x: left - 10, y: y + 4, "text-anchor": "end", class: "experiment-chart-label" }, String(Number((yMax - (yMax - yMin) * tick / 4).toPrecision(4))));
    }
    element("line", { x1: left, y1: top, x2: left, y2: top + plotHeight, class: "experiment-chart-axis" });
    element("line", { x1: left, y1: top + plotHeight, x2: left + plotWidth, y2: top + plotHeight, class: "experiment-chart-axis" });
    const coordinates = points.map((point) => ({ x: left + ((point.x - xMin) / (xMax - xMin)) * plotWidth, y: top + plotHeight - ((point.y - yMin) / (yMax - yMin)) * plotHeight }));
    if (coordinates.length > 1) element("polyline", { points: coordinates.map((point) => `${point.x},${point.y}`).join(" "), class: "experiment-chart-line" });
    coordinates.forEach((point) => element("circle", { cx: point.x, cy: point.y, r: 5, class: "experiment-chart-point" }));
    element("text", { x: left + plotWidth / 2, y: height - 14, "text-anchor": "middle", class: "experiment-chart-axis-title" }, config.columns[xIndex] || "Sumbu X");
    const yTitle = element("text", { x: 18, y: top + plotHeight / 2, "text-anchor": "middle", class: "experiment-chart-axis-title", transform: `rotate(-90 18 ${top + plotHeight / 2})` }, config.columns[yIndex] || "Sumbu Y"); yTitle.setAttribute("aria-hidden", "true");
    host.append(svg);
  }

  async function renderExperiment(roomId, subId, blockId, trackActivity = true) {
    const room = materials().find((item) => item.id === roomId); const sub = room?.submaterials?.find((item) => item.id === subId); const block = sub?.blocks?.find((item) => item.id === blockId && item.type === "lab");
    if (!room || !sub || !block) { routeTo(`materi/${encodeURIComponent(roomId)}/${encodeURIComponent(subId)}`); return; }
    const account = store.currentAccount(); const username = account?.username || ""; const lab = block.lab || { objective: "", analysis: "", tables: [] };
    const experimentSteps = lab.steps ?? lab.instructions ?? "";
    const tables = lab.tables || []; const previousSubmission = store.read(keys.labSubmissions).find((item) => item.blockId === block.id && item.username === username);
    const draft = store.read(keys.labDrafts).find((item) => item.blockId === block.id && item.username === username);
    const savedTableData = draft?.tableData || previousSubmission?.tableData || {};
    if (trackActivity) store.recordActivity("Membuka eksperimen virtual", `${room.title} · ${block.title || "Eksperimen"}`);
    markMaterialVisited(room.id);
    const labURL = escapeHTML(block.url || "");
    const tablesMarkup = tables.length ? tables.map((table, tableIndex) => {
      const values = savedTableData[table.id] || [];
      return `<section class="experiment-table-card" data-experiment-table="${escapeHTML(table.id)}"><h3>${escapeHTML(table.title || `Tabel Pengamatan ${tableIndex + 1}`)}</h3><div class="experiment-table-scroll"><table class="experiment-table"><thead><tr><th>No.</th>${table.columns.map((column) => `<th>${escapeHTML(column)}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: Math.max(1, Number(table.rowCount) || 1) }, (_, rowIndex) => `<tr><th>${rowIndex + 1}</th>${table.columns.map((_, columnIndex) => `<td><input type="text" inputmode="decimal" data-row="${rowIndex}" data-column="${columnIndex}" value="${escapeHTML(values[rowIndex]?.[columnIndex] || "")}" aria-label="${escapeHTML(table.columns[columnIndex])}, baris ${rowIndex + 1}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>${table.graph?.enabled ? `<div class="experiment-graph" data-experiment-graph="${escapeHTML(table.id)}"></div>` : ""}</section>`;
    }).join("") : `<div class="experiment-no-table"><p>Guru tidak menambahkan tabel pengamatan untuk percobaan ini.</p></div>`;
    page.innerHTML = `<div class="page-wrap">${pageHeader(block.title || "Eksperimen / Lab Virtual", `${room.title} · ${submaterialLabel(sub, (room.submaterials || []).indexOf(sub))}`, "EKSPERIMEN")}
      <div class="experiment-toolbar"><button class="secondary-button" type="button" data-back-sub>← Kembali ke submateri</button><button class="text-button" type="button" data-close-experiment>Tutup tab eksperimen</button></div>
      <section class="experiment-objective"><span class="eyebrow">TUJUAN</span><h2>Tujuan Percobaan</h2><p>${escapeHTML(lab.objective || "Tujuan percobaan belum ditambahkan Guru.")}</p></section>
      <section class="experiment-simulation"><div class="experiment-section-heading"><div><span class="eyebrow">SIMULASI</span><h2>Tampilan eksperimen virtual</h2></div><a class="media-link" href="${labURL}" target="_blank" rel="noopener noreferrer">Buka tautan simulasi ↗</a></div><div class="media-frame"><iframe src="${labURL}" title="${escapeHTML(block.title || "Eksperimen virtual")}" loading="lazy" allow="fullscreen; autoplay" referrerpolicy="strict-origin-when-cross-origin"></iframe></div></section>
      ${experimentSteps ? `<section class="experiment-instructions"><span class="eyebrow">LANGKAH PERCOBAAN</span><h2>Langkah / Petunjuk Percobaan</h2><p>${escapeHTML(experimentSteps)}</p></section>` : ""}
      <section class="experiment-observations"><div class="experiment-section-heading"><div><span class="eyebrow">CATAT DATA</span><h2>Tabel Pengamatan / Percobaan</h2><p>Isi tabel sesuai hasil pengamatan pada simulasi. Data tersimpan otomatis di browser ini.</p></div></div><div class="experiment-table-list">${tablesMarkup}</div></section>
      <section class="experiment-analysis"><span class="eyebrow">ANALISIS</span><h2>Analisis Hasil Percobaan</h2><p>${escapeHTML(lab.analysis || "Guru belum menambahkan perintah analisis.")}</p></section>
      <section class="experiment-submit-section"><span class="eyebrow">PENGUMPULAN HASIL</span><h2>Kumpulkan hasil</h2><p class="experiment-prior-submission">${previousSubmission ? `Hasil terakhir dikumpulkan ${escapeHTML(new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(previousSubmission.submittedAt)))} (${escapeHTML(previousSubmission.file?.name || "berkas")}). Unggah file baru jika ingin menggantinya.` : "Unggah laporan dalam format Word atau PDF, maksimal 5 MB."}</p><form id="experiment-report-form" class="experiment-report-form"><label>File laporan (Word/PDF, maksimal 5 MB)<input name="report" type="file" accept=".doc,.docx,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf" required></label><div class="experiment-report-selection"><span data-report-name>Belum ada file dipilih.</span><button type="button" class="file-clear-button" data-clear-report hidden>Hapus pilihan</button></div><div class="experiment-report-status" role="status"></div><button class="primary-button" type="submit">${previousSubmission ? "Kumpulkan hasil baru" : "Kumpulkan hasil"}</button></form></section>
      <div class="page-end"><button class="secondary-button" type="button" data-back-sub>← Kembali ke submateri</button></div></div>`;
    page.querySelectorAll("[data-back-sub]").forEach((button) => button.addEventListener("click", () => routeTo(`materi/${encodeURIComponent(room.id)}/${encodeURIComponent(sub.id)}`)));
    page.querySelector("[data-close-experiment]").addEventListener("click", () => { if (window.opener) window.close(); else routeTo(`materi/${encodeURIComponent(room.id)}/${encodeURIComponent(sub.id)}`); });
    const readTableData = () => Object.fromEntries(tables.map((table) => {
      const tableNode = page.querySelector(`[data-experiment-table="${CSS.escape(table.id)}"]`);
      const data = Array.from({ length: Math.max(1, Number(table.rowCount) || 1) }, (_, rowIndex) => Array.from({ length: table.columns.length }, (_, columnIndex) => tableNode?.querySelector(`[data-row="${rowIndex}"][data-column="${columnIndex}"]`)?.value || ""));
      return [table.id, data];
    }));
    for (const table of tables) if (table.graph?.enabled) renderExperimentGraph(page.querySelector(`[data-experiment-graph="${CSS.escape(table.id)}"]`), table, savedTableData[table.id] || []);
    let firstInputLogged = false;
    page.querySelectorAll("[data-experiment-table] input").forEach((input) => input.addEventListener("input", () => {
      const tableData = readTableData(); const drafts = store.read(keys.labDrafts).filter((item) => !(item.blockId === block.id && item.username === username));
      store.write(keys.labDrafts, [...drafts, { id: store.id(), roomId: room.id, subId: sub.id, blockId: block.id, username, tableData, updatedAt: new Date().toISOString() }]);
      for (const table of tables) if (table.graph?.enabled) renderExperimentGraph(page.querySelector(`[data-experiment-graph="${CSS.escape(table.id)}"]`), table, tableData[table.id] || []);
      if (!firstInputLogged) { firstInputLogged = true; store.recordActivity("Mengisi tabel pengamatan eksperimen", `${room.title} · ${block.title || "Eksperimen"}`); }
    }));
    const form = page.querySelector("#experiment-report-form"); const fileInput = form.elements.report; const submit = form.querySelector('button[type="submit"]'); const status = form.querySelector(".experiment-report-status"); const reportName = form.querySelector("[data-report-name]"); const clearReport = form.querySelector("[data-clear-report]");
    fileInput.addEventListener("change", () => { const file = fileInput.files?.[0]; reportName.textContent = file ? `File dipilih: ${file.name}` : "Belum ada file dipilih."; clearReport.hidden = !file; status.textContent = ""; status.classList.remove("is-error"); });
    clearReport.addEventListener("click", () => { fileInput.value = ""; fileInput.dispatchEvent(new Event("change", { bubbles: true })); });
    form.addEventListener("submit", async (event) => {
      event.preventDefault(); const file = fileInput.files?.[0]; if (!file) { status.textContent = "Pilih file laporan terlebih dahulu."; return; }
      const extension = file.name.toLowerCase().split(".").pop(); const allowedType = ["doc", "docx", "pdf"].includes(extension);
      if (!allowedType) { status.textContent = "File harus berformat .doc, .docx, atau .pdf."; status.classList.add("is-error"); return; }
      if (file.size > LAB_REPORT_LIMIT) { status.textContent = "Ukuran file melebihi batas 5 MB."; status.classList.add("is-error"); return; }
      submit.disabled = true; submit.textContent = "Mengumpulkan..."; status.textContent = "";
      try {
        const saved = await store.saveFile(file); const result = { id: store.id(), roomId: room.id, subId: sub.id, blockId: block.id, username, studentName: `${account?.firstName || ""} ${account?.lastName || ""}`.trim() || username, file: saved, tableData: readTableData(), submittedAt: new Date().toISOString() };
        store.write(keys.labSubmissions, [...store.read(keys.labSubmissions).filter((item) => !(item.blockId === block.id && item.username === username)), result]);
        store.write(keys.labDrafts, store.read(keys.labDrafts).filter((item) => !(item.blockId === block.id && item.username === username)));
        store.recordActivity("Mengumpulkan hasil eksperimen", `${room.title} · ${block.title || "Eksperimen"} · ${file.name}`);
        status.textContent = `Berhasil dikumpulkan: ${file.name}`;
        page.querySelector(".experiment-prior-submission").textContent = `Hasil terakhir dikumpulkan ${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(result.submittedAt))} (${file.name}).`;
        fileInput.value = ""; fileInput.dispatchEvent(new Event("change", { bubbles: true })); submit.disabled = false; submit.textContent = "Kumpulkan hasil baru";
      } catch (error) { status.textContent = error.message || "Hasil belum berhasil dikumpulkan."; status.classList.add("is-error"); submit.disabled = false; submit.textContent = "Coba kumpulkan lagi"; }
    });
  }

  function questionResponse(answers, questionId) { return answers.find((answer) => answer.questionId === questionId); }
  function assessCompleted(room, formArea) {
    const missing = [];
    for (const question of room.questions || []) {
      const item = formArea.querySelector(`[data-question-id="${CSS.escape(question.id)}"]`);
      if (!item) { missing.push(question.id); continue; }
      if (question.type === "mcq") {
        if (!item.querySelector('input[type="radio"]:checked')) missing.push(question.id);
      } else if (question.responseMode === "image") {
        const file = item.querySelector('input[type="file"]').files?.[0];
        if (!file || file.size > IMAGE_LIMIT || !file.type.startsWith("image/")) missing.push(question.id);
      } else if (question.essayMode === "calculation") {
        if (!item.querySelector("textarea")?.value.trim() || !item.querySelector('[data-answer-document]')?.files?.[0]) missing.push(question.id);
      } else if (!item.querySelector("textarea").value.trim()) missing.push(question.id);
    }
    return missing;
  }

  function submittedRoom(room, submission) {
    const questions = room.questions || [];
    const answers = submission.answers || [];
    if (room.publicPractice) {
      const answered = questions.filter((question) => questionResponse(answers, question.id)).length;
      const rows = questions.map((question, index) => {
        const answer = questionResponse(answers, question.id);
        return `<li class="student-score-row"><span><strong>Soal ${index + 1} · ${question.type === "mcq" ? "Pilihan ganda" : "Uraian"}</strong><small>${answer ? "Jawaban latihan tersimpan di browser ini" : "Belum dijawab"}</small></span><b>${answer ? "Terjawab" : "—"}</b></li>`;
      });
      return `<section class="submitted-room-score"><strong>Latihan sudah dikumpulkan</strong><p>${answered} dari ${questions.length} soal terjawab.</p><small>Ini latihan publik. Jawaban tersimpan hanya di browser ini dan tidak dikirim kepada Guru.</small><ul class="student-score-breakdown">${rows.join("")}</ul></section>`;
    }
    let earned = 0; let maximum = 0; let pending = 0;
    const breakdown = questions.map((question, index) => {
      const maxScore = Number(question.maxScore ?? (question.type === "mcq" ? 1 : 10));
      maximum += maxScore;
      const answer = questionResponse(answers, question.id);
      if (!answer) { pending++; return `<li class="student-score-row"><span><strong>Soal ${index + 1}</strong><small>Belum ada jawaban</small></span><b>— / ${maxScore} poin</b></li>`; }
      if (question.type === "mcq") {
        const points = Number(answer.answerIndex) === Number(question.answerIndex) ? maxScore : 0;
        earned += points;
        return `<li class="student-score-row"><span><strong>Soal ${index + 1} · Pilihan ganda</strong><small>${points ? "Jawaban benar" : "Jawaban salah"}</small></span><b>${points} / ${maxScore} poin</b></li>`;
      }
      if (answer.score == null) {
        pending++;
        return `<li class="student-score-row is-pending"><span><strong>Soal ${index + 1} · Uraian</strong><small>Jawabanmu belum diperiksa oleh guru.</small></span><b>Menunggu</b></li>`;
      }
      const points = Number(answer.score); earned += points;
      return `<li class="student-score-row"><span><strong>Soal ${index + 1} · Uraian</strong><small>Sudah diperiksa guru</small></span><b>${points} / ${maxScore} poin</b></li>`;
    });
    const percent = maximum ? (earned / maximum) * 100 : 0;
    return `<section class="submitted-room-score"><strong>Jawaban sudah dikumpulkan</strong><p>${pending ? `${pending} jawaban masih menunggu penilaian guru.` : `Skor: ${earned} / ${maximum} poin · ${percent.toFixed(1).replace(".", ",")}%`}</p><small>Rumus: (skor yang diperoleh / skor maksimal) × 100</small><ul class="student-score-breakdown">${breakdown.join("")}</ul></section>`;
  }

  async function renderAssessment(id, trackActivity = true) {
    const room = assessments().find((item) => item.id === id);
    if (!room) { renderHome(); return; }
    if (trackActivity) store.recordActivity("Membuka room soal", room.title);
    const account = store.currentAccount();
    const submission = submissions().find((item) => item.roomId === room.id && item.username === account?.username);
    const roomInstructions = room.instructionsHtml ? sanitizeRichHTML(room.instructionsHtml) : escapeHTML(room.instructions || "Jawab semua soal, lalu tekan Kumpulkan.").replace(/\r?\n/g, "<br>");
    page.innerHTML = `<div class="page-wrap">${pageHeader(room.title, "", room.publicPractice ? "LATIHAN PUBLIK" : "SOAL & EVALUASI")}${room.publicPractice ? `<div class="public-practice-note"><strong>Mode latihan publik</strong><span>Kamu dapat mencoba soal di sini. Jawaban tersimpan di browser ini, tidak dikirim kepada Guru, dan tidak menghasilkan nilai.</span></div>` : ""}${roomInstructions ? `<div class="assessment-room-instructions rich-content">${roomInstructions}</div>` : ""}
      <div class="assessment-progressline"><span>${room.questions?.length || 0} soal</span><span>Kerjakan semua soal sebelum mengumpulkan</span></div>
      ${room.questions?.length ? `<div class="student-quiz-list"></div><div class="submission-actions"><p class="submit-warning" role="alert" hidden>Harap cek kembali semua jawaban di tiap soal</p><p class="submit-error" role="alert" hidden></p><button class="collect-button" type="button">Kumpulkan</button></div>` : emptyCard("Belum ada soal di room ini", "Guru belum menambahkan pertanyaan.", "＋")}
      <div class="submitted-result"></div><div class="page-end"><button class="secondary-button" data-go="beranda">← Kembali ke ruang belajar</button></div></div>`;
    page.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => routeTo(button.dataset.go)));
    if (!room.questions?.length || submission) {
      if (submission) page.querySelector(".submitted-result").innerHTML = submittedRoom(room, submission);
      if (submission) page.querySelectorAll(".submission-actions").forEach((element) => element.remove());
      return;
    }
    const list = page.querySelector(".student-quiz-list");
    for (const [index, question] of room.questions.entries()) {
      const item = document.createElement("section"); item.className = "student-question-card"; item.dataset.questionId = question.id;
      const promptMarkup = question.promptHtml ? sanitizeRichHTML(question.promptHtml) : escapeHTML(question.prompt).replace(/\r?\n/g, "<br>");
      const maxScore = Number(question.maxScore ?? (question.type === "mcq" ? 1 : 10));
      item.innerHTML = `<div class="student-question-meta"><span class="question-type-tag ${question.type === "mcq" ? "mcq" : "essay"}">${question.type === "mcq" ? "Pilihan ganda" : "Uraian"}</span><span>Maks. ${escapeHTML(maxScore)} poin</span></div><div class="student-question-prompt"><span class="question-number">${index + 1}.</span><div class="question-prompt-content rich-content">${promptMarkup}</div></div><div class="prompt-image"></div><div class="student-question-input"></div>`;
      item.addEventListener("focusin", () => {
        if (!item.dataset.startedLogged) { item.dataset.startedLogged = "true"; store.recordActivity("Mulai mengerjakan soal", question.prompt); }
      });
      if (question.image?.id) {
        const imageURL = await store.fileURL(question.image.id);
        if (imageURL) { const img = document.createElement("img"); img.src = imageURL; img.alt = question.image.caption || "Gambar soal"; img.className = "question-prompt-image"; item.querySelector(".prompt-image").append(img); if (question.image.caption) { const caption = document.createElement("small"); caption.className = "prompt-caption"; caption.textContent = question.image.caption; item.querySelector(".prompt-image").append(caption); } }
      }
      const inputArea = item.querySelector(".student-question-input");
      if (question.type === "mcq") {
        inputArea.innerHTML = `<fieldset class="student-options"><legend>Pilih satu jawaban</legend>${(question.options || []).map((option, optionIndex) => `<label class="student-option"><input type="radio" name="answer-${escapeHTML(question.id)}" value="${optionIndex}"><span class="option-letter">${String.fromCharCode(65 + optionIndex)}</span><span>${escapeHTML(option)}</span></label>`).join("")}</fieldset>`;
      } else if (question.responseMode === "image") {
        inputArea.innerHTML = `<label class="answer-upload-label">Unggah gambar jawaban (maksimal 1 MB)<input type="file" accept="image/*"><small>Pilih satu gambar, ukuran maksimal 1 MB.</small></label><span class="upload-error" role="alert"></span><div class="student-image-preview"></div><button type="button" class="file-clear-button student-clear-image" hidden>Hapus gambar pilihan</button>`;
        const upload = inputArea.querySelector("input[type=file]");
        upload.addEventListener("change", () => {
          const error = inputArea.querySelector(".upload-error"); const preview = inputArea.querySelector(".student-image-preview"); const clearButton = inputArea.querySelector(".student-clear-image"); preview.replaceChildren(); error.textContent = "";
          const file = upload.files?.[0];
          clearButton.hidden = !file;
          if (file && !file.type.startsWith("image/")) { error.textContent = "Berkas harus berupa gambar."; }
          else if (file && file.size > IMAGE_LIMIT) { error.textContent = "Ukuran gambar melebihi 1 MB. Pilih gambar yang lebih kecil."; }
          else if (file) { const img = document.createElement("img"); img.src = URL.createObjectURL(file); img.alt = "Pratinjau jawaban"; preview.append(img); }
          updateCollectState();
        });
        inputArea.querySelector(".student-clear-image").addEventListener("click", () => { upload.value = ""; upload.dispatchEvent(new Event("change", { bubbles: true })); });
      } else if (question.essayMode === "calculation") {
        inputArea.innerHTML = `<label class="long-answer-label">Jawaban verbal / uraian<textarea rows="5" maxlength="12000" placeholder="Tuliskan jawabanmu"></textarea></label><label class="answer-upload-label">Tambahkan File Jawaban / Dokumen<input type="file" data-answer-document accept=".doc,.docx,.pdf,image/*"><small>Unggah dokumen atau foto lembar jawaban sebagai pelengkap jawaban teks.</small></label><div class="answer-document-selection"><span data-answer-document-name>Belum ada file dipilih.</span><button type="button" class="file-clear-button" data-clear-answer-document hidden>Hapus pilihan</button></div>`;
        inputArea.querySelector("textarea").addEventListener("input", updateCollectState);
        const upload = inputArea.querySelector("[data-answer-document]"); const name = inputArea.querySelector("[data-answer-document-name]"); const clear = inputArea.querySelector("[data-clear-answer-document]");
        upload.addEventListener("change", () => { name.textContent = upload.files?.[0]?.name || "Belum ada file dipilih."; clear.hidden = !upload.files?.length; updateCollectState(); });
        clear.addEventListener("click", () => { upload.value = ""; upload.dispatchEvent(new Event("change", { bubbles: true })); });
      } else {
        inputArea.innerHTML = `<label class="long-answer-label">Jawaban verbal / uraian<textarea rows="5" maxlength="12000" placeholder="Tuliskan jawabanmu"></textarea></label>`;
        inputArea.querySelector("textarea").addEventListener("input", updateCollectState);
      }
      inputArea.querySelectorAll('input[type="radio"]').forEach((input) => input.addEventListener("change", updateCollectState));
      list.append(item);
    }
    const collect = page.querySelector(".collect-button");
    const warning = page.querySelector(".submit-warning");
    function updateCollectState() {
      const missing = assessCompleted(room, list);
      collect.disabled = missing.length > 0;
      warning.hidden = missing.length === 0;
    }
    updateCollectState();
    collect.addEventListener("click", async () => {
      const missing = assessCompleted(room, list);
      if (missing.length) { warning.hidden = false; return; }
      collect.disabled = true; collect.textContent = "Mengumpulkan...";
      const errorNode = page.querySelector(".submit-error"); errorNode.hidden = true;
      try {
        const answers = [];
        for (const question of room.questions) {
          const item = list.querySelector(`[data-question-id="${CSS.escape(question.id)}"]`);
          const answer = { questionId: question.id };
          if (question.type === "mcq") answer.answerIndex = Number(item.querySelector('input[type="radio"]:checked').value);
          else if (question.responseMode === "image") {
            const file = item.querySelector('input[type="file"]').files[0];
            if (file.size > IMAGE_LIMIT) throw new Error("Ukuran gambar melebihi 1 MB.");
            answer.image = await store.saveFile(file);
          } else {
            answer.answerText = item.querySelector("textarea").value.trim();
            if (question.essayMode === "calculation") answer.file = await store.saveFile(item.querySelector("[data-answer-document]").files[0]);
          }
          answers.push(answer);
        }
        const current = store.currentAccount();
        const result = { id: store.id(), roomId: room.id, username: current.username, studentName: `${current.firstName} ${current.lastName}`.trim(), submittedAt: new Date().toISOString(), answers };
        store.write(keys.submissions, [...submissions().filter((entry) => !(entry.roomId === room.id && entry.username === current.username)), result]);
        store.recordActivity("Mengumpulkan room soal", room.title);
        page.querySelector(".submission-actions").remove();
        page.querySelector(".submitted-result").innerHTML = submittedRoom(room, result);
      } catch (error) {
        errorNode.textContent = error.message || "Jawaban belum berhasil dikumpulkan. Coba kembali."; errorNode.hidden = false;
        collect.disabled = false; collect.textContent = "Kumpulkan";
      }
    });
  }

  async function render(trackActivity = true) {
    makeNav();
    const route = hash();
    const [type, ...parts] = route.split("/"); const id = parts[0] || "";
    const navRoute = type === "eksperimen" ? `materi/${parts[0]}/${parts[1] || ""}` : route;
    nav.querySelectorAll("[data-route]").forEach((button) => button.classList.toggle("active", navRoute === button.dataset.route || navRoute.startsWith(`${button.dataset.route}/`)));
    if (type === "materi" && id) await renderMaterial(id, parts[1] || "", trackActivity);
    else if (type === "soal" && id) await renderAssessment(parts.join("/"), trackActivity);
    else if (type === "eksperimen" && parts.length >= 3) await renderExperiment(parts[0], parts[1], parts[2], trackActivity);
    else renderHome();
    page.focus({ preventScroll: true });
  }

  function openImage(url, caption) {
    const dialog = document.getElementById("image-dialog");
    document.getElementById("dialog-image").src = url;
    document.getElementById("dialog-image").alt = caption || "Gambar materi";
    document.getElementById("dialog-caption").textContent = caption || "";
    dialog.showModal();
  }

  window.addEventListener("hashchange", render);
  window.addEventListener("storage", (event) => {
    if ([keys.materials, keys.assessments, keys.submissions, keys.labSubmissions].includes(event.key) && !document.getElementById("learning-site").hidden) render(false);
  });
  window.addEventListener("learning-content-updated", () => { if (!document.getElementById("learning-site").hidden) render(); });
  window.addEventListener("gelombang-account-change", () => { updateProgress(); if (!document.getElementById("learning-site").hidden) render(); });
  document.getElementById("menu-toggle").addEventListener("click", openMenu);
  document.getElementById("menu-close").addEventListener("click", closeMenu);
  backdrop.addEventListener("click", closeMenu);
  document.getElementById("dialog-close").addEventListener("click", () => document.getElementById("image-dialog").close());
  document.getElementById("image-dialog").addEventListener("click", (event) => { if (event.target.id === "image-dialog") event.currentTarget.close(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMenu(); });
  render();
})();
