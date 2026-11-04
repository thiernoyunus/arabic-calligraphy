(() => {
  const paperCanvas = document.getElementById("paper");
  const ghostCanvas = document.getElementById("ghost");
  const inkCanvas = document.getElementById("ink");
  const canvasWrap = document.getElementById("canvasWrap");
  const qalamCursor = document.getElementById("qalamCursor");
  const charBadge = document.getElementById("charBadge");
  const strokeCountEl = document.getElementById("strokeCount");
  const typeInput = document.getElementById("typeInput");
  const presetsEl = document.getElementById("presets");
  const styleSeg = document.getElementById("styleSeg");
  const kbHost = document.getElementById("arabicKeyboard");
  const kbToggle = document.getElementById("kbToggle");
  const kbDock = document.getElementById("kbDock");

  const paper = new PaperSurface(paperCanvas);
  const brush = new BrushEngine(inkCanvas);

  const state = {
    /** writing = alphabet & forms; calligraphy = styles & pen feel */
    practice: "writing",
    surface: "plain",
    mode: "write",
    style: "naskh",
    /** Faint model on paper for tracing (UI label: guide) */
    ghost: true,
    arrows: true,
    playSpeed: 1,
    teaching: false,
    showMeasures: true,
    /** base letter for writing mode (e.g. ب) */
    alphabetChar: "ب",
    /** isolated | initial | medial | final | chain */
    formId: "isolated",
    /** form | chain | word */
    drillKind: "form",
    /** practice word string when drillKind === 'word' */
    wordPractice: null,
    /** Model text size on paper (1 = default; long phrases still auto-fit) */
    textSize: 1,
    current: findLetter("ب"),
    kbOpen: false,
    uiLanguage: (() => {
      try {
        return localStorage.getItem("ink-ui-language") === "ar" ? "ar" : "en";
      } catch (_) {
        return "en";
      }
    })(),
  };

  const UI = {
    en: {
      letter: "Letter",
      position: "Position in a word",
      words: "Practice words",
      style: "Style",
      word: "Word",
      yourWord: "Your word",
      surprise: "Surprise me",
      hideKeyboard: "Hide Arabic keyboard",
      showKeyboard: "Show Arabic keyboard",
      typeArabic: "Type Arabic",
      pen: "Pen",
      eraser: "Eraser",
      undo: "Undo",
      clear: "Clear",
      size: "Size",
      outline: "Outline",
      arrows: "Arrows",
      watch: "How to write it",
      watching: "Writing…",
      penSize: "Pen size",
      textSize: "Text size",
      writingHelp: "Press How to write it to watch, then trace the outline.",
      paper: "Paper",
      plain: "Plain",
      lines: "Lines",
      aboutLetter: "About this letter",
      aboutStyle: "About {style}",
      cta: "Click here to learn how to build apps like this using AI",
      source: "Source code",
      alone: "alone",
    },
    ar: {
      letter: "الحرف",
      position: "موضعه في الكلمة",
      words: "كلمات للتدريب",
      style: "نوع الخط",
      word: "الكلمة",
      yourWord: "كلمتك",
      surprise: "كلمة مفاجئة",
      hideKeyboard: "إخفاء لوحة المفاتيح العربية",
      showKeyboard: "إظهار لوحة المفاتيح العربية",
      typeArabic: "اكتب بالعربية",
      pen: "قلم",
      eraser: "ممحاة",
      undo: "تراجع",
      clear: "مسح",
      size: "الحجم",
      outline: "النموذج",
      arrows: "الأسهم",
      watch: "كيف تُكتب",
      watching: "جارٍ الكتابة…",
      penSize: "حجم القلم",
      textSize: "حجم النص",
      writingHelp: "اضغط «كيف تُكتب» لتشاهد، ثم تتبّع النموذج.",
      paper: "الورق",
      plain: "سادة",
      lines: "سطور",
      aboutLetter: "عن هذا الحرف",
      aboutStyle: "عن {style}",
      styleHelp: "اختر نوع الخط الذي تريد التدريب عليه، ثم اضغط «كيف تُكتب».",
      cta: "اضغط هنا لتتعلّم كيف تبني تطبيقات كهذه بالذكاء الاصطناعي",
      source: "الشيفرة المصدرية",
      alone: "منفصل",
    },
  };

  let keyboardController = null;

  function t(key, values = {}) {
    let text = UI[state.uiLanguage][key] || UI.en[key] || key;
    for (const [name, value] of Object.entries(values)) {
      text = text.replace(`{${name}}`, value);
    }
    return text;
  }

  function showMeLabel() {
    if (state.teaching) return t("watching");
    return t("watch");
  }

  function syncActionLabels() {
    const label = showMeLabel();
    if (!dockShowMeBtn) return;
    dockShowMeBtn.querySelector(".primary-label").textContent = label;
    dockShowMeBtn.setAttribute("aria-label", label);
  }

  function setUiLanguage(language) {
    state.uiLanguage = language === "ar" ? "ar" : "en";
    const appEl = document.querySelector(".app");
    if (appEl) appEl.dataset.uiLanguage = state.uiLanguage;
    document.documentElement.lang = state.uiLanguage;
    document.documentElement.dir = state.uiLanguage === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-ui-language-choice]").forEach((btn) => {
      const on = btn.dataset.uiLanguageChoice === state.uiLanguage;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    if (typeInput) typeInput.placeholder = t("typeArabic");
    syncKeyboardVisibility();
    syncActionLabels();
    keyboardController?.refresh?.();
    rebuildStyleButtonsForPractice();
    buildAlphabet();
    buildForms();
    buildPracticeWords();
    updateGuides();
    try {
      localStorage.setItem("ink-ui-language", state.uiLanguage);
    } catch (_) {
      /* language still works for this visit */
    }
  }

  // ── size ──────────────────────────────────────────────
  function cssSize() {
    return canvasWrap.getBoundingClientRect().width;
  }

  function resizeGhost(cssS) {
    if (!ghostCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ghostCanvas.width = Math.round(cssS * dpr);
    ghostCanvas.height = Math.round(cssS * dpr);
    ghostCanvas.style.width = `${cssS}px`;
    ghostCanvas.style.height = `${cssS}px`;
    const gctx = ghostCanvas.getContext("2d");
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resize() {
    const s = cssSize();
    paper.resize(s);
    brush.resize(s);
    resizeGhost(s);
    updateGuides();
  }

  // ── UI bindings ───────────────────────────────────────
  /** One control: pen size. Other ink knobs were removed (wetness, speed, formality, seed). */
  function setPenSize(n) {
    const v = Math.max(0, Math.min(1, Number(n) || 0.5));
    brush.setParams({ weight: v });
    if (qalamCursor?.classList.contains("is-erasing")) {
      const eraserSize = 20 + v * 40;
      qalamCursor.style.width = `${eraserSize}px`;
      qalamCursor.style.height = `${eraserSize}px`;
      qalamCursor.style.transform = `translate(${-eraserSize / 2}px, ${-eraserSize / 2}px)`;
    }
    const main = document.getElementById("weight");
    const mainVal = document.getElementById("weightVal");
    const ww = document.getElementById("writingWeight");
    const wwVal = document.getElementById("writingWeightVal");
    if (main && document.activeElement !== main) main.value = String(v);
    if (mainVal) mainVal.textContent = v.toFixed(2);
    if (ww && document.activeElement !== ww) ww.value = String(v);
    if (wwVal) wwVal.textContent = v.toFixed(2);
  }

  function setTextSize(n, opts = {}) {
    const v = Math.max(0.5, Math.min(1.5, Number(n) || 1));
    state.textSize = v;
    const ids = [
      ["textSize", "textSizeVal"],
      ["writingTextSize", "writingTextSizeVal"],
    ];
    for (const [id, valId] of ids) {
      const el = document.getElementById(id);
      const val = document.getElementById(valId);
      if (el && document.activeElement !== el) el.value = String(v);
      if (val) val.textContent = v.toFixed(2);
    }
    // Always redraw the faint guide for the current word at the new size
    if (typeof clearGlyphCache === "function") clearGlyphCache();
    if (!state.ghost) {
      setGhost(true);
    } else if (!opts.skipDraw) {
      updateGuides();
    }
  }

  function bindTextSizeSlider(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const apply = () => setTextSize(el.value);
    el.addEventListener("input", apply);
    el.addEventListener("change", apply);
  }

  function bindSliders() {
    const main = document.getElementById("weight");
    if (main) {
      main.addEventListener("input", () => setPenSize(main.value));
      setPenSize(main.value);
    }
    const writingWeight = document.getElementById("writingWeight");
    if (writingWeight) {
      writingWeight.addEventListener("input", () =>
        setPenSize(writingWeight.value)
      );
    }

    // Text size (model on paper) — both modes; updates guide live
    bindTextSizeSlider("textSize");
    bindTextSizeSlider("writingTextSize");
    setTextSize(state.textSize, { skipDraw: true });
  }

  function bindSeg(attr, key, onChange) {
    document.querySelectorAll(`[data-${attr}]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        state[key] = btn.getAttribute(`data-${attr}`);
        onChange();
      });
    });
  }

  function doClear() {
    brush.clear();
    updateCount();
  }

  document.getElementById("clearBtn")?.addEventListener("click", doClear);

  // Pen / Eraser — erase scrubs only the part you touch (not the whole paper)
  function setTool(tool) {
    const t = tool === "erase" ? "erase" : "ink";
    brush.setTool(t);
    document.querySelectorAll("[data-tool]").forEach((btn) => {
      const on = btn.dataset.tool === t;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (inkCanvas) {
      inkCanvas.classList.toggle("is-erasing", t === "erase");
    }
  }
  document.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.addEventListener("click", () => setTool(btn.dataset.tool));
  });
  document.getElementById("undoBtn")?.addEventListener("click", () => {
    brush.undo();
    updateCount();
  });
  setTool("ink");

  // Size panel and the "⋯" menu are native popovers; place them next to their button.
  function placePopover(panel, btn) {
    panel?.addEventListener("toggle", (e) => {
      if (e.newState !== "open" || !btn) return;
      const r = btn.getBoundingClientRect();
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      const left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
      const above = r.top - h - 8;
      panel.style.left = `${left}px`;
      panel.style.top = `${above >= 8 ? above : r.bottom + 8}px`;
    });
  }
  placePopover(document.getElementById("sizePanel"), document.getElementById("sizeBtn"));
  const moreMenu = document.getElementById("moreMenu");
  const moreBtn = document.getElementById("moreBtn");
  moreMenu?.addEventListener("toggle", (e) => {
    if (e.newState !== "open" || !moreBtn) return;
    const r = moreBtn.getBoundingClientRect();
    moreMenu.style.top = `${r.bottom + 8}px`;
    moreMenu.style.left = `${Math.max(8, Math.min(window.innerWidth - moreMenu.offsetWidth - 8, r.right - moreMenu.offsetWidth))}px`;
  });

  const dockGhostBtn = document.getElementById("dockGhostBtn");
  const dockShowMeBtn = document.getElementById("dockShowMeBtn");

  function setGhost(on) {
    state.ghost = !!on;
    dockGhostBtn?.setAttribute("aria-pressed", state.ghost ? "true" : "false");
    updateGuides();
  }

  const dockArrowsBtn = document.getElementById("dockArrowsBtn");
  dockArrowsBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    state.arrows = !state.arrows;
    dockArrowsBtn.setAttribute("aria-pressed", state.arrows ? "true" : "false");
    if (state.arrows && !state.ghost) setGhost(true);
    else updateGuides();
  });

  if (dockGhostBtn) {
    dockGhostBtn.addEventListener("click", (e) => {
      e.preventDefault();
      setGhost(!state.ghost);
    });
  }

  async function runShowMe() {
    if (state.teaching) return;
    state.teaching = true;
    const playBtns = [dockShowMeBtn].filter(Boolean);
    for (const b of playBtns) {
      b.disabled = true;
    }
    syncActionLabels();
    // Hide guide while Show me runs — two copies caused a double shadow
    updateGuides();
    try {
      await showMeStroke();
      await new Promise((resolve) => setTimeout(resolve, 700));
      brush.clear();
      updateCount();
      setGhost(true);
    } catch (err) {
      console.warn("Show me failed:", err);
    } finally {
      state.teaching = false;
      for (const b of playBtns) {
        b.disabled = false;
      }
      syncActionLabels();
      updateGuides();
    }
  }

  if (dockShowMeBtn) dockShowMeBtn.addEventListener("click", runShowMe);

  // ── drawing (mouse, finger, Apple Pencil via Pointer Events) ──
  function posFromEvent(e) {
    const rect = inkCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let pressure = 0.55;
    if (typeof e.pressure === "number" && e.pressure > 0) {
      pressure = e.pressure;
    }
    if (typeof e.tiltX === "number" && typeof e.tiltY === "number") {
      const tilt = Math.min(1, Math.hypot(e.tiltX, e.tiltY) / 60);
      pressure = Math.min(1, pressure * (0.85 + tilt * 0.3));
    }
    return { x, y, pressure };
  }

  function feedPointer(e, phase) {
    const coalesced =
      typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
    const events = coalesced && coalesced.length ? coalesced : [e];
    for (const ev of events) {
      const { x, y, pressure } = posFromEvent(ev);
      if (phase === "down") brush.beginStroke(x, y, pressure);
      else if (phase === "move") brush.continueStroke(x, y, pressure);
    }
  }

  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    feedPointer(e, "down");
    try {
      inkCanvas.setPointerCapture(e.pointerId);
    } catch (_) {
      /* older browsers */
    }
  }

  function onMove(e) {
    if (!brush.drawing) return;
    e.preventDefault();
    feedPointer(e, "move");
  }


  function onUp(e) {
    if (!brush.drawing) return;
    e.preventDefault();
    brush.endStroke();
    updateCount();
  }

  inkCanvas.addEventListener("pointerdown", onDown);
  inkCanvas.addEventListener("pointermove", onMove);
  inkCanvas.addEventListener("pointerup", onUp);
  inkCanvas.addEventListener("pointercancel", onUp);
  inkCanvas.addEventListener("pointerleave", (e) => {
    if (brush.drawing && e.pointerType === "mouse") onUp(e);
  });
  inkCanvas.addEventListener(
    "touchstart",
    (e) => {
      if (e.target === inkCanvas) e.preventDefault();
    },
    { passive: false }
  );

  // ── styles (qalam profiles) ───────────────────────────
  function buildStyleButtons() {
    rebuildStyleButtonsForPractice();
  }

  function applyStyle(styleId) {
    const profile = getStyleProfile(styleId);
    state.style = profile.id;

    // Pen physics from profile (angle, tip shape)
    brush.setStyle(profile);

    // Only pen size is exposed in the UI
    const d = profile.defaults || {};
    if (d.weight != null) setPenSize(d.weight);

    // Paper ruling from style (naskh lines, kufic squares, nastaliq hang)
    paper.setPenAngle(profile.penAngleDeg != null ? profile.penAngleDeg : 35);
    // Measures only useful when grid is on in calligraphy
    paper.setShowMeasures(
      state.practice === "calligraphy" && state.surface === "grid"
    );
    if (state.surface === "grid") {
      paper.draw(cssSize());
    }

    if (typeof clearGlyphCache === "function") clearGlyphCache();
    updateGuides();
  }

  // ── guides / letter ───────────────────────────────────
  function setLetter(text) {
    state.current = findLetter(text);
    if (typeInput) typeInput.value = state.current.char;
    charBadge.textContent = state.current.char;
    if (typeof clearGlyphCache === "function") clearGlyphCache();
    updateGuides();
    updatePresetsActive();
    updateHint();
  }

  /** Practice string currently on paper (may include tatweel form). */
  function practiceText() {
    return (state.current?.char || (typeInput && typeInput.value) || "").trim();
  }

  // ── Practice path: Writing vs Calligraphy ─────────────
  function setPractice(practice) {
    state.practice = practice === "calligraphy" ? "calligraphy" : "writing";
    document.body.classList.toggle("is-writing", state.practice === "writing");
    document.body.classList.toggle(
      "is-calligraphy",
      state.practice === "calligraphy"
    );
    // also on .app for CSS we wrote
    const appEl = document.querySelector(".app");
    if (appEl) {
      appEl.classList.toggle("is-writing", state.practice === "writing");
      appEl.classList.toggle("is-calligraphy", state.practice === "calligraphy");
    }

    document.querySelectorAll("[data-practice]").forEach((btn) => {
      const on = btn.dataset.practice === state.practice;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });

    if (state.practice === "writing") {
      // School handwriting: Naskh only, calm lines, guide on for tracing
      applyStyle("naskh");
      setGhost(true);
      state.showMeasures = false;
      paper.setShowMeasures(false);
      paper.setMode("grid");
      state.surface = "grid";
      syncSurfaceButtons();
      paper.draw(cssSize());
      applyAlphabetForm(state.alphabetChar, state.formId || "isolated");
      buildAlphabet();
      buildForms();
      buildPracticeWords();
    } else {
      // Calligraphy: styles + keyboard + words (guide stays on by default)
      setGhost(true);
      buildPresets();
      const cur = (typeInput && typeInput.value ? typeInput.value : "").trim();
      const TATWEEL_CH = "\u0640";
      const isFormDrill =
        !cur ||
        cur.includes(TATWEEL_CH) ||
        state.drillKind === "chain" ||
        state.drillKind === "form" ||
        (typeof ALPHABET !== "undefined" &&
          ALPHABET.some((a) => a.char === cur));
      setLetter(isFormDrill ? "الله" : cur);
      brush.clear();
      updateCount();
      applyStyle(state.style || "naskh");
    }

    rebuildStyleButtonsForPractice();
    // Guide stays on when switching modes (user can still turn it off)
    setGhost(true);
    requestAnimationFrame(resize);
  }

  function rebuildStyleButtonsForPractice() {
    if (!styleSeg || typeof STYLE_PROFILES === "undefined") return;
    // Writing has no style picker — always Naskh. Calligraphy shows all families.
    if (state.practice === "writing") {
      styleSeg.innerHTML = "";
      return;
    }
    const order =
      typeof STYLE_ORDER !== "undefined"
        ? STYLE_ORDER
        : Object.keys(STYLE_PROFILES);

    styleSeg.innerHTML = "";
    for (const id of order) {
      const profile = STYLE_PROFILES[id];
      if (!profile) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "style-btn" + (id === state.style ? " active" : "");
      btn.dataset.style = id;
      btn.setAttribute("aria-pressed", id === state.style ? "true" : "false");
      const name = document.createElement("span");
      name.className = "style-name";
      name.lang = "ar";
      name.style.fontFamily = profile.guide?.fontFamily || "";
      name.textContent = profile.arabicName;
      const en = document.createElement("small");
      en.className = "ui-en";
      en.textContent = profile.englishName;
      btn.append(name, en);
      btn.title =
        state.uiLanguage === "ar" ? profile.arabicName : profile.englishName;
      btn.setAttribute(
        "aria-label",
        state.uiLanguage === "ar" ? profile.arabicName : profile.englishName
      );
      btn.addEventListener("click", () => {
        styleSeg.querySelectorAll("[data-style]").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        applyStyle(id);
      });
      styleSeg.appendChild(btn);
    }
  }

  function buildAlphabet() {
    const host =
      document.getElementById("alphabetStrip") ||
      document.getElementById("alphabet");
    if (!host || typeof ALPHABET === "undefined") return;
    host.innerHTML = "";
    for (const entry of ALPHABET) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "alphabet-btn" +
        (entry.char === state.alphabetChar ? " active" : "");
      btn.textContent = entry.char;
      btn.title = state.uiLanguage === "ar" ? entry.nameAr : entry.name;
      btn.setAttribute("aria-pressed", entry.char === state.alphabetChar ? "true" : "false");
      btn.addEventListener("click", () => {
        applyAlphabetForm(entry.char, "isolated", false);
        buildAlphabet();
        buildForms();
        buildPracticeWords();
      });
      host.appendChild(btn);
    }
  }

  /**
   * Apply a letter form, Connect chain, or leave form setup for a word.
   * formId: isolated | initial | medial | final | chain
   */
  /**
   * On phone/tablet, forms & words sit below the paper.
   * After picking one, jump back up so the learner can write right away.
   */
  function scrollPaperIntoView() {
    const target =
      document.getElementById("canvasWrap") ||
      document.querySelector(".canvas-col");
    if (!target) return;
    // Only jump when the paper is not already mostly in view (mobile stack)
    const rect = target.getBoundingClientRect();
    const mostlyVisible =
      rect.top >= 0 && rect.bottom <= (window.innerHeight || 0) + 40;
    if (mostlyVisible) return;
    // Prefer the paper; small offset so title/alphabet don’t cover it
    const top =
      rect.top +
      (window.scrollY || window.pageYOffset || 0) -
      Math.min(72, Math.max(12, window.innerHeight * 0.06));
    window.scrollTo({
      top: Math.max(0, top),
      behavior: "smooth",
    });
    // After scroll, canvas size can change (sticky chrome) — remeasure paper
    setTimeout(() => {
      try {
        resize();
      } catch (_) {
        /* ignore */
      }
    }, 320);
  }

  function applyAlphabetForm(char, formId, scrollToPaper = true) {
    state.alphabetChar = char;
    state.formId = formId || "isolated";
    state.wordPractice = null;

    const pack =
      typeof getLetterForms === "function"
        ? getLetterForms(char)
        : { forms: { isolated: char }, connectsLeft: true };

    let formStr;
    if (state.formId === "chain") {
      state.drillKind = "chain";
      formStr =
        typeof getChainPractice === "function"
          ? getChainPractice(char)
          : char + char + char;
    } else {
      state.drillKind = "form";
      formStr = pack.forms[state.formId] || pack.forms.isolated || char;
    }

    // Writing practice always uses clear school Naskh (not calligraphy faces)
    if (state.practice === "writing" && state.style !== "naskh") {
      applyStyle("naskh");
    }

    setLetter(formStr);
    // Fresh paper for each form — ready to trace
    brush.clear();
    updateCount();
    setGhost(true);

    if (scrollToPaper) requestAnimationFrame(scrollPaperIntoView);
  }

  function applyPracticeWord(word) {
    state.drillKind = "word";
    state.wordPractice = word;
    state.formId = null;
    if (state.practice === "writing" && state.style !== "naskh") {
      applyStyle("naskh");
    }
    setLetter(word);
    brush.clear();
    updateCount();
    setGhost(true);
    buildForms();
    buildPracticeWords();

    requestAnimationFrame(scrollPaperIntoView);
  }

  function buildForms() {
    const host = document.getElementById("quickFormStrip");
    if (!host || typeof getLetterForms === "undefined") return;

    const pack = getLetterForms(state.alphabetChar);
    const chainGlyph =
      typeof getChainPractice === "function"
        ? getChainPractice(state.alphabetChar)
        : state.alphabetChar.repeat(3);
    const chainMeta =
      typeof CHAIN_META !== "undefined"
        ? CHAIN_META
        : { id: "chain", labelEn: "Connect", labelAr: "وصل", hint: "start + middle + end joined" };
    const metas = [...(typeof FORM_META !== "undefined" ? FORM_META : []), chainMeta];

    host.innerHTML = "";
    for (const meta of metas) {
      const isChain = meta.id === "chain";
      const on = meta.id === state.formId && state.drillKind === (isChain ? "chain" : "form");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-form-btn" + (on ? " active" : "");
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.title = `${meta.labelEn} · ${meta.hint}`;
      const glyph = document.createElement("span");
      glyph.className = "quick-form-glyph";
      glyph.lang = "ar";
      glyph.textContent = isChain ? chainGlyph : pack.forms[meta.id] || pack.forms.isolated;
      const label = document.createElement("span");
      label.className = "quick-form-label";
      label.textContent = state.uiLanguage === "ar" ? meta.labelAr : meta.labelEn;
      btn.append(glyph, label);
      btn.addEventListener("click", () => {
        applyAlphabetForm(state.alphabetChar, meta.id);
        buildForms();
        buildAlphabet();
        buildPracticeWords();
      });
      host.appendChild(btn);
    }
  }

  function buildPracticeWords() {
    const host = document.getElementById("practiceWords");
    if (!host) return;
    const words =
      typeof getPracticeWords === "function"
        ? getPracticeWords(state.alphabetChar)
        : [];
    host.innerHTML = "";
    if (!words.length) {
      const empty = document.createElement("span");
      empty.className = "forms-note";
      empty.textContent = "No sample words yet.";
      host.appendChild(empty);
      return;
    }
    for (const word of words) {
      const btn = document.createElement("button");
      btn.type = "button";
      const on = state.drillKind === "word" && state.wordPractice === word;
      btn.className = "practice-word-btn" + (on ? " active" : "");
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.textContent = word;
      btn.dir = "rtl";
      btn.lang = "ar";
      btn.title = `Practice word: ${word}`;
      btn.addEventListener("click", () => {
        applyPracticeWord(word);
      });
      host.appendChild(btn);
    }
  }

  document.querySelectorAll("[data-practice]").forEach((btn) => {
    btn.addEventListener("click", () => setPractice(btn.dataset.practice));
  });

  /** Guide options including user text size (for multi-word fit). */
  function activeGuide() {
    const profile = getStyleProfile(state.style);
    const g = { ...(profile.guide || {}) };
    g.userScale = state.textSize != null ? state.textSize : 1;
    return { profile, guide: g };
  }

  function updateGuides() {
    // Ghost uses the SAME bitmap as Show me (shared cache) — no double-draw offset
    // Stays on while Show me writes, so the pen fills in the outline
    const visible = state.mode === "trace" || state.ghost;
    const ch = state.current?.char || "";
    const { profile, guide: g } = activeGuide();
    const size = Math.round(cssSize() || 400);

    // Badge: what is on the paper, e.g. "ب · ba · alone" or "سلام · Naskh"
    if (charBadge) {
      const short =
        ch.length > 18 ? [...ch].slice(0, 14).join("") + "…" : ch;
      charBadge.textContent = ch ? [short, ...badgeExtras()].join(" · ") : "";
      charBadge.title = ch;
    }
    updateAbout();

    if (!ghostCanvas) return;
    const gctx = ghostCanvas.getContext("2d");
    const dpr = ghostCanvas.width / (cssSize() || size) || 1;
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gctx.clearRect(0, 0, size + 2, size + 2);

    if (visible && ch && typeof getSharedGlyphLayer === "function") {
      const shared = getSharedGlyphLayer(ch, size, g, profile.id, dpr);
      if (shared?.layer) {
        // Writing: slightly stronger ghost so tracing is easy (workbook feel)
        const base =
          g.opacity != null
            ? g.opacity
            : state.practice === "writing"
              ? 0.18
              : 0.12;
        const op =
          state.mode === "trace"
            ? Math.min(0.28, base + 0.08)
            : state.practice === "writing"
              ? Math.min(0.26, base)
              : base;
        gctx.globalAlpha = op;
        // Draw the identical layer Show me uses
        gctx.drawImage(shared.layer, 0, 0, size, size);
        gctx.globalAlpha = 1;
        if (state.arrows && typeof drawStrokeArrows === "function") {
          drawStrokeArrows(gctx, penStrokesFor(shared, size), size);
        }
      }
    }

  }

  function badgeExtras() {
    const ar = state.uiLanguage === "ar";
    if (state.practice === "calligraphy") {
      const p = getStyleProfile(state.style);
      return [ar ? p.arabicName : p.englishName];
    }
    if (state.drillKind === "word") return [];
    const entry = typeof getAlphabetEntry === "function" ? getAlphabetEntry(state.alphabetChar) : null;
    const meta =
      state.formId === "chain"
        ? typeof CHAIN_META !== "undefined" && CHAIN_META
        : typeof FORM_META !== "undefined" && FORM_META.find((m) => m.id === state.formId);
    return [
      entry && (ar ? entry.nameAr : entry.name),
      meta && (ar ? meta.labelAr : meta.labelEn.toLowerCase()),
    ].filter(Boolean);
  }

  /** Desktop right rail: about the letter (writing) or the style (calligraphy). */
  function updateAbout() {
    const ar = state.uiLanguage === "ar";
    const entry = typeof getAlphabetEntry === "function" ? getAlphabetEntry(state.alphabetChar) : null;
    const letter = LETTERS.find((l) => l.char === state.alphabetChar);
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set("aboutGlyph", state.alphabetChar);
    set("aboutName", entry ? (ar ? entry.nameAr : entry.name) : "");
    // Tips are only written in English for now
    set("aboutTip", ar ? "" : letter?.tip || "");
    const p = getStyleProfile(state.style);
    set("aboutStyleTitle", t("aboutStyle", { style: ar ? p.arabicName : p.englishName }));
    set("aboutStyleName", p.arabicName);
    set("aboutStyleDesc", ar ? t("styleHelp") : p.description || "");
  }

  function updateHint() {
    // Practice tips were removed — the paper and controls already show the next step.
  }

  function updateCount() {
    strokeCountEl.textContent = String(brush.strokeCount());
  }

  function updatePresetsActive() {
    if (!presetsEl) return;
    presetsEl.querySelectorAll(".preset").forEach((btn) => {
      const on = btn.dataset.char === state.current?.char;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function buildPresets() {
    if (!presetsEl) return;
    presetsEl.innerHTML = "";
    // Calligraphy practice words only (single letters live in Writing mode)
    for (const ch of PRESETS.filter((p) => [...p].length > 1)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset";
      btn.lang = "ar";
      btn.dataset.char = ch;
      btn.textContent = ch;
      btn.title = findLetter(ch).meaning;
      btn.addEventListener("click", () => {
        setLetter(ch);
        brush.clear();
        updateCount();
        setGhost(true);
      });
      presetsEl.appendChild(btn);
    }
  }

  /** Calligraphy: put a random real Arabic word on the paper to practice. */
  function applyRandomWord() {
    const avoid = (state.current?.char || typeInput?.value || "").trim();
    const word =
      typeof randomPracticeWord === "function"
        ? randomPracticeWord(avoid)
        : "سلام";
    if (typeInput) typeInput.value = word;
    setLetter(word);
    brush.clear();
    updateCount();
    setGhost(true);
  }

  const randomWordBtn = document.getElementById("randomWordBtn");
  if (randomWordBtn) {
    randomWordBtn.addEventListener("click", applyRandomWord);
  }

  const randomAlphabetWordBtn = document.getElementById("randomAlphabetWordBtn");
  function applyRandomAlphabetWord() {
    const word =
      typeof randomAlphabetPracticeWord === "function"
        ? randomAlphabetPracticeWord(state.alphabetChar, state.wordPractice)
        : "";
    if (word) applyPracticeWord(word);
  }
  if (randomAlphabetWordBtn) {
    randomAlphabetWordBtn.addEventListener("click", applyRandomAlphabetWord);
  }

  function syncFromInput(commit) {
    if (!typeInput) return;
    const v = typeInput.value;
    const trimmed = v.trim();
    if (!trimmed) {
      charBadge.textContent = "";
      if (typeof clearGlyphCache === "function") clearGlyphCache();
      updateGuides();
      return;
    }
    state.current = findLetter(trimmed);
    charBadge.textContent = state.current.char;
    // Typing updates the guide on the paper right away
    if (typeof clearGlyphCache === "function") clearGlyphCache();
    if (!state.ghost) setGhost(true);
    else updateGuides();
    updatePresetsActive();
    updateHint();
    if (commit) {
      brush.clear();
      updateCount();
      setLetter(trimmed);
    }
  }

  if (typeInput) {
    typeInput.addEventListener("input", () => syncFromInput(false));

    typeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        syncFromInput(true);
      }
    });
  }

  // ── On-screen Arabic keyboard (calligraphy only UI; mount always) ──
  if (kbHost && typeof mountArabicKeyboard === "function" && typeInput) {
    keyboardController = mountArabicKeyboard(kbHost, {
      getValue: () => typeInput.value,
      getLanguage: () => state.uiLanguage,
      setValue: (t) => {
        typeInput.value = t;
      },
      onChange: () => syncFromInput(false),
      onCommit: (t) => {
        typeInput.value = t;
        syncFromInput(true);
      },
    });
  }

  function syncKeyboardVisibility() {
    if (!kbToggle || !kbDock) return;
    kbDock.classList.toggle("is-collapsed", !state.kbOpen);
    kbToggle.setAttribute("aria-expanded", state.kbOpen ? "true" : "false");
    kbToggle.classList.toggle("active", state.kbOpen);
    const label = t(state.kbOpen ? "hideKeyboard" : "showKeyboard");
    kbToggle.setAttribute("aria-label", label);
    kbToggle.title = label;
  }

  if (kbToggle && kbDock) {
    kbToggle.addEventListener("click", () => {
      state.kbOpen = !state.kbOpen;
      syncKeyboardVisibility();
    });
  }

  // ── Show me: clean real letter under a moving pen tip ──
  async function showMeStroke() {
    const size = cssSize();
    const text = (
      state.current?.char ||
      (typeInput && typeInput.value) ||
      ""
    ).trim();
    if (!text) return;

    const { profile, guide: g } = activeGuide();
    const family = g.fontFamily || '"Noto Naskh Arabic", serif';
    const weight = g.fontWeight || "500";

    if (document.fonts?.ready) {
      try {
        await document.fonts.ready;
        await document.fonts.load(
          `${weight} ${Math.round(size * 0.5)}px ${family}`
        );
      } catch (_) {
        /* fallback font is fine */
      }
    }

    brush.clear();
    updateCount();

    const paperPx = Math.round(size);

    if (typeof animateShowMeGlyph === "function") {
      await animateShowMeGlyph(
        inkCanvas,
        text,
        paperPx,
        state.playSpeed || 1,
        g,
        profile.id
      );
    }

    if (strokeCountEl) strokeCountEl.textContent = "1";
  }

  // ── surface (plain / lines) ───────────────────────────
  function syncSurfaceButtons() {
    document.querySelectorAll("[data-surface]").forEach((b) => {
      const on = b.dataset.surface === state.surface;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  bindSeg("surface", "surface", () => {
    syncSurfaceButtons();
    paper.setMode(state.surface);
    paper.setShowMeasures(
      state.practice === "calligraphy" && state.surface === "grid"
    );
    paper.draw(cssSize());
  });

  // ── init ──────────────────────────────────────────────
  bindSliders();
  buildStyleButtons();
  buildPresets();
  // Default path: Writing (alphabet) — most learners need this first
  setPractice("writing");
  setGhost(true); // guide on by default in every mode
  syncKeyboardVisibility();
  document.querySelectorAll("[data-ui-language-choice]").forEach((btn) => {
    btn.addEventListener("click", () => setUiLanguage(btn.dataset.uiLanguageChoice));
  });
  setUiLanguage(state.uiLanguage);
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => {
    setTimeout(resize, 120);
  });
  // iOS visual viewport changes (URL bar show/hide)
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
      clearTimeout(window.__inkVvTimer);
      window.__inkVvTimer = setTimeout(resize, 80);
    });
  }

  charBadge.style.opacity = "1";
})();
