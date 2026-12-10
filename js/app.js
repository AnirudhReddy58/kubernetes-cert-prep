(function () {
  "use strict";

  /* ---------- content assembly ---------- */
  window.CERT_DATA = window.CERT_DATA || {};
  window.CERT_DATA.cka = window.CKA;            // CKA practice content lives in data.js
  const RAW = window.CERT_DATA;
  const POOL = {};
  window.CKA_COURSE.lessons.forEach((l) => (POOL[l.id] = l));
  const DIAGRAMS = window.CKA_COURSE.diagrams || {};

  const idOf = (prefix, text) => {
    let n = 0;
    for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) | 0;
    return prefix + (n >>> 0).toString(36);
  };

  function buildCert(meta) {
    const data = RAW[meta.id] || {};
    const modules = [];
    const placed = new Set();
    const take = (ids) => ids.filter((id) => POOL[id] && !placed.has(id) && placed.add(id));
    if (meta.foundations) {
      modules.push({ id: "found", name: meta.foundations.name, domain: null, intro: meta.foundations.intro, lessons: take(meta.foundations.lessons) });
    }
    meta.domains.forEach((d) => modules.push({ id: d.id, name: d.name, domain: d.id, intro: d.summary, lessons: take(d.lessons) }));
    const lessons = [].concat(...modules.map((m) => m.lessons)).map((id) => POOL[id]);

    const seen = { flashcards: new Set(), quiz: new Set(), labs: new Set() };
    const out = { flashcards: [], quiz: [], labs: [] };
    const add = (kind, item) => {
      const key = kind === "labs" ? item.id : item.q;
      if (seen[kind].has(key)) return;
      seen[kind].add(key);
      out[kind].push(item);
    };
    ["flashcards", "quiz", "labs"].forEach((k) => (data[k] || []).forEach((i) => add(k, i)));
    (meta.borrow || []).forEach((b) => {
      const src = RAW[b.from] || {};
      const re = b.exclude ? new RegExp(b.exclude, "i") : null;
      b.kinds.forEach((k) => (src[k] || [])
        .filter((i) => i.d === b.d && !(re && re.test(i.q || i.title)))
        .forEach((i) => add(k, Object.assign({}, i, { d: b.to }))));
    });
    (meta.borrowLabs || []).forEach((b) => {
      for (const c of Object.keys(RAW)) {
        const lab = (RAW[c].labs || []).find((l) => l.id === b.id);
        if (lab) { add("labs", Object.assign({}, lab, { d: b.to })); break; }
      }
    });
    // Each lesson's self-check questions join the quiz pool for the domain it's taught under.
    modules.forEach((m) => m.domain && m.lessons.forEach((id) =>
      (POOL[id].check || []).forEach((q) => add("quiz", Object.assign({}, q, { d: m.domain })))));
    out.flashcards.forEach((c) => (c.id = idOf("f", c.q)));
    out.quiz.forEach((q) => (q.id = idOf("q", q.q)));

    let cheatsheet = (data.cheatsheet || []).slice();
    if (data.cheatsheetFrom) {
      const src = RAW[data.cheatsheetFrom.cert].cheatsheet || [];
      cheatsheet = cheatsheet.concat(src.filter((g) => data.cheatsheetFrom.groups.includes(g.group)));
    }
    const glossary = cheatsheet.length > 0 && cheatsheet.every((g) => g.items.every((i) => i.d));
    return Object.assign({}, meta, { modules, lessons, flashcards: out.flashcards, quiz: out.quiz, labs: out.labs,
      cheatsheet, glossary, tips: data.tips || [], tasks: (window.EXAM_TASKS || {})[meta.id] || [] });
  }

  const CERTS = window.CERTS.map(buildCert);
  const certById = (id) => CERTS.find((c) => c.id === id);

  /* ---------- version info and problem reports ---------- */
  const ABOUT = { app: "2026.12.2", k8s: "v1.34", updated: "December 2026",
    repo: "https://github.com/AnirudhReddy58/kubernetes-cert-prep", curriculum: "https://github.com/cncf/curriculum" };
  // A link that opens a pre-filled GitHub issue for one piece of content.
  function reportLink(kind, id, title, extra) {
    const body = [`**Where:** ${C.name} ${kind} \`${id}\``, `**Title:** ${title}`, extra ? `**Detail:** ${extra}` : "",
      `**App version:** ${ABOUT.app} (content for Kubernetes ${ABOUT.k8s})`, "", "**What's wrong?**", "", "", "**What should it say or do instead?**", ""]
      .filter((l, i) => l !== "" || i > 3).join("\n");
    const url = `${ABOUT.repo}/issues/new?title=${encodeURIComponent(`[${C.name}] ${kind}: ${title}`)}&body=${encodeURIComponent(body)}`;
    return `<a class="report small" href="${url}" target="_blank" rel="noopener" title="Opens a GitHub issue (needs a GitHub account)">⚑ Report a problem</a>`;
  }
  const versionLine = () => `<p class="version-line small muted">Written for Kubernetes ${ABOUT.k8s} · Content updated ${ABOUT.updated} ·
    <a href="${ABOUT.curriculum}" target="_blank" rel="noopener">Check the current exam version</a></p>`;

  /* ---------- persistence ---------- */
  const app = document.getElementById("app");
  const STORE_KEY = "cka-prep-v1";
  const defaultState = () => ({ cert: "cka", known: {}, quiz: {}, labs: {}, exams: [], lessons: {}, srs: {}, activity: {}, plan: {}, px: {} });
  let state;
  try {
    state = Object.assign(defaultState(), JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
  } catch (e) {
    state = defaultState();
  }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } };
  let C = certById(state.cert) || certById("cka");

  /* ---------- daily activity, streaks ---------- */
  const DAY = 86400000;
  const dayKey = (t) => new Date(t === undefined ? Date.now() : t).toLocaleDateString("en-CA");   // YYYY-MM-DD, local time
  const startOfDay = (t) => { const d = new Date(t === undefined ? Date.now() : t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  function bump(kind, n) {
    const k = dayKey();
    const a = (state.activity[k] = state.activity[k] || {});
    a[kind] = (a[kind] || 0) + (n || 1);
    const cutoff = dayKey(Date.now() - 120 * DAY);
    Object.keys(state.activity).forEach((d) => { if (d < cutoff) delete state.activity[d]; });
  }
  const today = () => state.activity[dayKey()] || {};
  function streak() {
    let n = 0, t = Date.now();
    if (!state.activity[dayKey(t)]) t -= DAY;            // today not started yet: count up to yesterday
    while (state.activity[dayKey(t)]) { n++; t -= DAY; }
    return n;
  }

  /* ---------- spaced repetition (Leitner boxes) ---------- */
  const SRS_DAYS = [0, 1, 3, 7, 16, 35];
  const isDue = (card, now) => { const r = state.srs[card.id]; return !r || r.due <= (now || Date.now()); };
  const dueCards = (cert) => (cert || C).flashcards.filter((c) => isDue(c));
  function review(card, gotIt) {
    const r = state.srs[card.id] || { b: 0 };
    r.b = gotIt ? Math.min(r.b + 1, SRS_DAYS.length - 1) : 0;
    r.due = gotIt ? startOfDay() + SRS_DAYS[r.b] * DAY : Date.now();
    state.srs[card.id] = r;
    if (gotIt) state.known[card.id] = true; else delete state.known[card.id];
    bump("cards");
  }
  function nextReviewText(card) {
    const r = state.srs[card.id];
    if (!r) return "New";
    if (r.due <= Date.now()) return r.b ? "Due for review" : "Learning";
    const days = Math.round((r.due - startOfDay()) / DAY);
    return days <= 1 ? "Next review tomorrow" : `Next review in ${days} days`;
  }

  /* ---------- helpers ---------- */
  const h = (html) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content;
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const domainOf = (id, cert) => (cert || C).domains.find((d) => d.id === id);
  const domainName = (id) => (domainOf(id) || {}).name || "All domains";
  const nav = (hash) => (location.hash === hash ? render() : (location.hash = hash));

  function setCert(id) {
    const next = certById(id);
    if (!next || next === C) return;
    C = next;
    state.cert = id;
    save();
    fc.deck = []; fc.domain = "all"; fc.cert = null;
    qz.set = []; qz.domain = "all";
    if (ex.running) { clearInterval(ex.timer); ex.running = false; }
    clearInterval(pxTimer);
    ex.result = null;
    updateHeader();
  }

  function domainChips(active, onPick) {
    const wrap = document.createElement("div");
    wrap.className = "chips";
    [{ id: "all", short: "All" }].concat(C.domains).forEach((d) => {
      const b = document.createElement("button");
      b.className = "chip" + (d.id === active ? " active" : "");
      b.textContent = d.short || d.name;
      b.title = d.name || "All domains";
      b.onclick = () => onPick(d.id);
      wrap.appendChild(b);
    });
    return wrap;
  }

  function addCopyButtons(root) {
    if (!root) return;
    root.querySelectorAll("pre").forEach((pre) => {
      if (pre.querySelector(".copy")) return;
      const btn = document.createElement("button");
      btn.className = "copy";
      btn.textContent = "Copy";
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const text = pre.innerText.replace(/(Copy|Copied)\s*$/, "").trim();
        try { navigator.clipboard.writeText(text).catch(() => {}); } catch (e) { /* clipboard unavailable */ }
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = "Copy"), 1200);
      };
      pre.appendChild(btn);
    });
  }

  // In-page confirmation dialog (native confirm() is blocked in sandboxed frames).
  function ask(message, onYes) {
    const wrap = h(`<div class="modal-bg" role="dialog" aria-modal="true"><div class="card modal">
      <p style="margin-top:0">${esc(message)}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn secondary" data-no>Cancel</button><button class="btn" data-yes>OK</button></div></div></div>`).firstElementChild;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.querySelector("[data-no]").onclick = close;
    wrap.querySelector("[data-yes]").onclick = () => { close(); onYes(); };
    wrap.onclick = (e) => { if (e.target === wrap) close(); };
    wrap.querySelector("[data-yes]").focus();
  }

  function renderQuestion(container, q, onAnswer) {
    const order = shuffle(q.options.map((_, i) => i));
    container.appendChild(h(`<h3 class="qtext">${esc(q.q)}</h3>`));
    const opts = document.createElement("div");
    opts.className = "options";
    container.appendChild(opts);
    order.forEach((oi) => {
      const b = document.createElement("button");
      b.className = "option";
      b.textContent = q.options[oi];
      b.dataset.i = oi;
      b.onclick = () => onAnswer(oi, opts);
      opts.appendChild(b);
    });
    return opts;
  }

  function revealAnswer(opts, q, chosen) {
    opts.querySelectorAll(".option").forEach((b) => {
      b.disabled = true;
      const i = +b.dataset.i;
      if (i === q.answer) b.classList.add("correct");
      else if (i === chosen) b.classList.add("wrong");
    });
  }

  /* ---------- progress maths ---------- */
  function domainStats(id, cert) {
    cert = cert || C;
    const lessons = [].concat(...cert.modules.filter((m) => m.domain === id).map((m) => m.lessons));
    const lessonsDone = lessons.filter((l) => state.lessons[l]).length;
    const cards = cert.flashcards.filter((c) => c.d === id);
    const known = cards.filter((c) => state.known[c.id]).length;
    let right = 0, seen = 0;
    cert.quiz.filter((q) => q.d === id).forEach((q) => {
      const s = state.quiz[q.id];
      if (s) { seen += s.n; right += s.ok; }
    });
    const labs = cert.labs.filter((l) => l.d === id);
    const labsDone = labs.filter((l) => state.labs[l.id]).length;
    // Readiness: equal blend of the parts this domain has (lessons, cards, quiz accuracy, labs).
    const parts = [];
    if (lessons.length) parts.push(pct(lessonsDone, lessons.length));
    if (cards.length) parts.push(pct(known, cards.length));
    parts.push(pct(right, seen));
    if (labs.length) parts.push(pct(labsDone, labs.length));
    const readiness = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
    return { lessonsDone, lessons: lessons.length, known, cards: cards.length, right, seen, quizPct: pct(right, seen),
      labsDone, labs: labs.length, readiness };
  }

  function overall(cert) {
    cert = cert || C;
    let weighted = 0, total = 0;
    cert.domains.forEach((d) => { weighted += domainStats(d.id, cert).readiness * d.weight; total += d.weight; });
    return Math.round(weighted / total);
  }

  const lessonsDoneIn = (cert) => cert.lessons.filter((l) => state.lessons[l.id]).length;
  const nextLessonIn = (cert) => cert.lessons.find((l) => !state.lessons[l.id]);
  const examsFor = (cert) => state.exams.filter((e) => (e.cert || "cka") === cert.id);

  /* ---------- header ---------- */
  function updateHeader() {
    const sel = document.getElementById("cert-select");
    if (sel) sel.value = C.id;
    const labs = document.querySelector('#nav a[data-route="labs"]');
    if (labs) labs.hidden = !C.labs.length;
    const fcLink = document.querySelector('#nav a[data-route="flashcards"]');
    if (fcLink) {
      const n = C.flashcards.filter((c) => state.srs[c.id] && isDue(c)).length;
      fcLink.innerHTML = `Flashcards${n ? ` <span class="badge" title="${n} cards due for review">${n}</span>` : ""}`;
    }
    const cs = document.querySelector('#nav a[data-route="cheatsheet"]');
    if (cs) cs.textContent = C.glossary ? "Glossary" : "Cheat Sheet";
    document.title = C.name + " Prep — Kubernetes Certification Study App";
  }

  function buildHeader() {
    const sel = document.getElementById("cert-select");
    sel.innerHTML = CERTS.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
    sel.onchange = () => { setCert(sel.value); nav("#home"); };
    updateHeader();
  }

  /* ---------- views ---------- */
  function viewCerts() {
    app.innerHTML = "";
    app.appendChild(h(`<h1>Kubernetes certifications</h1>
      <p class="sub">Five CNCF certifications, each with a full course, practice and a mock exam. Progress on shared lessons and questions counts towards every certification that uses them.</p>
      <div class="card path"><b>Suggested path:</b> KCNA → CKAD or CKA → CKS. Add KCSA after KCNA if you're heading into security. CKS requires an active CKA.</div>
      <div class="grid cert-grid" id="certs"></div>`));
    const grid = app.querySelector("#certs");
    CERTS.forEach((c) => {
      const done = lessonsDoneIn(c);
      const ready = overall(c);
      grid.appendChild(h(`<div class="card cert-card ${c === C ? "current" : ""}">
        <div class="row spread"><span class="cert-name">${esc(c.name)}</span><span class="tag">${esc(c.level)}</span></div>
        <h3>${esc(c.full)}</h3>
        <p class="muted small">${esc(c.about)}</p>
        <ul class="facts small">
          <li>${esc(c.format)}</li><li>${esc(c.duration)} · ${esc(c.questions)}</li>
          <li>Pass mark ${c.passMark}% · Prerequisite: ${esc(c.prereq)}</li>
          <li>${c.lessons.length} lessons · ${c.quiz.length} questions · ${c.flashcards.length} cards${c.labs.length ? " · " + c.labs.length + " labs" : ""}${c.tasks.length ? " · " + c.tasks.length + " exam tasks" : ""}</li>
        </ul>
        <div class="small muted">Readiness ${ready}% · ${done}/${c.lessons.length} lessons</div>
        <div class="bar ${ready >= c.passMark ? "good" : ""}"><span style="width:${ready}%"></span></div>
        <button class="btn" style="margin-top:14px" data-cert="${c.id}">${c === C ? "Continue " + esc(c.name) : "Study " + esc(c.name)} →</button>
      </div>`));
    });
    grid.querySelectorAll("[data-cert]").forEach((b) => (b.onclick = () => { setCert(b.dataset.cert); nav("#home"); }));
  }

  function viewDashboard() {
    const cardIds = new Set(C.flashcards.map((c) => c.id));
    const known = Object.keys(state.known).filter((k) => state.known[k] && cardIds.has(k)).length;
    let right = 0, seen = 0;
    C.quiz.forEach((q) => { const s = state.quiz[q.id]; if (s) { right += s.ok; seen += s.n; } });
    const labsDone = C.labs.filter((l) => state.labs[l.id]).length;
    const exams = examsFor(C);
    const best = exams.reduce((m, e) => Math.max(m, e.score), 0);
    const ready = overall();
    const lessonsDone = lessonsDoneIn(C);
    const next = nextLessonIn(C);
    const nextMod = next && C.modules.find((m) => m.lessons.includes(next.id));

    app.innerHTML = "";
    app.appendChild(h(`
      <div class="row spread"><h1>${esc(C.name)}: ${esc(C.full)}</h1><a href="#certs" class="small">All certifications</a></div>
      <p class="sub">${esc(C.about)} The course covers every topic in the official curriculum: see the <a href="#syllabus">curriculum map</a>.</p>
      <div class="facts-row">
        <div><span>Format</span>${esc(C.format)}</div><div><span>Duration</span>${esc(C.duration)}</div>
        <div><span>Questions</span>${esc(C.questions)}</div><div><span>Pass mark</span>${C.passMark}%</div><div><span>Prerequisite</span>${esc(C.prereq)}</div>
      </div>
      <div class="card continue">
        <div>
          <div class="stat-label">${next ? (lessonsDone ? "Continue learning" : "Start the course") : "Course complete"}</div>
          <h3 style="margin:4px 0">${next ? esc(next.title) : "You've finished every lesson. Take the mock exam!"}</h3>
          <div class="small muted">${lessonsDone}/${C.lessons.length} lessons done${next ? " · " + esc(nextMod.name) + " · " + next.mins + " min" : ""}</div>
          <div class="bar"><span style="width:${pct(lessonsDone, C.lessons.length)}%"></span></div>
        </div>
        <a class="btn" href="${next ? "#learn-" + next.id : "#exam"}">${next ? (lessonsDone ? "Continue →" : "Start lesson 1 →") : "Mock exam →"}</a>
      </div>
      <div id="plan"></div>
      <div class="grid">
        <div class="card"><div class="stat">${ready}%</div><div class="stat-label">Weighted readiness</div><div class="bar ${ready >= C.passMark ? "good" : ""}"><span style="width:${ready}%"></span></div></div>
        <div class="card"><div class="stat">${known}/${C.flashcards.length}</div><div class="stat-label">Flashcards mastered</div></div>
        <div class="card"><div class="stat">${seen ? pct(right, seen) + "%" : "–"}</div><div class="stat-label">Quiz accuracy (${seen} answered)</div></div>
        ${C.labs.length ? `<div class="card"><div class="stat">${labsDone}/${C.labs.length}</div><div class="stat-label">Labs completed</div></div>` : ""}
        <div class="card"><div class="stat">${exams.length ? best + "%" : "–"}</div><div class="stat-label">Best mock exam (pass mark ${C.passMark}%)</div></div>
        <div class="card"><div class="stat">${streak()}${streak() ? " 🔥" : ""}</div><div class="stat-label">Day streak (days in a row you studied)</div></div>
      </div>
      <h2>Exam domains</h2>
      <div class="grid" id="domains"></div>
      <h2>Exam tips</h2>
      <div class="card"><ul class="tips">${C.tips.map((t) => `<li>${t}</li>`).join("")}</ul></div>
      <h2>Your data</h2>
      <div class="card"><p class="muted small" style="margin-top:0">Your progress is saved in this browser only. Export a backup to move it to another device or browser, or to keep it safe if you clear your browser data.</p>
        <div class="row"><button class="btn secondary" id="export">Export backup</button><button class="btn secondary" id="import">Import backup</button><button class="btn secondary" id="reset">Reset all progress</button></div></div>
      ${versionLine()}
    `));
    renderPlan(app.querySelector("#plan"));
    app.querySelector("#export").onclick = exportBackup;
    app.querySelector("#import").onclick = importBackup;

    const grid = app.querySelector("#domains");
    C.domains.forEach((d) => {
      const s = domainStats(d.id);
      const el = h(`
        <div class="card clickable" title="Open this domain's lessons">
          <span class="weight">${d.weight}%</span>
          <h3>${esc(d.name)}</h3>
          <p class="muted small">${esc(d.summary)}</p>
          <div class="small muted">Lessons ${s.lessonsDone}/${s.lessons} · Cards ${s.known}/${s.cards} · Quiz ${s.seen ? s.quizPct + "%" : "–"}${s.labs ? ` · Labs ${s.labsDone}/${s.labs}` : ""}</div>
          <div class="bar ${s.readiness >= C.passMark ? "good" : ""}"><span style="width:${s.readiness}%"></span></div>
        </div>`);
      el.firstElementChild.onclick = () => nav("#learn-" + d.id);
      grid.appendChild(el);
    });

    app.querySelector("#reset").onclick = () => {
      ask("Clear all saved progress for every certification?", () => {
        const cert = state.cert;
        state = defaultState();
        state.cert = cert;
        save();
        render();
      });
    };
  }

  /* ---------- modal ---------- */
  function modal(inner) {
    const wrap = h(`<div class="modal-bg" role="dialog" aria-modal="true"><div class="card modal wide">${inner}</div></div>`).firstElementChild;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.onclick = (e) => { if (e.target === wrap) close(); };
    wrap.querySelectorAll("[data-close]").forEach((b) => (b.onclick = close));
    return { el: wrap, close };
  }

  /* ---------- backup: export and import ---------- */
  function exportBackup() {
    const text = JSON.stringify({ app: "k8s-cert-prep", format: 1, exported: new Date().toISOString(), state });
    const m = modal(`<h3 style="margin-top:0">Export backup</h3>
      <p class="small muted">Download the file, or copy the text and keep it somewhere safe (a note or an email to yourself). Import it on any device to restore your progress.</p>
      <textarea class="paste" rows="6" readonly id="bk">${esc(text)}</textarea>
      <div class="row" style="margin-top:8px"><a class="btn" id="dl" download="k8s-cert-prep-backup-${dayKey()}.json" href="#">Download file</a><button class="btn secondary" id="cp">Copy text</button><button class="btn secondary" data-close>Close</button></div>`);
    try { m.el.querySelector("#dl").href = URL.createObjectURL(new Blob([text], { type: "application/json" })); } catch (e) { m.el.querySelector("#dl").remove(); }
    m.el.querySelector("#cp").onclick = (ev) => {
      const ta = m.el.querySelector("#bk"); ta.select();
      try { navigator.clipboard.writeText(text).catch(() => document.execCommand("copy")); } catch (e) { document.execCommand("copy"); }
      ev.target.textContent = "Copied";
    };
  }

  function importBackup() {
    const m = modal(`<h3 style="margin-top:0">Import backup</h3>
      <p class="small muted">Choose a backup file, or paste the backup text. This replaces the progress saved in this browser.</p>
      <input type="file" id="file" accept=".json,application/json">
      <textarea class="paste" rows="5" id="txt" placeholder="…or paste the backup text here"></textarea>
      <p class="small" id="msg"></p>
      <div class="row"><button class="btn" id="restore">Restore</button><button class="btn secondary" data-close>Cancel</button></div>`);
    const msg = m.el.querySelector("#msg");
    m.el.querySelector("#file").onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { m.el.querySelector("#txt").value = r.result; msg.textContent = `Loaded ${f.name}. Press Restore.`; };
      r.readAsText(f);
    };
    m.el.querySelector("#restore").onclick = () => {
      let data;
      try { data = JSON.parse(m.el.querySelector("#txt").value); } catch (e) { msg.textContent = "That isn't a valid backup: it couldn't be read."; return; }
      if (!data || data.app !== "k8s-cert-prep" || typeof data.state !== "object" || !data.state) { msg.textContent = "That isn't a backup from this app."; return; }
      const when = data.exported ? new Date(data.exported).toLocaleString() : "an unknown date";
      m.close();
      ask(`Replace the progress in this browser with the backup from ${when}?`, () => {
        state = Object.assign(defaultState(), data.state);
        save();
        C = certById(state.cert) || certById("cka");
        fc.deck = []; fc.cert = null; qz.set = [];
        render();
      });
    };
  }

  /* ---------- study plan ---------- */
  function planFor(cert) {
    const plan = state.plan[cert.id];
    if (!plan || !plan.date) return null;
    const exam = new Date(plan.date + "T00:00:00").getTime();
    const daysLeft = Math.round((exam - startOfDay()) / DAY);
    return { plan, exam, daysLeft };
  }

  // Today's tasks, fixed for the day once made so finished items stay on the list.
  function todaysTasks(cert, p) {
    const key = dayKey();
    if (p.plan.today && p.plan.today.date === key) return p.plan.today;
    const lessonsLeft = cert.lessons.filter((l) => !state.lessons[l.id]);
    const reviewDays = Math.min(7, Math.floor(p.daysLeft / 4));
    const learnDays = Math.max(1, p.daysLeft - reviewDays);
    const finalStretch = p.daysLeft <= reviewDays || !lessonsLeft.length;
    const t = { date: key, lessons: [], lab: null, cards: 0, quiz: 0, mock: false, perDay: 0, finalStretch };
    if (!finalStretch) {
      t.perDay = Math.ceil(lessonsLeft.length / learnDays);
      t.lessons = lessonsLeft.slice(0, t.perDay).map((l) => l.id);
    }
    const due = dueCards(cert).length;
    t.cards = Math.min(due, finalStretch ? 40 : 20);
    if (cert.labs.length) {
      // A lab from a domain you've already studied, if there is one.
      const studied = new Set(cert.modules.filter((m) => m.lessons.some((id) => state.lessons[id])).map((m) => m.domain));
      const open = cert.labs.filter((l) => !state.labs[l.id]);
      const lab = open.find((l) => studied.has(l.d)) || (finalStretch ? open[0] : null);
      if (lab) t.lab = lab.id;
    }
    t.quiz = 10;
    t.mock = finalStretch && p.daysLeft >= 1 && p.daysLeft % 2 === 1;
    p.plan.today = t;
    save();
    return t;
  }

  function renderPlan(el) {
    const p = planFor(C);
    if (!p) {
      el.appendChild(h(`<div class="card plan"><h3 style="margin-top:0">Study plan</h3>
        <p class="muted">Tell the app your exam date and it'll split the course into daily goals: lessons, flashcard reviews, labs and, in the last week, mock exams.</p>
        <div class="row"><label class="small" for="pdate">Exam date</label><input type="date" id="pdate" min="${dayKey(Date.now() + DAY)}" value="${(state.plan[C.id] || {}).prev || dayKey(Date.now() + 30 * DAY)}">
        <button class="btn" id="pset">Make my plan</button></div>
        <p class="small muted" style="margin-bottom:0">Not booked yet? Pick a target date; you can change it any time.</p></div>`));
      el.querySelector("#pset").onclick = () => {
        const v = el.querySelector("#pdate").value;
        if (!v || v <= dayKey()) return;
        state.plan[C.id] = { date: v };
        save(); render();
      };
      return;
    }
    const examText = new Date(p.exam).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const controls = `<div class="row small"><button class="linkish" id="pchange">Change date</button><button class="linkish" id="pdrop">Remove plan</button></div>`;
    if (p.daysLeft <= 0) {
      el.appendChild(h(`<div class="card plan"><h3 style="margin-top:0">${p.daysLeft === 0 ? "Exam day. Good luck! 🍀" : "Your exam date has passed"}</h3>
        <p class="muted">${p.daysLeft === 0 ? `Skim the <a href="#cheatsheet">cheat sheet</a>, set up your aliases early, and skip tasks that take too long: come back to them at the end.` : `It was on ${examText}. Set a new date if you're taking it again or haven't booked yet.`}</p>${controls}</div>`));
    } else {
      const t = todaysTasks(C, p);
      const a = today();
      const lessonsLeft = C.lessons.filter((l) => !state.lessons[l.id]).length;
      const items = [];
      t.lessons.forEach((id) => items.push({ done: !!state.lessons[id], html: `Lesson: <a href="#learn-${id}">${esc(POOL[id].title)}</a>` }));
      if (t.cards) items.push({ done: (a.cards || 0) >= t.cards, html: `Review <a href="#flashcards">${t.cards} flashcards</a> <span class="muted">(${Math.min(a.cards || 0, t.cards)}/${t.cards})</span>` });
      if (t.lab) { const lab = C.labs.find((l) => l.id === t.lab); if (lab) items.push({ done: !!state.labs[lab.id], html: `Lab: <a href="#labs-${lab.d}">${esc(lab.title)}</a>` }); }
      items.push({ done: (a.quiz || 0) >= t.quiz, html: `Answer <a href="#quiz">${t.quiz} quiz questions</a> <span class="muted">(${Math.min(a.quiz || 0, t.quiz)}/${t.quiz})</span>` });
      if (t.mock) items.push({ done: (a.exams || 0) > 0, html: `Take a <a href="#exam">mock exam</a>${C.practical ? " (the hands-on one)" : ""}` });
      const doneN = items.filter((i) => i.done).length;
      const tight = t.perDay > 4;
      el.appendChild(h(`<div class="card plan">
        <div class="row spread"><h3 style="margin:0">Today's plan</h3><span class="tag ${doneN === items.length ? "done" : ""}">${doneN}/${items.length} done</span></div>
        <p class="small muted">${p.daysLeft} day${p.daysLeft > 1 ? "s" : ""} until your exam on ${examText}. ${t.finalStretch ? "Final stretch: review, practise and take mock exams." : `${lessonsLeft} lesson${lessonsLeft === 1 ? "" : "s"} to go, about ${t.perDay} a day.`}</p>
        ${tight ? `<p class="small warn-text">That's a tight schedule. Consider a later date, or focus on the heaviest domains first.</p>` : ""}
        <ul class="plan-list">${items.map((i) => `<li class="${i.done ? "ok" : ""}">${i.html}</li>`).join("")}</ul>
        ${doneN === items.length ? `<p class="small" style="color:var(--good)">All done for today. Nice work!</p>` : ""}
        ${controls}</div>`));
    }
    el.querySelector("#pchange").onclick = () => { state.plan[C.id] = { prev: p.plan.date }; save(); render(); };
    el.querySelector("#pdrop").onclick = () => ask("Remove your study plan for " + C.name + "?", () => { delete state.plan[C.id]; save(); render(); });
  }

  /* Curriculum map */
  function viewSyllabus() {
    app.innerHTML = "";
    let covered = 0, total = 0;
    C.domains.forEach((d) => d.topics.forEach((t) => { total++; if (t.l.every((id) => state.lessons[id])) covered++; }));
    app.appendChild(h(`<h1>${esc(C.name)} curriculum map</h1>
      <p class="sub">Every competency in the official ${esc(C.name)} curriculum, with the lessons that teach it. A topic is ticked when you've completed all its lessons. You've covered ${covered} of ${total} topics.</p>
      <div class="bar ${covered === total ? "good" : ""}" style="margin-bottom:22px"><span style="width:${pct(covered, total)}%"></span></div>
      <div id="syl"></div>`));
    const wrap = app.querySelector("#syl");
    C.domains.forEach((d) => {
      wrap.appendChild(h(`<section class="card module">
        <div class="row spread"><h2 style="margin:0">${esc(d.name)}</h2><span class="weight" style="float:none">${d.weight}%</span></div>
        <ul class="topic-list">${d.topics.map((t) => {
          const done = t.l.every((id) => state.lessons[id]);
          return `<li class="${done ? "is-done" : ""}"><span class="tick" aria-hidden="true">${done ? "✓" : ""}</span>
            <div><div>${esc(t.t)}</div><div class="small">${t.l.filter((id) => POOL[id]).map((id) =>
              `<a href="#learn-${id}" class="${state.lessons[id] ? "lesson-done" : ""}">${esc(POOL[id].title)}</a>`).join(" · ")}</div></div></li>`;
        }).join("")}</ul>
      </section>`));
    });
  }

  /* Learn */
  function lessonBody(lesson) {
    return lesson.body.replace(/\{\{(\w+)\}\}/g, (_, k) => DIAGRAMS[k] || "");
  }

  function viewLearn(param) {
    const lesson = POOL[param];
    if (lesson) {
      if (!C.lessons.includes(lesson)) {
        const owner = CERTS.find((c) => c.lessons.includes(lesson));
        if (owner) setCert(owner.id);
      }
      return viewLesson(lesson);
    }
    const focus = C.modules.find((m) => m.id === param);
    const done = lessonsDoneIn(C);
    const mins = C.lessons.reduce((a, l) => a + l.mins, 0);
    const next = nextLessonIn(C);
    app.innerHTML = "";
    app.appendChild(h(`<h1>${esc(C.name)} course</h1>
      <p class="sub">${C.lessons.length} lessons in ${C.modules.length} modules, about ${Math.round(mins / 60)} hours of reading, covering every topic in the <a href="#syllabus">official curriculum</a>. Work through them in order; after each module, practise with its flashcards, quiz${C.labs.length ? " and labs" : ""}.</p>
      ${versionLine()}
      <div class="card continue">
        <div><div class="stat-label">Course progress</div><div class="stat">${done}/${C.lessons.length}</div>
        <div class="bar ${done === C.lessons.length ? "good" : ""}"><span style="width:${pct(done, C.lessons.length)}%"></span></div></div>
        ${next ? `<a class="btn" href="#learn-${next.id}">${done ? "Continue" : "Start"}: ${esc(next.title)} →</a>` : `<a class="btn good" href="#exam">Take the mock exam →</a>`}
      </div>
      <div id="modules"></div>`));

    const wrap = app.querySelector("#modules");
    const offset = C.modules[0].domain ? 1 : 0;
    C.modules.forEach((m, mi) => {
      const md = m.lessons.filter((id) => state.lessons[id]).length;
      const dom = m.domain && domainOf(m.domain);
      wrap.appendChild(h(`<section class="card module" id="mod-${m.id}">
        <div class="row spread"><h2 style="margin:0">${mi + offset}. ${esc(m.name)}</h2>
          <span class="row">${dom ? `<span class="weight" style="float:none">${dom.weight}% of exam</span>` : `<span class="tag">Start here</span>`}<span class="tag ${md === m.lessons.length ? "done" : ""}">${md}/${m.lessons.length}</span></span></div>
        <p class="muted">${esc(m.intro)}</p>
        <ol class="lesson-list">${m.lessons.map((id) => POOL[id]).map((l) => `<li><a href="#learn-${l.id}" class="${state.lessons[l.id] ? "is-done" : ""}">
          <span class="tick" aria-hidden="true">${state.lessons[l.id] ? "✓" : ""}</span><span>${esc(l.title)}</span><span class="muted small">${l.mins} min</span></a></li>`).join("")}</ol>
        ${dom ? `<div class="row small practise"><span class="muted">Practise:</span>
          <a href="#flashcards-${dom.id}">Flashcards</a><a href="#quiz-${dom.id}">Quiz</a>${C.labs.some((l) => l.d === dom.id) ? `<a href="#labs-${dom.id}">Labs</a>` : ""}<a href="#syllabus">Curriculum topics</a></div>` : ""}
      </section>`));
    });
    if (focus) {
      const el = document.getElementById("mod-" + focus.id);
      if (el) setTimeout(() => el.scrollIntoView({ block: "start" }), 0);
    }
  }

  function viewLesson(lesson) {
    const mod = C.modules.find((m) => m.lessons.includes(lesson.id));
    const idx = C.lessons.indexOf(lesson);
    const prev = C.lessons[idx - 1], next = C.lessons[idx + 1];
    const modLessons = mod.lessons.map((id) => POOL[id]);
    const pos = modLessons.indexOf(lesson) + 1;
    const isDone = !!state.lessons[lesson.id];
    const dom = mod.domain && domainOf(mod.domain);
    const labs = C.labs.filter((l) => (lesson.labs || []).includes(l.id));
    const topics = [].concat(...C.domains.map((d) => d.topics.filter((t) => t.l.includes(lesson.id))));
    const others = CERTS.filter((c) => c !== C && c.lessons.includes(lesson)).map((c) => c.name);

    app.innerHTML = "";
    app.appendChild(h(`<div class="lesson-layout">
      <aside class="lesson-nav">
        <a href="#learn-${mod.id}" class="small">← ${esc(mod.name)}</a>
        <ol>${modLessons.map((l) => `<li><a href="#learn-${l.id}" class="${l === lesson ? "current" : ""} ${state.lessons[l.id] ? "is-done" : ""}">
          <span class="tick" aria-hidden="true">${state.lessons[l.id] ? "✓" : ""}</span>${esc(l.title)}</a></li>`).join("")}</ol>
      </aside>
      <article class="lesson">
        <div class="progress-label"><a href="#learn">${esc(C.name)} course</a> / ${esc(mod.name)} · Lesson ${pos} of ${modLessons.length} · ${lesson.mins} min read</div>
        <h1>${esc(lesson.title)}</h1>
        ${topics.length ? `<div class="covers small"><b>Curriculum topics covered:</b> ${topics.map((t) => esc(t.t)).join("; ")}</div>` : ""}
        <div class="lesson-body">${lessonBody(lesson)}</div>
        <div class="keys"><h3>Key takeaways</h3><ul>${lesson.keys.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></div>
        ${lesson.check && lesson.check.length ? `<h2>Check yourself</h2><div id="checks"></div>` : ""}
        ${dom || labs.length ? `<div class="card practise-box"><h3>Practise this</h3><div class="row">
          ${labs.map((l) => `<a class="btn secondary" href="#labs-${l.d}">Lab: ${esc(l.title)}</a>`).join("")}
          ${dom ? `<a class="btn secondary" href="#flashcards-${dom.id}">Flashcards</a><a class="btn secondary" href="#quiz-${dom.id}">Quiz</a>${!labs.length && C.labs.some((l) => l.d === dom.id) ? `<a class="btn secondary" href="#labs-${dom.id}">Labs</a>` : ""}` : ""}
        </div></div>` : ""}
        ${others.length ? `<p class="small muted">This lesson is also part of the ${others.join(", ")} course${others.length > 1 ? "s" : ""}.</p>` : ""}
        <div class="row spread small muted lesson-meta"><span>Written for Kubernetes ${ABOUT.k8s} · Updated ${ABOUT.updated}</span>${reportLink("lesson", lesson.id, lesson.title)}</div>
        <div class="row spread lesson-foot">
          ${prev ? `<a class="btn secondary" href="#learn-${prev.id}">← Previous</a>` : "<span></span>"}
          <div class="row">
            <button class="btn ${isDone ? "secondary" : "good"}" id="done">${isDone ? "✓ Completed (undo)" : next ? "Mark complete and continue →" : "Mark complete"}</button>
            ${next && isDone ? `<a class="btn" href="#learn-${next.id}">Next lesson →</a>` : ""}
          </div>
        </div>
      </article></div>`));

    addCopyButtons(app.querySelector(".lesson-body"));

    const checks = app.querySelector("#checks");
    (lesson.check || []).forEach((q) => {
      const box = document.createElement("div");
      box.className = "card check";
      checks.appendChild(box);
      let answered = false;
      renderQuestion(box, q, (chosen, opts) => {
        if (answered) return;
        answered = true;
        revealAnswer(opts, q, chosen);
        box.appendChild(h(`<div class="explain"><b>${chosen === q.answer ? "Correct." : "Not quite."}</b> ${esc(q.explain)}</div><div style="margin-top:6px">${reportLink("lesson question", lesson.id, q.q.slice(0, 80))}</div>`));
      });
    });

    app.querySelector("#done").onclick = () => {
      if (isDone) { delete state.lessons[lesson.id]; save(); viewLesson(lesson); return; }
      state.lessons[lesson.id] = true;
      bump("lessons");
      save();
      nav(next ? "#learn-" + next.id : "#learn");
      window.scrollTo(0, 0);
    };
    keyHandler = (e) => {
      if (e.target.tagName === "INPUT") return;
      if (e.key === "ArrowRight" && next) nav("#learn-" + next.id);
      else if (e.key === "ArrowLeft" && prev) nav("#learn-" + prev.id);
    };
  }

  /* Flashcards, with spaced repetition */
  const fc = { domain: "all", mode: "due", deck: [], i: 0, cert: null };
  function buildDeck() {
    const inDomain = C.flashcards.filter((c) => fc.domain === "all" || c.d === fc.domain);
    if (fc.mode === "due") {
      // Cards due for review first (oldest first), then new cards in random order.
      const seen = inDomain.filter((c) => state.srs[c.id] && isDue(c)).sort((a, b) => state.srs[a.id].due - state.srs[b.id].due);
      fc.deck = seen.concat(shuffle(inDomain.filter((c) => !state.srs[c.id])));
    } else if (fc.mode === "learning") {
      fc.deck = shuffle(inDomain.filter((c) => !state.known[c.id]));
    } else {
      fc.deck = shuffle(inDomain);
    }
    fc.i = 0; fc.cert = C;
  }

  function viewFlashcards(param) {
    if (param && param !== fc.domain && (param === "all" || domainOf(param))) { fc.domain = param; buildDeck(); }
    if (fc.cert !== C || (!fc.deck.length && fc.mode === "all")) buildDeck();
    const inDomain = C.flashcards.filter((c) => fc.domain === "all" || c.d === fc.domain);
    const dueN = inDomain.filter((c) => state.srs[c.id] && isDue(c)).length;
    const newN = inDomain.filter((c) => !state.srs[c.id]).length;
    const learnN = inDomain.filter((c) => !state.known[c.id]).length;

    app.innerHTML = "";
    app.appendChild(h(`<h1>${esc(C.name)} flashcards</h1><p class="sub">Cards you know come back after longer and longer gaps (1, 3, 7, 16, then 35 days); cards you miss come back straight away. Space flips a card, ← and → move.</p>`));
    app.appendChild(domainChips(fc.domain, (id) => { fc.domain = id; buildDeck(); nav("#flashcards-" + id); }));
    app.appendChild(h(`<div class="seg" role="tablist">
      <button class="${fc.mode === "due" ? "active" : ""}" data-mode="due">Review today <span class="muted">${dueN} due · ${newN} new</span></button>
      <button class="${fc.mode === "learning" ? "active" : ""}" data-mode="learning">Still learning <span class="muted">${learnN}</span></button>
      <button class="${fc.mode === "all" ? "active" : ""}" data-mode="all">All cards <span class="muted">${inDomain.length}</span></button></div>`));
    app.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { fc.mode = b.dataset.mode; buildDeck(); viewFlashcards(); }));
    const reviewed = today().cards || 0;

    if (!fc.deck.length) {
      const upcoming = inDomain.filter((c) => state.srs[c.id]).map((c) => state.srs[c.id].due).sort((a, b) => a - b)[0];
      app.appendChild(h(`<div class="card done-card"><h3 style="margin-top:0">${fc.mode === "learning" ? "No cards left to learn here." : "All caught up for today."}</h3>
        <p class="muted">${reviewed ? `You reviewed ${reviewed} card${reviewed > 1 ? "s" : ""} today. ` : ""}${upcoming ? `Next cards are due ${new Date(upcoming).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}.` : ""}</p>
        <button class="btn secondary" id="browse">Browse all cards</button></div>`));
      app.querySelector("#browse").onclick = () => { fc.mode = "all"; buildDeck(); viewFlashcards(); };
      updateHeader();
      return;
    }
    if (fc.i >= fc.deck.length) fc.i = 0;
    const card = fc.deck[fc.i];
    app.appendChild(h(`
      <div class="row spread progress-label"><span>${fc.mode === "due" ? `${fc.deck.length} left today` : `Card ${fc.i + 1} of ${fc.deck.length}`} · ${esc(domainName(card.d))}</span>
        <span class="tag ${state.known[card.id] ? "done" : ""}">${nextReviewText(card)}</span></div>
      <div class="flashcard" id="card" role="button" tabindex="0" aria-label="Flip card">
        <div class="flashcard-inner">
          <div class="face front"><div class="q">${card.q}</div><div class="hint">Click to reveal the answer</div></div>
          <div class="face back"><div>${card.a}</div></div>
        </div>
      </div>
      <div class="row spread">
        <button class="btn secondary" id="prev">← Prev</button>
        <div class="row">
          <button class="btn bad" id="learning">Still learning</button>
          <button class="btn good" id="gotit">Got it</button>
        </div>
        <button class="btn secondary" id="next">Next →</button>
      </div>
      <div class="row spread small muted" style="margin-top:10px"><span>${reviewed} reviewed today</span>${reportLink("flashcard", card.id, card.q.replace(/<[^>]+>/g, "").slice(0, 80))}</div>`));

    const cardEl = app.querySelector("#card");
    addCopyButtons(cardEl);
    const flip = () => cardEl.classList.toggle("flipped");
    cardEl.onclick = flip;
    const go = (delta) => { fc.i = (fc.i + delta + fc.deck.length) % fc.deck.length; viewFlashcards(); };
    const mark = (gotIt) => {
      review(card, gotIt);
      save();
      if (fc.mode === "due") {
        fc.deck.splice(fc.i, 1);
        if (!gotIt) fc.deck.push(card);                 // missed: see it again later in this session
      } else if (fc.mode === "learning" && gotIt) {
        fc.deck.splice(fc.i, 1);
      } else {
        fc.i++;
      }
      if (fc.i >= fc.deck.length) fc.i = 0;
      updateHeader();
      viewFlashcards();
    };
    app.querySelector("#prev").onclick = () => go(-1);
    app.querySelector("#next").onclick = () => go(1);
    app.querySelector("#gotit").onclick = () => mark(true);
    app.querySelector("#learning").onclick = () => mark(false);
    keyHandler = (e) => {
      if (e.target.tagName === "INPUT") return;
      if (e.key === " ") { e.preventDefault(); flip(); }
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
  }

  /* Practice quiz */
  const qz = { domain: "all", set: [], i: 0, score: 0, answered: false };
  function startQuiz() {
    const pool = C.quiz.filter((q) => qz.domain === "all" || q.d === qz.domain);
    qz.set = shuffle(pool).slice(0, 10);
    qz.i = 0; qz.score = 0; qz.answered = false;
  }

  function viewQuiz(param) {
    if (param && param !== qz.domain && (param === "all" || domainOf(param))) { qz.domain = param; startQuiz(); }
    if (!qz.set.length) startQuiz();
    const poolSize = C.quiz.filter((q) => qz.domain === "all" || q.d === qz.domain).length;
    app.innerHTML = "";
    app.appendChild(h(`<h1>${esc(C.name)} practice quiz</h1><p class="sub">Ten random questions from a pool of ${poolSize}, each with an explanation after you answer.</p>`));
    app.appendChild(domainChips(qz.domain, (id) => { qz.domain = id; startQuiz(); nav("#quiz-" + id); }));

    if (qz.i >= qz.set.length) {
      const p = pct(qz.score, qz.set.length);
      app.appendChild(h(`<div class="card" style="text-align:center">
        <div class="result-big ${p >= C.passMark ? "pass" : "fail"}">${qz.score}/${qz.set.length}</div>
        <p class="muted">${p >= C.passMark ? "Nice work. Try the timed mock exam next." : "Review the lessons for the topics you missed, then try again."}</p>
        <button class="btn" id="again">New quiz</button></div>`));
      app.querySelector("#again").onclick = () => { startQuiz(); viewQuiz(); };
      return;
    }

    const q = qz.set[qz.i];
    const box = document.createElement("div");
    box.className = "card";
    box.appendChild(h(`<div class="row spread progress-label" style="margin-bottom:8px"><span>Question ${qz.i + 1} of ${qz.set.length} · ${esc(domainName(q.d))}</span><span>Score: ${qz.score}</span></div>`));
    app.appendChild(box);
    renderQuestion(box, q, (chosen, opts) => {
      if (qz.answered) return;
      qz.answered = true;
      const ok = chosen === q.answer;
      if (ok) qz.score++;
      const s = state.quiz[q.id] || { n: 0, ok: 0 };
      s.n++; if (ok) s.ok++;
      state.quiz[q.id] = s; bump("quiz"); save();
      revealAnswer(opts, q, chosen);
      box.appendChild(h(`<div class="explain"><b>${ok ? "Correct." : "Not quite."}</b> ${esc(q.explain)}</div>
        <div class="row spread" style="margin:8px 0">${reportLink("quiz question", q.id, q.q.slice(0, 80))}</div>
        <button class="btn" id="nextq">${qz.i + 1 < qz.set.length ? "Next question →" : "See results"}</button>`));
      box.querySelector("#nextq").onclick = () => { qz.i++; qz.answered = false; viewQuiz(); };
      box.querySelector("#nextq").focus();
    });
  }

  /* Mock exam */
  const ex = { running: false, set: [], answers: [], i: 0, ends: 0, timer: null, result: null, cert: null };
  function examMix(cert) {
    const total = cert.mock.questions;
    const avail = {};
    const mix = {};
    let sum = 0;
    cert.domains.forEach((d) => {
      avail[d.id] = cert.quiz.filter((q) => q.d === d.id).length;
      mix[d.id] = Math.min(avail[d.id], Math.max(1, Math.round((total * d.weight) / 100)));
      sum += mix[d.id];
    });
    // Top up from the heaviest domains if rounding or small pools left us short.
    const order = cert.domains.slice().sort((a, b) => b.weight - a.weight);
    for (let i = 0; sum < total && i < total * order.length; i++) {
      const d = order[i % order.length];
      if (mix[d.id] < avail[d.id]) { mix[d.id]++; sum++; }
    }
    return mix;
  }
  function startExam() {
    ex.cert = C;
    ex.set = [];
    Object.entries(examMix(C)).forEach(([d, n]) => ex.set.push(...shuffle(C.quiz.filter((q) => q.d === d)).slice(0, n)));
    ex.set = shuffle(ex.set);
    ex.answers = new Array(ex.set.length).fill(null);
    ex.i = 0; ex.result = null; ex.running = true;
    ex.ends = Date.now() + C.mock.minutes * 60 * 1000;
    clearInterval(ex.timer);
    ex.timer = setInterval(tick, 1000);
  }
  function tick() {
    const el = document.getElementById("timer");
    const left = Math.max(0, ex.ends - Date.now());
    if (el) {
      const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      el.classList.toggle("low", left < 5 * 60000);
    }
    if (left === 0) finishExam();
  }
  function finishExam() {
    clearInterval(ex.timer);
    ex.running = false;
    let right = 0;
    const byDomain = {};
    ex.set.forEach((q, i) => {
      const ok = ex.answers[i] === q.answer;
      if (ok) right++;
      byDomain[q.d] = byDomain[q.d] || { ok: 0, n: 0 };
      byDomain[q.d].n++; if (ok) byDomain[q.d].ok++;
      const s = state.quiz[q.id] || { n: 0, ok: 0 };
      s.n++; if (ok) s.ok++; state.quiz[q.id] = s;
    });
    const score = pct(right, ex.set.length);
    ex.result = { score, right, byDomain };
    state.exams.push({ score, at: Date.now(), cert: ex.cert.id });
    bump("exams");
    save();
    if (location.hash.startsWith("#exam")) viewExam();
  }

  function viewExam(param) {
    if (C.practical && param !== "mcq" && !ex.running && !(ex.result && ex.cert === C)) return viewPractical();
    app.innerHTML = "";
    if (ex.result && ex.cert === C) {
      const r = ex.result;
      app.appendChild(h(`<h1>${esc(C.name)} mock exam results</h1>
        <div class="card" style="text-align:center">
          <div class="result-big ${r.score >= C.passMark ? "pass" : "fail"}">${r.score}%</div>
          <p>${r.right} of ${ex.set.length} correct. ${r.score >= C.passMark ? "You'd pass." : `The pass mark is ${C.passMark}%.`}</p>
        </div>
        <h2>By domain</h2><div class="grid" id="bd"></div>
        <h2>Review</h2><div id="review"></div>
        <div class="row" style="margin-top:16px"><button class="btn" id="retake">Take another exam</button></div>`));
      const bd = app.querySelector("#bd");
      C.domains.forEach((d) => {
        const s = r.byDomain[d.id];
        if (!s) return;
        const p = pct(s.ok, s.n);
        bd.appendChild(h(`<div class="card"><h3>${esc(d.name)}</h3><div class="muted small">${s.ok}/${s.n} correct</div>
          <div class="bar ${p >= C.passMark ? "good" : ""}"><span style="width:${p}%"></span></div>
          ${p < C.passMark ? `<a class="small" href="#learn-${d.id}">Review this domain's lessons →</a>` : ""}</div>`));
      });
      const rev = app.querySelector("#review");
      ex.set.forEach((q, i) => {
        const a = ex.answers[i];
        const ok = a === q.answer;
        rev.appendChild(h(`<details><summary><span>${i + 1}. ${esc(q.q)}</span><span class="tag ${ok ? "done" : ""}">${ok ? "Correct" : a === null ? "Skipped" : "Wrong"}</span></summary>
          <p>${a !== null && !ok ? `Your answer: <span style="color:var(--bad)">${esc(q.options[a])}</span><br>` : ""}
          Correct answer: <span style="color:var(--good)">${esc(q.options[q.answer])}</span></p>
          <div class="explain">${esc(q.explain)}</div><p>${reportLink("quiz question", q.id, q.q.slice(0, 80))}</p></details>`));
      });
      app.querySelector("#retake").onclick = () => { ex.result = null; viewExam(C.practical ? "mcq" : undefined); };
      return;
    }

    if (!ex.running) {
      const hist = examsFor(C).filter((e) => e.kind !== "practical").slice(-5).reverse();
      const mix = examMix(C);
      const n = Object.values(mix).reduce((a, b) => a + b, 0);
      app.appendChild(h(`<h1>${esc(C.name)} ${C.practical ? "theory check" : "mock exam"}</h1>
        <p class="sub">${n} questions in ${C.mock.minutes} minutes, weighted by domain${C.practical ? "" : " like the real exam"}. You see your answers only at the end. Pass mark: ${C.passMark}%.</p>
        <div class="card"><p class="muted small" style="margin-top:0">${C.practical ? `This is a multiple-choice knowledge check, <b>not</b> the exam format. The real ${esc(C.name)} is hands-on: take the <a href="#exam">practical mock exam</a> for that.` : `The real ${esc(C.name)} is ${esc(C.format.toLowerCase())}: ${esc(C.duration)}, ${esc(C.questions)}. This mock is a shorter version at the same pace.`}</p>
        <div class="small muted" style="margin-bottom:12px">${C.domains.map((d) => `${esc(d.short || d.name)}: ${mix[d.id]}`).join(" · ")}</div>
        <button class="btn" id="start">Start exam</button></div>
        ${hist.length ? `<h2>Recent attempts</h2><div class="card">${hist.map((e) => `<div class="row spread"><span class="muted">${new Date(e.at).toLocaleString()}</span><b class="${e.score >= C.passMark ? "pass" : "fail"}">${e.score}%</b></div>`).join("")}</div>` : ""}`));
      app.querySelector("#start").onclick = () => { startExam(); viewExam(); };
      return;
    }

    const q = ex.set[ex.i];
    const answeredCount = ex.answers.filter((a) => a !== null).length;
    app.appendChild(h(`<div class="row spread" style="margin-bottom:16px">
      <h1 style="margin:0">${esc(C.name)} mock exam</h1><span class="timer" id="timer">--:--</span></div>`));
    const box = document.createElement("div");
    box.className = "card";
    box.appendChild(h(`<div class="progress-label" style="margin-bottom:8px">Question ${ex.i + 1} of ${ex.set.length} · ${answeredCount} answered</div>`));
    app.appendChild(box);
    const opts = renderQuestion(box, q, (chosen, o) => {
      ex.answers[ex.i] = chosen;
      o.querySelectorAll(".option").forEach((b) => b.classList.toggle("correct", +b.dataset.i === chosen));
    });
    if (ex.answers[ex.i] !== null) opts.querySelector(`[data-i="${ex.answers[ex.i]}"]`).classList.add("correct");
    box.appendChild(h(`<div class="row spread">
      <button class="btn secondary" id="eprev" ${ex.i === 0 ? "disabled" : ""}>← Prev</button>
      <button class="btn bad" id="finish">Submit exam</button>
      <button class="btn secondary" id="enext" ${ex.i === ex.set.length - 1 ? "disabled" : ""}>Next →</button></div>`));
    box.querySelector("#eprev").onclick = () => { ex.i--; viewExam(); };
    box.querySelector("#enext").onclick = () => { ex.i++; viewExam(); };
    box.querySelector("#finish").onclick = () => {
      const left = ex.set.length - ex.answers.filter((a) => a !== null).length;
      if (!left) finishExam();
      else ask(`${left} question(s) unanswered. Submit anyway?`, finishExam);
    };
    tick();
  }

  /* ---------- practical (hands-on) mock exam: CKAD, CKA, CKS ---------- */
  const PX = window.PRACTICAL;
  let pxTimer = null;
  const pxOf = (cert) => (state.px || {})[cert.id];
  const pxTasks = (px, cert) => px.ids.map((id) => cert.tasks.find((t) => t.id === id)).filter(Boolean);
  const fmtClock = (ms) => {
    const m = Math.floor(ms / 60000), sec = Math.floor((ms % 60000) / 1000);
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  function pxSave(px) {
    state.px = state.px || {};
    if (px) state.px[C.id] = px; else delete state.px[C.id];
    save();
  }
  function scriptBlock(id, title, text, file) {
    return `<div class="script"><div class="row spread"><b>${esc(title)}</b>
      <a class="small" id="${id}-dl" download="${file}" href="#">Download ${file}</a></div>
      <pre id="${id}">${esc(text)}</pre></div>`;
  }
  function wireDownload(id, text) {
    const a = document.getElementById(id + "-dl");
    if (!a) return;
    try { a.href = URL.createObjectURL(new Blob([text], { type: "text/x-shellscript" })); } catch (e) { a.remove(); }
  }
  function pxTick() {
    const px = pxOf(C);
    if (!px || px.phase !== "running") { clearInterval(pxTimer); return; }
    const left = Math.max(0, px.ends - Date.now());
    const el = document.getElementById("ptimer");
    if (el) { el.textContent = fmtClock(left); el.classList.toggle("low", left < 15 * 60000); }
    if (left === 0) {
      clearInterval(pxTimer);
      px.phase = "grading"; px.timeUp = true; pxSave(px);
      if (location.hash.startsWith("#exam")) viewPractical();
    }
  }

  function viewPractical() {
    app.innerHTML = "";
    clearInterval(pxTimer);
    const px = pxOf(C);
    if (!px) return pxIntro();
    if (px.phase === "setup") return pxSetup(px);
    if (px.phase === "running") return pxRunning(px);
    if (px.phase === "grading") return pxGrading(px);
    return pxResult(px);
  }

  function pxIntro() {
    const P = C.practical;
    const nodeTasks = C.tasks.filter((t) => t.env === "node").length;
    const hist = examsFor(C).filter((e) => e.kind === "practical").slice(-5).reverse();
    app.appendChild(h(`<h1>${esc(C.name)} practical mock exam</h1>
      <p class="sub">Hands-on, like the real exam: ${P.tasks} tasks in ${P.minutes / 60} hours, solved on a live cluster from the command line. Pass mark: ${C.passMark}%.</p>
      ${versionLine()}
      <div class="grid two">
        <div class="card"><h3>How the real exam works</h3><ul class="tips">
          <li>You work in a remote desktop with a terminal and a browser. There are no multiple-choice questions: every task is a job to do on a cluster.</li>
          <li>Each task names the host to <code>ssh</code> into first and shows its weight. Partial credit is given for partly correct tasks.</li>
          <li>You may open the ${esc(P.docs)}. Nothing else.</li>
          <li>${esc(C.duration)} for ${esc(C.questions)}. Pass mark ${C.passMark}%. Your purchase includes two killer.sh simulator sessions.</li>
        </ul></div>
        <div class="card"><h3>How this mock works</h3><ol class="tips">
          <li>Open a practice cluster. A free option is a Kubernetes playground on <a href="https://killercoda.com/playgrounds" target="_blank" rel="noopener">killercoda.com</a> (kubeadm, root, <code>controlplane</code> + <code>node01</code>).</li>
          <li>Copy the setup script the app generates and run it on the control plane. It creates the namespaces, objects and broken things the tasks need.</li>
          <li>Start the clock and solve the tasks in the terminal. No solutions or hints until the end.</li>
          <li>Run the grading script and paste its output here. It checks your cluster and scores each task, like the real grader.</li>
        </ol></div>
      </div>
      <div class="card">
        <h3 style="margin-top:0">Exam options</h3>
        <label class="opt"><input type="radio" name="len" value="full" checked> Full exam: ${P.tasks} tasks, ${P.minutes} minutes</label>
        <label class="opt"><input type="radio" name="len" value="half"> Half exam: ${P.tasks / 2} tasks, ${P.minutes / 2} minutes</label>
        <label class="opt"><input type="checkbox" id="node" checked> Include ${nodeTasks} node-level tasks (they need root on the control plane and <code>ssh node01</code>, as on Killercoda or a kubeadm cluster; untick for kind or minikube)</label>
        <div class="row" style="margin-top:12px"><button class="btn" id="gen">Generate exam →</button>
        <a class="small" href="#exam-mcq">Or take a multiple-choice theory check</a></div>
        <p class="muted small" style="margin-bottom:0">${C.tasks.length} tasks in the bank, spread over the domains by weight, so each exam is different.</p>
      </div>
      ${hist.length ? `<h2>Recent attempts</h2><div class="card">${hist.map((e) => `<div class="row spread"><span class="muted">${new Date(e.at).toLocaleString()}</span><b class="${e.score >= C.passMark ? "pass" : "fail"}">${e.score}%</b></div>`).join("")}</div>` : ""}`));
    app.querySelector("#gen").onclick = () => {
      const half = app.querySelector('input[name="len"]:checked').value === "half";
      const includeNode = app.querySelector("#node").checked;
      const tasks = PX.pickTasks(C, C.tasks, half ? P.tasks / 2 : P.tasks, includeNode);
      pxSave({ ids: tasks.map((t) => t.id), w: PX.weights(tasks), hosts: PX.hosts(P.host, tasks.length),
        minutes: half ? P.minutes / 2 : P.minutes, phase: "setup", i: 0, flags: {}, ticks: {}, includeNode });
      viewPractical();
      window.scrollTo(0, 0);
    };
  }

  function pxSetup(px) {
    const tasks = pxTasks(px, C);
    const script = PX.setupScript(C.name, tasks);
    const nodeTasks = tasks.filter((t) => t.env === "node");
    app.appendChild(h(`<h1>Set up your practice cluster</h1>
      <p class="sub">${tasks.length} tasks, ${px.minutes} minutes. The clock starts only when you press Start.</p>
      <div class="card"><ol class="tips">
        <li>Open your practice cluster's terminal as root on the control plane node.</li>
        <li>Paste and run the setup script below. It takes a minute or two.${nodeTasks.length ? ` It breaks a few things on purpose for the troubleshooting tasks, so use a cluster you can throw away.` : ""}</li>
        <li>Press <b>Start exam</b>. Don't read the script in detail: it gives away parts of the tasks.</li>
      </ol>
      ${nodeTasks.length ? `<p class="muted small">This exam has ${nodeTasks.length} node-level task(s), which need root on the control plane and <code>ssh node01</code>.</p>` : ""}
      ${scriptBlock("setup", "Setup script", script, "setup.sh")}
      <div class="row" style="margin-top:12px"><button class="btn good" id="start">Start exam (${px.minutes}:00)</button><button class="btn secondary" id="cancel">Cancel</button></div></div>`));
    addCopyButtons(app);
    wireDownload("setup", script);
    app.querySelector("#start").onclick = () => {
      px.phase = "running"; px.ends = Date.now() + px.minutes * 60000; px.started = Date.now();
      pxSave(px); viewPractical(); window.scrollTo(0, 0);
    };
    app.querySelector("#cancel").onclick = () => ask("Discard this exam?", () => { pxSave(null); viewPractical(); });
  }

  function pxRunning(px) {
    const tasks = pxTasks(px, C);
    const i = Math.min(px.i || 0, tasks.length - 1);
    const t = tasks[i];
    app.appendChild(h(`<div class="row spread" style="margin-bottom:12px"><h1 style="margin:0">${esc(C.name)} exam</h1>
      <div class="row"><span class="timer" id="ptimer">--:--</span><button class="btn bad" id="end">End exam</button></div></div>
      <div class="px-layout">
        <nav class="task-nav" aria-label="Tasks">${tasks.map((x, k) => `<button class="tn ${k === i ? "active" : ""} ${px.flags[k] ? "flagged" : ""}" data-k="${k}" title="${esc(x.title)}">
          <span>${k + 1}</span><small>${px.w[k]}%</small></button>`).join("")}</nav>
        <div class="card task-card">
          <div class="row spread"><span class="progress-label">Task ${i + 1} of ${tasks.length} · Weight ${px.w[i]}% · ${esc(domainName(t.d))}</span>
            <button class="btn secondary small-btn" id="flag">${px.flags[i] ? "★ Flagged" : "☆ Flag for review"}</button></div>
          <div class="host">Solve this task on host <code>ssh ${esc(px.hosts[i])}</code>
            <span class="muted small">On your practice cluster, use the control plane node instead.</span></div>
          <h2 style="margin-top:8px">${esc(t.title)}</h2>
          <div class="task">${t.task}</div>
          <p class="small">${reportLink("exam task", t.id, t.title, "task wording is unclear or wrong")}</p>
          <div class="row spread" style="margin-top:16px">
            <button class="btn secondary" id="prev" ${i === 0 ? "disabled" : ""}>← Previous</button>
            <button class="btn secondary" id="next" ${i === tasks.length - 1 ? "disabled" : ""}>Next →</button></div>
        </div>
      </div>`));
    const go = (k) => { px.i = k; pxSave(px); viewPractical(); };
    app.querySelectorAll(".tn").forEach((b) => (b.onclick = () => go(+b.dataset.k)));
    app.querySelector("#prev").onclick = () => go(i - 1);
    app.querySelector("#next").onclick = () => go(i + 1);
    app.querySelector("#flag").onclick = () => { px.flags[i] = !px.flags[i]; pxSave(px); viewPractical(); };
    app.querySelector("#end").onclick = () => ask("End the exam and grade it? You can't go back to the tasks.", () => {
      px.phase = "grading"; px.used = Date.now() - px.started; pxSave(px); viewPractical(); window.scrollTo(0, 0);
    });
    pxTimer = setInterval(pxTick, 1000);
    pxTick();
  }

  function pxGrading(px) {
    const tasks = pxTasks(px, C);
    const script = PX.gradeScript(C.name, tasks);
    app.appendChild(h(`<h1>Grade your exam</h1>
      ${px.timeUp ? `<div class="card notice">Time's up. Stop working on the cluster and grade what you have.</div>` : ""}
      <div class="card"><ol class="tips">
        <li>Run this grading script on the control plane, where you ran the setup script.</li>
        <li>Paste all of its output below and press <b>Score it</b>. Each PASS or FAIL line ticks one check.</li>
      </ol>
      ${scriptBlock("grade", "Grading script", script, "grade.sh")}
      <textarea id="out" class="paste" placeholder="Paste the grading script's output here" rows="6"></textarea>
      <div class="row" style="margin-top:8px"><button class="btn" id="score">Score it</button><span class="muted small" id="parsed"></span></div></div>
      <h2>Checks <span class="muted small" id="live"></span></h2>
      <p class="muted small">You can also tick checks yourself, for example for a check the script can't run on your cluster.</p>
      <div id="tasks"></div>
      <div class="row" style="margin-top:16px"><button class="btn good" id="save">Save result</button></div>`));
    addCopyButtons(app);
    wireDownload("grade", script);
    const list = app.querySelector("#tasks");
    const draw = () => {
      list.innerHTML = "";
      tasks.forEach((t, k) => {
        list.appendChild(h(`<details class="grade-task"><summary><span>${k + 1}. ${esc(t.title)}</span><span class="tag">${px.w[k]}%</span></summary>
          ${t.checks.map(([d], j) => `<label class="opt"><input type="checkbox" data-c="${k + 1}.${j + 1}" ${px.ticks[`${k + 1}.${j + 1}`] ? "checked" : ""}> ${esc(d)}</label>`).join("")}
          <p class="small muted">A check failed although your answer is right? ${reportLink("exam task", t.id, t.title, "check marked a correct answer as FAIL: say which check, and paste what you ran")}</p>
          <details class="solution"><summary>Task and solution</summary><div class="task">${t.task}</div><pre>${esc(t.solution)}</pre></details></details>`));
      });
      list.querySelectorAll("input[data-c]").forEach((cb) => (cb.onchange = () => { px.ticks[cb.dataset.c] = cb.checked; pxSave(px); live(); }));
      addCopyButtons(list);
      live();
    };
    const live = () => {
      const r = PX.score(tasks, px.w, px.ticks);
      app.querySelector("#live").textContent = `· score so far ${r.total}% (pass mark ${C.passMark}%)`;
    };
    app.querySelector("#score").onclick = () => {
      const got = PX.parseGrade(app.querySelector("#out").value);
      const n = Object.keys(got).length;
      app.querySelector("#parsed").textContent = n ? `Read ${n} check results.` : "No PASS or FAIL lines found in what you pasted.";
      if (!n) return;
      Object.assign(px.ticks, got); pxSave(px); draw();
    };
    app.querySelector("#save").onclick = () => {
      const r = PX.score(tasks, px.w, px.ticks);
      px.phase = "done"; px.score = r.total; px.savedAt = Date.now(); pxSave(px);
      state.exams.push({ score: r.total, at: px.savedAt, cert: C.id, kind: "practical" });
      bump("exams");
      save(); viewPractical(); window.scrollTo(0, 0);
    };
    draw();
  }

  function pxResult(px) {
    const tasks = pxTasks(px, C);
    const r = PX.score(tasks, px.w, px.ticks);
    const cleanup = PX.cleanupScript(C.name, tasks);
    const byD = {};
    tasks.forEach((t, k) => { const b = (byD[t.d] = byD[t.d] || { got: 0, max: 0 }); b.got += r.perTask[k].got; b.max += px.w[k]; });
    app.appendChild(h(`<h1>${esc(C.name)} practical exam results</h1>
      <div class="card" style="text-align:center">
        <div class="result-big ${r.total >= C.passMark ? "pass" : "fail"}">${r.total}%</div>
        <p>${r.total >= C.passMark ? "You'd pass." : `The pass mark is ${C.passMark}%.`}${px.used ? ` Time used: ${fmtClock(px.used)}.` : ""}</p>
      </div>
      <h2>By domain</h2><div class="grid" id="bd"></div>
      <h2>Tasks</h2><div id="rev"></div>
      <details><summary>Clean-up script</summary><p class="muted small">Removes what the setup script and your answers created, so you can run another exam on the same cluster. Node-level changes (kubelet, API server and so on) aren't undone.</p>${scriptBlock("cleanup", "Clean-up script", cleanup, "cleanup.sh")}</details>
      <div class="row" style="margin-top:16px"><button class="btn" id="again">New exam</button><button class="btn secondary" id="regrade">Change grading</button></div>`));
    const bd = app.querySelector("#bd");
    C.domains.forEach((d) => {
      const b = byD[d.id];
      if (!b) return;
      const p = pct(b.got, b.max);
      bd.appendChild(h(`<div class="card"><h3>${esc(d.name)}</h3><div class="muted small">${Math.round(b.got)} of ${b.max} points</div>
        <div class="bar ${p >= C.passMark ? "good" : ""}"><span style="width:${p}%"></span></div>
        ${p < C.passMark ? `<a class="small" href="#labs-${d.id}">Practise this domain's labs →</a>` : ""}</div>`));
    });
    const rev = app.querySelector("#rev");
    tasks.forEach((t, k) => {
      const s = r.perTask[k];
      rev.appendChild(h(`<details><summary><span>${k + 1}. ${esc(t.title)}</span><span class="tag ${s.ok === s.n ? "done" : ""}">${Math.round(s.got * 10) / 10} / ${px.w[k]}%</span></summary>
        <ul class="checks">${t.checks.map(([d], j) => `<li class="${px.ticks[`${k + 1}.${j + 1}`] ? "ok" : "no"}">${esc(d)}</li>`).join("")}</ul>
        <div class="task">${t.task}</div>
        <details class="solution"><summary>Solution</summary><pre>${esc(t.solution)}</pre></details>
        <p>${reportLink("exam task", t.id, t.title)}</p></details>`));
    });
    addCopyButtons(app);
    wireDownload("cleanup", cleanup);
    app.querySelector("#again").onclick = () => { pxSave(null); viewPractical(); window.scrollTo(0, 0); };
    app.querySelector("#regrade").onclick = () => { px.phase = "grading"; state.exams = state.exams.filter((e) => e.at !== px.savedAt); pxSave(px); viewPractical(); };
  }

  /* Labs */
  function viewLabs(param) {
    const domain = param && domainOf(param) ? param : "all";
    app.innerHTML = "";
    if (!C.labs.length) {
      app.appendChild(h(`<h1>Labs</h1><div class="card">The ${esc(C.name)} exam is multiple choice, so it has no hands-on labs. Use the <a href="#learn">course</a>, <a href="#flashcards">flashcards</a> and <a href="#exam">mock exam</a>.</div>`));
      return;
    }
    app.appendChild(h(`<h1>${esc(C.name)} hands-on labs</h1><p class="sub">Exam-style tasks. Do them on a practice cluster (kind, minikube, kubeadm VMs or killercoda) before you open the solution.</p>`));
    app.appendChild(domainChips(domain, (id) => nav("#labs-" + id)));
    C.labs.filter((l) => domain === "all" || l.d === domain).forEach((l) => {
      const done = !!state.labs[l.id];
      app.appendChild(h(`<details>
        <summary><span>${esc(l.title)}</span><span class="row"><span class="tag">${l.difficulty}</span><span class="tag ${done ? "done" : ""}">${done ? "✓ Done" : "To do"}</span></span></summary>
        <p class="muted small">${esc(domainName(l.d))}</p>
        <div class="task">${l.task}</div>
        <details class="solution"><summary>Show solution</summary><pre>${esc(l.solution)}</pre></details>
        <div class="row spread"><button class="btn ${done ? "secondary" : "good"}" data-lab="${l.id}">${done ? "Mark as not done" : "Mark as done"}</button>${reportLink("lab", l.id, l.title)}</div>
      </details>`));
    });
    addCopyButtons(app);
    app.querySelectorAll("[data-lab]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.lab;
        if (state.labs[id]) delete state.labs[id]; else { state.labs[id] = true; bump("labs"); }
        save();
        viewLabs(param);
        const btn = app.querySelector(`[data-lab="${id}"]`);
        if (btn) btn.closest("details:not(.solution)").open = true;
      };
    });
  }

  /* Cheat sheet / glossary */
  function viewCheatsheet() {
    app.innerHTML = "";
    app.appendChild(h(`<h1>${esc(C.name)} ${C.glossary ? "glossary" : "cheat sheet"}</h1><p class="sub">${C.glossary ? "Key terms for the exam." : "The commands you'll use most in the exam."} Type to filter.</p>
      <input class="search" id="q" placeholder="Search…" autocomplete="off" /><div id="sheets"></div>`));
    const out = app.querySelector("#sheets");
    const draw = (term) => {
      term = term.toLowerCase();
      out.innerHTML = "";
      let any = false;
      C.cheatsheet.forEach((g) => {
        const items = g.items.filter((it) => !term || (it.t + " " + (it.c || it.d) + " " + g.group).toLowerCase().includes(term));
        if (!items.length) return;
        any = true;
        out.appendChild(h(`<h2>${esc(g.group)}</h2><div class="card">${items.map((it) => it.c
          ? `<div class="cmd-row"><span class="small">${esc(it.t)}</span><pre>${esc(it.c)}</pre></div>`
          : `<div class="cmd-row"><b>${esc(it.t)}</b><span class="muted">${esc(it.d)}</span></div>`).join("")}</div>`));
      });
      if (!any) out.appendChild(h(`<p class="muted">Nothing matches "${esc(term)}".</p>`));
      addCopyButtons(out);
    };
    const input = app.querySelector("#q");
    input.oninput = () => draw(input.value);
    draw("");
  }

  /* ---------- router ---------- */
  let keyHandler = null;
  document.addEventListener("keydown", (e) => keyHandler && keyHandler(e));

  const routes = {
    "": viewDashboard,
    certs: viewCerts,
    syllabus: viewSyllabus,
    learn: viewLearn,
    flashcards: viewFlashcards,
    quiz: viewQuiz,
    labs: viewLabs,
    exam: viewExam,
    cheatsheet: viewCheatsheet
  };

  function render() {
    let [route = "", param] = location.hash.replace(/^#/, "").split("-");
    if (route === "home") route = "";
    if (route === "cert" && certById(param)) { setCert(param); route = ""; }
    else if (certById(route)) { setCert(route); route = ""; }     // #ckad, #cks ...
    keyHandler = null;
    (routes[route] || viewDashboard)(param);
    updateHeader();
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === route));
  }

  buildHeader();
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  render();
})();
