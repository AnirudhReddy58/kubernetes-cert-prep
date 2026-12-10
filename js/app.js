(function () {
  "use strict";

  const DATA = window.CKA;
  const app = document.getElementById("app");
  const STORE_KEY = "cka-prep-v1";
  const PASS_MARK = 66;
  const EXAM_MINUTES = 30;
  // Questions per domain in the mock exam: about 20 total, in proportion to exam weights.
  const EXAM_MIX = { arch: 5, workloads: 3, network: 4, storage: 2, trouble: 6 };

  // Stable ids, so saved progress survives content reordering.
  const idOf = (prefix, text) => {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    return prefix + (h >>> 0).toString(36);
  };
  DATA.flashcards.forEach((c) => (c.id = idOf("f", c.q)));
  DATA.quiz.forEach((q) => (q.id = idOf("q", q.q)));

  /* ---------- persistence ---------- */
  const COURSE = window.CKA_COURSE;
  const LESSONS = COURSE.lessons;

  const defaultState = () => ({ known: {}, quiz: {}, labs: {}, exams: [], lessons: {} });
  let state;
  try {
    state = Object.assign(defaultState(), JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
  } catch (e) {
    state = defaultState();
  }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ } };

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
  const domainName = (id) => (DATA.domains.find((d) => d.id === id) || {}).name || "All domains";
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  // Navigate, re-rendering even when the hash is unchanged.
  const nav = (hash) => (location.hash === hash ? render() : (location.hash = hash));

  function domainChips(active, onPick) {
    const wrap = document.createElement("div");
    wrap.className = "chips";
    [{ id: "all", name: "All domains" }].concat(DATA.domains).forEach((d) => {
      const b = document.createElement("button");
      b.className = "chip" + (d.id === active ? " active" : "");
      b.textContent = d.id === "all" ? "All" : d.name.split(",")[0].split(" &")[0];
      b.title = d.name;
      b.onclick = () => onPick(d.id);
      wrap.appendChild(b);
    });
    return wrap;
  }

  function addCopyButtons(root) {
    root.querySelectorAll("pre").forEach((pre) => {
      if (pre.querySelector(".copy")) return;
      const btn = document.createElement("button");
      btn.className = "copy";
      btn.textContent = "Copy";
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const text = pre.innerText.replace(/Copy$|Copied$/, "").trim();
        navigator.clipboard && navigator.clipboard.writeText(text);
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

  /* ---------- progress maths ---------- */
  function domainStats(id) {
    const cards = DATA.flashcards.filter((c) => c.d === id);
    const known = cards.filter((c) => state.known[c.id]).length;
    const qs = DATA.quiz.filter((q) => q.d === id);
    let right = 0, seen = 0;
    qs.forEach((q) => {
      const s = state.quiz[q.id];
      if (s) { seen += s.n; right += s.ok; }
    });
    const labs = DATA.labs.filter((l) => l.d === id);
    const labsDone = labs.filter((l) => state.labs[l.id]).length;
    const cardPct = pct(known, cards.length);
    const quizPct = pct(right, seen);
    const labPct = pct(labsDone, labs.length);
    const lessons = LESSONS.filter((l) => l.m === id);
    const lessonsDone = lessons.filter((l) => state.lessons[l.id]).length;
    const lessonPct = pct(lessonsDone, lessons.length);
    // Readiness: equal blend of lessons read, cards mastered, quiz accuracy and labs completed.
    const readiness = Math.round((lessonPct + cardPct + quizPct + labPct) / 4);
    return { known, cards: cards.length, right, seen, quizPct, labsDone, labs: labs.length,
      lessonsDone, lessons: lessons.length, readiness };
  }

  function overall() {
    let weighted = 0;
    DATA.domains.forEach((d) => (weighted += domainStats(d.id).readiness * d.weight));
    return Math.round(weighted / 100);
  }

  /* ---------- views ---------- */
  function viewDashboard() {
    const known = Object.keys(state.known).filter((k) => state.known[k]).length;
    let right = 0, seen = 0;
    Object.values(state.quiz).forEach((s) => { right += s.ok; seen += s.n; });
    const labsDone = DATA.labs.filter((l) => state.labs[l.id]).length;
    const best = state.exams.reduce((m, e) => Math.max(m, e.score), 0);
    const ready = overall();
    const lessonsDone = LESSONS.filter((l) => state.lessons[l.id]).length;
    const nextLesson = LESSONS.find((l) => !state.lessons[l.id]);

    app.innerHTML = "";
    app.appendChild(h(`
      <h1>Certified Kubernetes Administrator prep</h1>
      <p class="sub">A complete course for the CKA: lessons that teach each topic, then flashcards, practice questions, hands-on labs and a timed mock exam to lock it in. Your progress is saved in this browser.</p>
      <div class="card continue">
        <div>
          <div class="stat-label">${nextLesson ? (lessonsDone ? "Continue learning" : "Start the course") : "Course complete"}</div>
          <h3 style="margin:4px 0">${nextLesson ? esc(nextLesson.title) : "You've finished every lesson. Take the mock exam!"}</h3>
          <div class="small muted">${lessonsDone}/${LESSONS.length} lessons done${nextLesson ? " · " + esc(moduleOf(nextLesson).name) + " · " + nextLesson.mins + " min" : ""}</div>
          <div class="bar"><span style="width:${pct(lessonsDone, LESSONS.length)}%"></span></div>
        </div>
        <a class="btn" href="${nextLesson ? "#learn-" + nextLesson.id : "#exam"}">${nextLesson ? (lessonsDone ? "Continue →" : "Start lesson 1 →") : "Mock exam →"}</a>
      </div>
      <div class="grid">
        <div class="card"><div class="stat">${ready}%</div><div class="stat-label">Weighted readiness</div><div class="bar ${ready >= PASS_MARK ? "good" : ""}"><span style="width:${ready}%"></span></div></div>
        <div class="card"><div class="stat">${known}/${DATA.flashcards.length}</div><div class="stat-label">Flashcards mastered</div></div>
        <div class="card"><div class="stat">${seen ? pct(right, seen) + "%" : "–"}</div><div class="stat-label">Quiz accuracy (${seen} answered)</div></div>
        <div class="card"><div class="stat">${labsDone}/${DATA.labs.length}</div><div class="stat-label">Labs completed</div></div>
        <div class="card"><div class="stat">${state.exams.length ? best + "%" : "–"}</div><div class="stat-label">Best mock exam (pass mark ${PASS_MARK}%)</div></div>
      </div>
      <h2>Exam domains</h2>
      <div class="grid" id="domains"></div>
      <h2>Exam tips</h2>
      <div class="card"><ul class="tips">${DATA.tips.map((t) => `<li>${t}</li>`).join("")}</ul></div>
      <div class="row" style="margin-top:24px"><button class="btn secondary" id="reset">Reset progress</button></div>
    `));

    const grid = app.querySelector("#domains");
    DATA.domains.forEach((d) => {
      const s = domainStats(d.id);
      const el = h(`
        <div class="card clickable" title="Open this module's lessons">
          <span class="weight">${d.weight}%</span>
          <h3>${esc(d.name)}</h3>
          <p class="muted small">${esc(d.summary)}</p>
          <div class="small muted">Lessons ${s.lessonsDone}/${s.lessons} · Cards ${s.known}/${s.cards} · Quiz ${s.seen ? s.quizPct + "%" : "–"} · Labs ${s.labsDone}/${s.labs}</div>
          <div class="bar ${s.readiness >= PASS_MARK ? "good" : ""}"><span style="width:${s.readiness}%"></span></div>
        </div>`);
      el.firstElementChild.onclick = () => (location.hash = "#learn-" + d.id);
      grid.appendChild(el);
    });

    app.querySelector("#reset").onclick = () => {
      ask("Clear all saved progress?", () => {
        state = defaultState();
        save();
        render();
      });
    };
  }

  /* Learn: course overview and lessons */
  function moduleOf(lesson) { return COURSE.modules.find((m) => m.id === lesson.m); }
  function lessonBody(lesson) {
    return lesson.body.replace(/\{\{(\w+)\}\}/g, (_, k) => (COURSE.diagrams && COURSE.diagrams[k]) || "");
  }

  function viewLearn(param) {
    const lesson = LESSONS.find((l) => l.id === param);
    if (lesson) return viewLesson(lesson);
    const focus = COURSE.modules.find((m) => m.id === param);

    const done = LESSONS.filter((l) => state.lessons[l.id]).length;
    const mins = LESSONS.reduce((a, l) => a + l.mins, 0);
    const next = LESSONS.find((l) => !state.lessons[l.id]);
    app.innerHTML = "";
    app.appendChild(h(`<h1>Learn</h1>
      <p class="sub">${LESSONS.length} lessons in ${COURSE.modules.length} modules, about ${Math.round(mins / 60)} hours of reading. Work through them in order. After each module, practise with its flashcards, quiz and labs.</p>
      <div class="card continue">
        <div><div class="stat-label">Course progress</div><div class="stat">${done}/${LESSONS.length}</div>
        <div class="bar ${done === LESSONS.length ? "good" : ""}"><span style="width:${pct(done, LESSONS.length)}%"></span></div></div>
        ${next ? `<a class="btn" href="#learn-${next.id}">${done ? "Continue" : "Start"}: ${esc(next.title)} →</a>` : `<a class="btn good" href="#exam">Take the mock exam →</a>`}
      </div>
      <div id="modules"></div>`));

    const wrap = app.querySelector("#modules");
    COURSE.modules.forEach((m, mi) => {
      const ls = LESSONS.filter((l) => l.m === m.id);
      const md = ls.filter((l) => state.lessons[l.id]).length;
      const dom = m.domain && DATA.domains.find((d) => d.id === m.domain);
      const el = h(`<section class="card module" id="mod-${m.id}">
        <div class="row spread"><h2 style="margin:0">${mi}. ${esc(m.name)}</h2>
          <span class="row">${dom ? `<span class="weight" style="float:none">${dom.weight}% of exam</span>` : `<span class="tag">Start here</span>`}<span class="tag ${md === ls.length ? "done" : ""}">${md}/${ls.length}</span></span></div>
        <p class="muted">${esc(m.intro)}</p>
        <ol class="lesson-list">${ls.map((l) => `<li><a href="#learn-${l.id}" class="${state.lessons[l.id] ? "is-done" : ""}">
          <span class="tick" aria-hidden="true">${state.lessons[l.id] ? "✓" : ""}</span><span>${esc(l.title)}</span><span class="muted small">${l.mins} min</span></a></li>`).join("")}</ol>
        ${dom ? `<div class="row small practise"><span class="muted">Practise:</span>
          <a href="#flashcards-${dom.id}">Flashcards</a><a href="#quiz-${dom.id}">Quiz</a><a href="#labs-${dom.id}">Labs</a></div>` : ""}
      </section>`);
      wrap.appendChild(el);
    });
    if (focus) {
      const el = document.getElementById("mod-" + focus.id);
      if (el) setTimeout(() => el.scrollIntoView({ block: "start" }), 0);
    }
  }

  function viewLesson(lesson) {
    const mod = moduleOf(lesson);
    const idx = LESSONS.indexOf(lesson);
    const prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
    const modLessons = LESSONS.filter((l) => l.m === lesson.m);
    const pos = modLessons.indexOf(lesson) + 1;
    const isDone = !!state.lessons[lesson.id];
    const dom = mod.domain && DATA.domains.find((d) => d.id === mod.domain);
    const labs = (lesson.labs || []).map((id) => DATA.labs.find((l) => l.id === id)).filter(Boolean);

    app.innerHTML = "";
    app.appendChild(h(`<div class="lesson-layout">
      <aside class="lesson-nav">
        <a href="#learn-${mod.id}" class="small">← ${esc(mod.name)}</a>
        <ol>${modLessons.map((l) => `<li><a href="#learn-${l.id}" class="${l === lesson ? "current" : ""} ${state.lessons[l.id] ? "is-done" : ""}">
          <span class="tick" aria-hidden="true">${state.lessons[l.id] ? "✓" : ""}</span>${esc(l.title)}</a></li>`).join("")}</ol>
      </aside>
      <article class="lesson">
        <div class="progress-label"><a href="#learn">Learn</a> / ${esc(mod.name)} · Lesson ${pos} of ${modLessons.length} · ${lesson.mins} min read</div>
        <h1>${esc(lesson.title)}</h1>
        <div class="lesson-body">${lessonBody(lesson)}</div>
        <div class="keys"><h3>Key takeaways</h3><ul>${lesson.keys.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></div>
        ${lesson.check && lesson.check.length ? `<h2>Check yourself</h2><div id="checks"></div>` : ""}
        ${dom || labs.length ? `<div class="card practise-box"><h3>Practise this</h3><div class="row">
          ${labs.map((l) => `<a class="btn secondary" href="#labs-${l.d}">Lab: ${esc(l.title)}</a>`).join("")}
          ${dom ? `<a class="btn secondary" href="#flashcards-${dom.id}">Flashcards</a><a class="btn secondary" href="#quiz-${dom.id}">Quiz</a>` : ""}
        </div></div>` : ""}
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
        const ok = chosen === q.answer;
        opts.querySelectorAll(".option").forEach((b) => {
          b.disabled = true;
          const i = +b.dataset.i;
          if (i === q.answer) b.classList.add("correct");
          else if (i === chosen) b.classList.add("wrong");
        });
        box.appendChild(h(`<div class="explain"><b>${ok ? "Correct." : "Not quite."}</b> ${esc(q.explain)}</div>`));
      });
    });

    app.querySelector("#done").onclick = () => {
      if (isDone) { delete state.lessons[lesson.id]; save(); viewLesson(lesson); return; }
      state.lessons[lesson.id] = true;
      save();
      if (next) nav("#learn-" + next.id); else nav("#learn");
      window.scrollTo(0, 0);
    };
    keyHandler = (e) => {
      if (e.target.tagName === "INPUT") return;
      if (e.key === "ArrowRight" && next) nav("#learn-" + next.id);
      else if (e.key === "ArrowLeft" && prev) nav("#learn-" + prev.id);
    };
  }

  /* Flashcards */
  const fc = { domain: "all", unknownOnly: false, deck: [], i: 0 };
  function buildDeck() {
    fc.deck = shuffle(DATA.flashcards.filter((c) =>
      (fc.domain === "all" || c.d === fc.domain) && (!fc.unknownOnly || !state.known[c.id])));
    fc.i = 0;
  }

  function viewFlashcards(param) {
    if (param && param !== fc.domain) { fc.domain = param; buildDeck(); }
    if (!fc.deck.length && !fc.unknownOnly) buildDeck();

    app.innerHTML = "";
    app.appendChild(h(`<h1>Flashcards</h1><p class="sub">Click the card or press Space to flip it. Use ← and → to move between cards.</p>`));
    app.appendChild(domainChips(fc.domain, (id) => { fc.domain = id; buildDeck(); nav("#flashcards-" + id); }));

    const toggles = h(`<div class="row" style="margin-bottom:8px">
      <label class="small muted"><input type="checkbox" id="unknown" ${fc.unknownOnly ? "checked" : ""}> Show only cards I'm still learning</label>
      <button class="btn secondary" id="shuffle">Shuffle</button></div>`);
    app.appendChild(toggles);
    app.querySelector("#unknown").onchange = (e) => { fc.unknownOnly = e.target.checked; buildDeck(); viewFlashcards(); };
    app.querySelector("#shuffle").onclick = () => { buildDeck(); viewFlashcards(); };

    if (!fc.deck.length) {
      app.appendChild(h(`<div class="card">You've mastered every card in this set. Clear the filter above to review them all.</div>`));
      return;
    }
    const card = fc.deck[fc.i];
    const isKnown = !!state.known[card.id];
    app.appendChild(h(`
      <div class="row spread progress-label"><span>Card ${fc.i + 1} of ${fc.deck.length} · ${esc(domainName(card.d))}</span>
        <span class="tag ${isKnown ? "done" : ""}">${isKnown ? "Mastered" : "Learning"}</span></div>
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
      </div>`));

    const cardEl = app.querySelector("#card");
    addCopyButtons(cardEl);
    const flip = () => cardEl.classList.toggle("flipped");
    cardEl.onclick = flip;
    const go = (delta) => { fc.i = (fc.i + delta + fc.deck.length) % fc.deck.length; viewFlashcards(); };
    const mark = (val) => {
      if (val) state.known[card.id] = true; else delete state.known[card.id];
      save();
      if (fc.unknownOnly && val) {
        fc.deck.splice(fc.i, 1);
        if (fc.i >= fc.deck.length) fc.i = 0;
        viewFlashcards();
      } else go(1);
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
    const pool = DATA.quiz.filter((q) => qz.domain === "all" || q.d === qz.domain);
    qz.set = shuffle(pool).slice(0, 10);
    qz.i = 0; qz.score = 0; qz.answered = false;
  }

  function renderQuestion(container, q, onAnswer) {
    const order = shuffle(q.options.map((_, i) => i));
    container.appendChild(h(`<h3 style="font-size:1.15rem">${esc(q.q)}</h3><div class="options"></div>`));
    const opts = container.querySelector(".options");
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

  function viewQuiz(param) {
    if (param && param !== qz.domain) { qz.domain = param; startQuiz(); }
    if (!qz.set.length) startQuiz();
    app.innerHTML = "";
    app.appendChild(h(`<h1>Practice quiz</h1><p class="sub">Ten random questions, each with an explanation after you answer.</p>`));
    app.appendChild(domainChips(qz.domain, (id) => { qz.domain = id; startQuiz(); nav("#quiz-" + id); }));

    if (qz.i >= qz.set.length) {
      const p = pct(qz.score, qz.set.length);
      app.appendChild(h(`<div class="card" style="text-align:center">
        <div class="result-big ${p >= PASS_MARK ? "pass" : "fail"}">${qz.score}/${qz.set.length}</div>
        <p class="muted">${p >= PASS_MARK ? "Nice work. Try the timed mock exam next." : "Review the flashcards for the topics you missed, then try again."}</p>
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
      state.quiz[q.id] = s; save();
      opts.querySelectorAll(".option").forEach((b) => {
        b.disabled = true;
        const i = +b.dataset.i;
        if (i === q.answer) b.classList.add("correct");
        else if (i === chosen) b.classList.add("wrong");
      });
      box.appendChild(h(`<div class="explain"><b>${ok ? "Correct." : "Not quite."}</b> ${esc(q.explain)}</div>
        <button class="btn" id="nextq">${qz.i + 1 < qz.set.length ? "Next question →" : "See results"}</button>`));
      box.querySelector("#nextq").onclick = () => { qz.i++; qz.answered = false; viewQuiz(); };
      box.querySelector("#nextq").focus();
    });
  }

  /* Mock exam */
  const ex = { running: false, set: [], answers: [], i: 0, ends: 0, timer: null, result: null };
  function startExam() {
    ex.set = [];
    Object.entries(EXAM_MIX).forEach(([d, n]) => {
      ex.set.push(...shuffle(DATA.quiz.filter((q) => q.d === d)).slice(0, n));
    });
    ex.set = shuffle(ex.set);
    ex.answers = new Array(ex.set.length).fill(null);
    ex.i = 0; ex.result = null; ex.running = true;
    ex.ends = Date.now() + EXAM_MINUTES * 60 * 1000;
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
    state.exams.push({ score, at: Date.now() });
    save();
    if (location.hash.startsWith("#exam")) viewExam();
  }

  function viewExam() {
    app.innerHTML = "";
    if (ex.result) {
      const r = ex.result;
      app.appendChild(h(`<h1>Mock exam results</h1>
        <div class="card" style="text-align:center">
          <div class="result-big ${r.score >= PASS_MARK ? "pass" : "fail"}">${r.score}%</div>
          <p>${r.right} of ${ex.set.length} correct. ${r.score >= PASS_MARK ? "You'd pass." : `The pass mark is ${PASS_MARK}%.`}</p>
        </div>
        <h2>By domain</h2><div class="grid" id="bd"></div>
        <h2>Review</h2><div id="review"></div>
        <div class="row" style="margin-top:16px"><button class="btn" id="retake">Take another exam</button></div>`));
      const bd = app.querySelector("#bd");
      DATA.domains.forEach((d) => {
        const s = r.byDomain[d.id];
        if (!s) return;
        const p = pct(s.ok, s.n);
        bd.appendChild(h(`<div class="card"><h3>${esc(d.name)}</h3><div class="muted small">${s.ok}/${s.n} correct</div>
          <div class="bar ${p >= PASS_MARK ? "good" : ""}"><span style="width:${p}%"></span></div></div>`));
      });
      const rev = app.querySelector("#review");
      ex.set.forEach((q, i) => {
        const a = ex.answers[i];
        const ok = a === q.answer;
        rev.appendChild(h(`<details><summary><span>${i + 1}. ${esc(q.q)}</span><span class="tag ${ok ? "done" : ""}">${ok ? "Correct" : a === null ? "Skipped" : "Wrong"}</span></summary>
          <p>${a !== null && !ok ? `Your answer: <span style="color:var(--bad)">${esc(q.options[a])}</span><br>` : ""}
          Correct answer: <span style="color:var(--good)">${esc(q.options[q.answer])}</span></p>
          <div class="explain">${esc(q.explain)}</div></details>`));
      });
      app.querySelector("#retake").onclick = () => { ex.result = null; viewExam(); };
      return;
    }

    if (!ex.running) {
      const hist = state.exams.slice(-5).reverse();
      app.appendChild(h(`<h1>Mock exam</h1>
        <p class="sub">${Object.values(EXAM_MIX).reduce((a, b) => a + b, 0)} questions in ${EXAM_MINUTES} minutes, weighted by domain the way the real exam is. You see your answers only at the end. Pass mark: ${PASS_MARK}%.</p>
        <div class="card"><p class="muted small" style="margin-top:0">The real CKA is a hands-on exam in live clusters. Use this mock to check your knowledge, and use the Labs for hands-on practice.</p>
        <button class="btn" id="start">Start exam</button></div>
        ${hist.length ? `<h2>Recent attempts</h2><div class="card">${hist.map((e) => `<div class="row spread"><span class="muted">${new Date(e.at).toLocaleString()}</span><b class="${e.score >= PASS_MARK ? "pass" : "fail"}">${e.score}%</b></div>`).join("")}</div>` : ""}`));
      app.querySelector("#start").onclick = () => { startExam(); viewExam(); };
      return;
    }

    const q = ex.set[ex.i];
    const answeredCount = ex.answers.filter((a) => a !== null).length;
    app.appendChild(h(`<div class="row spread" style="margin-bottom:16px">
      <h1 style="margin:0">Mock exam</h1><span class="timer" id="timer">--:--</span></div>`));
    const box = document.createElement("div");
    box.className = "card";
    box.appendChild(h(`<div class="progress-label" style="margin-bottom:8px">Question ${ex.i + 1} of ${ex.set.length} · ${answeredCount} answered</div>`));
    app.appendChild(box);
    const opts = renderQuestion(box, q, (chosen, o) => {
      ex.answers[ex.i] = chosen;
      o.querySelectorAll(".option").forEach((b) => b.classList.toggle("correct", +b.dataset.i === chosen));
    });
    if (ex.answers[ex.i] !== null) {
      opts.querySelector(`[data-i="${ex.answers[ex.i]}"]`).classList.add("correct");
    }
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

  /* Labs */
  function viewLabs(param) {
    const domain = param || "all";
    app.innerHTML = "";
    app.appendChild(h(`<h1>Hands-on labs</h1><p class="sub">Exam-style tasks. Do them on a practice cluster (kind, minikube, kubeadm VMs or killercoda) before you open the solution.</p>`));
    app.appendChild(domainChips(domain, (id) => nav("#labs-" + id)));
    DATA.labs.filter((l) => domain === "all" || l.d === domain).forEach((l) => {
      const done = !!state.labs[l.id];
      const el = h(`<details>
        <summary><span>${esc(l.title)}</span><span class="row"><span class="tag">${l.difficulty}</span><span class="tag ${done ? "done" : ""}">${done ? "✓ Done" : "To do"}</span></span></summary>
        <p class="muted small">${esc(domainName(l.d))}</p>
        <div class="task">${l.task}</div>
        <details class="solution"><summary>Show solution</summary><pre>${esc(l.solution)}</pre></details>
        <button class="btn ${done ? "secondary" : "good"}" data-lab="${l.id}">${done ? "Mark as not done" : "Mark as done"}</button>
      </details>`);
      app.appendChild(el);
    });
    addCopyButtons(app);
    app.querySelectorAll("[data-lab]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.lab;
        if (state.labs[id]) delete state.labs[id]; else state.labs[id] = true;
        save();
        const openTitle = b.closest("details").querySelector("summary span").textContent;
        viewLabs(param);
        app.querySelectorAll(":scope > details").forEach((d) => {
          if (d.querySelector("summary span").textContent === openTitle) d.open = true;
        });
      };
    });
  }

  /* Cheat sheet */
  function viewCheatsheet() {
    app.innerHTML = "";
    app.appendChild(h(`<h1>kubectl cheat sheet</h1><p class="sub">The commands you'll use most in the exam. Type to filter.</p>
      <input class="search" id="q" placeholder="Search, e.g. drain, etcd, rollout…" autocomplete="off" /><div id="sheets"></div>`));
    const out = app.querySelector("#sheets");
    const draw = (term) => {
      term = term.toLowerCase();
      out.innerHTML = "";
      let any = false;
      DATA.cheatsheet.forEach((g) => {
        const items = g.items.filter((it) => !term || (it.t + " " + it.c + " " + g.group).toLowerCase().includes(term));
        if (!items.length) return;
        any = true;
        out.appendChild(h(`<h2>${esc(g.group)}</h2><div class="card">${items.map((it) =>
          `<div class="cmd-row"><span class="small">${esc(it.t)}</span><pre>${esc(it.c)}</pre></div>`).join("")}</div>`));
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
    keyHandler = null;
    (routes[route] || viewDashboard)(param);
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === route));
  }

  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  render();
})();
