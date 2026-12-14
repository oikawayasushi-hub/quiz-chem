(function () {
  const ELEMENTS = window.ELEMENTS_DATA;
  const FORMULAS = window.FORMULAS_DATA;
  const IONS = window.IONS_DATA;
  const FLAMES = window.FLAME_DATA;
  const { MultiRomajiMatcher, MultiEnglishMatcher } = window.TypingEngine;

  const WEAK_STORAGE_KEY = "chem_typing_weak_v2";

  const SUBCOURSE_MAP = {
    elements: [
      { value: "basic20", title: "基本の20元素", desc: "1〜20番（H〜Ca）" },
      { value: "important", title: "高校化学 重要元素", desc: "頻出48元素（遷移・典型）" },
      { value: "all118", title: "全118元素", desc: "周期表コンプリート" }
    ],
    formula: [
      { value: "formula_to_name", title: "化学式 → 物質名", desc: "例: H₂SO₄ → りゅうさん" },
      { value: "name_to_formula", title: "物質名 → 化学式", desc: "例: 硫酸 → h2so4" }
    ],
    ion: [
      { value: "ion_to_name", title: "イオン式 → イオン名", desc: "例: SO₄²⁻ → りゅうさんいおん" },
      { value: "name_to_ion", title: "イオン名 → イオン式", desc: "例: 硫酸イオン → so42-" }
    ],
    flame: [
      { value: "elem_to_color", title: "元素 → 炎の色", desc: "例: Cu → あおみどり" },
      { value: "color_to_elem", title: "炎の色 → 元素名", desc: "炎の色を見て元素を回答" }
    ],
    weak: []
  };

  // 設定状態
  const settings = {
    theme: "elements",     // elements | formula | ion | flame | weak
    subcourse: "basic20",
    studyMode: "practice", // practice | memory
    lang: "jp",            // jp | en
    count: "10",           // 10 | 20 | all | time60
    showNumber: true,
    shuffle: true,
    sound: true
  };

  let game = null;
  let timerId = null;
  let audioCtx = null;
  let lastSessionMissedItems = [];
  let activeCatalogTab = "elements";

  const screens = {
    setup: document.getElementById("screen-setup"),
    play: document.getElementById("screen-play"),
    result: document.getElementById("screen-result")
  };

  const els = {
    btnSound: document.getElementById("btn-sound"),
    btnCatalog: document.getElementById("btn-catalog"),
    btnStart: document.getElementById("btn-start"),
    btnQuit: document.getElementById("btn-quit"),
    btnHint: document.getElementById("btn-hint"),
    btnSkip: document.getElementById("btn-skip"),
    btnRetry: document.getElementById("btn-retry"),
    btnRetryWeak: document.getElementById("btn-retry-weak"),
    btnBackSetup: document.getElementById("btn-back-setup"),
    optWeak: document.getElementById("opt-weak"),
    weakCountLabel: document.getElementById("weak-count-label"),
    subcourseGroup: document.getElementById("subcourse-group"),
    subcourseOptions: document.getElementById("subcourse-options"),
    langGroup: document.getElementById("lang-group"),
    formulaInputNote: document.getElementById("formula-input-note"),
    wrapShowNumber: document.getElementById("wrap-show-number"),
    optShowNumber: document.getElementById("opt-show-number"),
    optShuffle: document.getElementById("opt-shuffle"),
    hudProgressLabel: document.getElementById("hud-progress-label"),
    hudProgress: document.getElementById("hud-progress"),
    hudScore: document.getElementById("hud-score"),
    hudCombo: document.getElementById("hud-combo"),
    hudAccuracy: document.getElementById("hud-accuracy"),
    hudSpeed: document.getElementById("hud-speed"),
    progressBar: document.getElementById("progress-bar"),
    stageCard: document.getElementById("stage-card"),
    elementTile: document.getElementById("element-tile"),
    tileNumber: document.getElementById("tile-number"),
    tileCategory: document.getElementById("tile-category"),
    flameSwatch: document.getElementById("flame-swatch"),
    tileSymbol: document.getElementById("tile-symbol"),
    tileName: document.getElementById("tile-name"),
    readingLine: document.getElementById("reading-line"),
    romajiTyped: document.getElementById("romaji-typed"),
    romajiRemaining: document.getElementById("romaji-remaining"),
    inputHintMsg: document.getElementById("input-hint-msg"),
    memoText: document.getElementById("memo-text"),
    resultRank: document.getElementById("result-rank"),
    resultSummaryText: document.getElementById("result-summary-text"),
    resScore: document.getElementById("res-score"),
    resSpeed: document.getElementById("res-speed"),
    resAccuracy: document.getElementById("res-accuracy"),
    resMaxCombo: document.getElementById("res-max-combo"),
    resTime: document.getElementById("res-time"),
    resultList: document.getElementById("result-list"),
    catalogModal: document.getElementById("catalog-modal"),
    catalogBackdrop: document.getElementById("catalog-backdrop"),
    btnCloseCatalog: document.getElementById("btn-close-catalog"),
    catalogTabs: document.getElementById("catalog-tabs"),
    catalogSearch: document.getElementById("catalog-search"),
    catalogImportantWrap: document.getElementById("catalog-important-wrap"),
    catalogOnlyImportant: document.getElementById("catalog-only-important"),
    catalogGrid: document.getElementById("catalog-grid")
  };

  // ===== 効果音（Web Audio API） =====
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function beep(freq, duration, type = "sine", gainVal = 0.06, delay = 0) {
    if (!settings.sound) return;
    ensureAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playHitSound() { beep(660, 0.045, "triangle", 0.05); }
  function playMissSound() { beep(170, 0.11, "sawtooth", 0.06); }
  function playClearSound() {
    beep(587.33, 0.08, "sine", 0.07, 0);
    beep(880, 0.12, "sine", 0.07, 0.06);
  }
  function playFinishSound() {
    beep(523.25, 0.1, "sine", 0.07, 0);
    beep(659.25, 0.1, "sine", 0.07, 0.09);
    beep(783.99, 0.12, "sine", 0.07, 0.18);
    beep(1046.5, 0.22, "sine", 0.08, 0.27);
  }

  // ===== 問題変換ヘルパー =====
  function elementToQuestion(el, idxOrder) {
    return {
      weakKey: `elements|el_${el.number}`,
      order: idxOrder ?? el.number,
      catColor: el.category,
      badgeLeft: String(el.number),
      showBadgeLeft: true,
      badgeRight: el.categoryLabel,
      promptHtml: el.symbol,
      promptLength: el.symbol.length,
      answerJp: el.name,
      answerReadings: [el.reading],
      answerEn: [el.en],
      answerDisplaySub: `${el.reading}（${el.en}）`,
      answerEnSub: `${el.name}（${el.reading}）`,
      isFormulaInput: false,
      flameColor: null,
      resultLeftHtml: el.symbol,
      resultTitle: el.name,
      resultSub: `${el.reading} / ${el.en}`,
      memo: el.memo
    };
  }

  function formulaToQuestion(fm, sub, idxOrder) {
    const toFormula = sub === "name_to_formula";
    if (toFormula) {
      return {
        weakKey: `formula|name_to_formula|${fm.id}`,
        order: idxOrder,
        catColor: "nonmetal",
        badgeLeft: "化学式",
        showBadgeLeft: false,
        badgeRight: fm.categoryLabel,
        promptHtml: fm.name,
        promptLength: fm.name.length + 2,
        answerJp: fm.formulaHtml,
        answerReadings: [fm.formula],
        answerEn: [fm.formula],
        answerDisplaySub: `${fm.reading} / ${fm.en}`,
        answerEnSub: `${fm.reading} / ${fm.en}`,
        isFormulaInput: true,
        flameColor: null,
        resultLeftHtml: fm.formulaHtml,
        resultTitle: fm.name,
        resultSub: `${fm.reading} / ${fm.formula}`,
        memo: fm.memo
      };
    }
    return {
      weakKey: `formula|formula_to_name|${fm.id}`,
      order: idxOrder,
      catColor: "nonmetal",
      badgeLeft: "物質名",
      showBadgeLeft: false,
      badgeRight: fm.categoryLabel,
      promptHtml: fm.formulaHtml,
      promptLength: fm.formula.length,
      answerJp: fm.name,
      answerReadings: fm.altReadings || [fm.reading],
      answerEn: [fm.en],
      answerDisplaySub: `${fm.reading}（${fm.en}）`,
      answerEnSub: `${fm.name}（${fm.reading}）`,
      isFormulaInput: false,
      flameColor: null,
      resultLeftHtml: fm.formulaHtml,
      resultTitle: fm.name,
      resultSub: `${fm.reading} / ${fm.en}`,
      memo: fm.memo
    };
  }

  function ionToQuestion(io, sub, idxOrder) {
    const toIon = sub === "name_to_ion";
    if (toIon) {
      return {
        weakKey: `ion|name_to_ion|${io.id}`,
        order: idxOrder,
        catColor: "noble_gas",
        badgeLeft: "イオン式",
        showBadgeLeft: false,
        badgeRight: io.categoryLabel,
        promptHtml: io.name,
        promptLength: io.name.length + 2,
        answerJp: io.formulaHtml,
        answerReadings: [io.formula],
        answerEn: [io.formula],
        answerDisplaySub: `電荷は数字+符号で入力（例: so42-）`,
        answerEnSub: `電荷は数字+符号で入力（例: so42-）`,
        isFormulaInput: true,
        flameColor: null,
        resultLeftHtml: io.formulaHtml,
        resultTitle: io.name,
        resultSub: `${io.reading} / ${io.formula}`,
        memo: io.memo
      };
    }
    return {
      weakKey: `ion|ion_to_name|${io.id}`,
      order: idxOrder,
      catColor: "noble_gas",
      badgeLeft: "イオン名",
      showBadgeLeft: false,
      badgeRight: io.categoryLabel,
      promptHtml: io.formulaHtml,
      promptLength: io.formula.length,
      answerJp: io.name,
      answerReadings: io.altReadings || [io.reading],
      answerEn: [io.en],
      answerDisplaySub: `${io.reading}（${io.en}）`,
      answerEnSub: `${io.name}（${io.reading}）`,
      isFormulaInput: false,
      flameColor: null,
      resultLeftHtml: io.formulaHtml,
      resultTitle: io.name,
      resultSub: `${io.reading} / ${io.en}`,
      memo: io.memo
    };
  }

  function flameToQuestion(fl, sub, idxOrder) {
    const toElem = sub === "color_to_elem";
    if (toElem) {
      return {
        weakKey: `flame|color_to_elem|${fl.id}`,
        order: idxOrder,
        catColor: "alkali",
        badgeLeft: "炎の色",
        showBadgeLeft: false,
        badgeRight: "炎色反応",
        promptHtml: fl.colorName,
        promptLength: fl.colorName.length + 3,
        answerJp: `${fl.name}（${fl.symbol}）`,
        answerReadings: [fl.reading],
        answerEn: [fl.en],
        answerDisplaySub: `${fl.reading}（${fl.en}）`,
        answerEnSub: `${fl.name}（${fl.reading}）`,
        isFormulaInput: false,
        flameColor: fl.hex,
        resultLeftHtml: fl.symbol,
        resultTitle: `${fl.name} → ${fl.colorName}`,
        resultSub: `${fl.reading} / ${fl.en}`,
        memo: fl.memo
      };
    }
    return {
      weakKey: `flame|elem_to_color|${fl.id}`,
      order: idxOrder,
      catColor: "alkali",
      badgeLeft: fl.symbol,
      showBadgeLeft: false,
      badgeRight: "炎色反応",
      promptHtml: fl.symbol,
      promptLength: fl.symbol.length,
      answerJp: fl.colorName,
      answerReadings: fl.colorReadings,
      answerEn: fl.colorEn,
      answerDisplaySub: `${fl.name}の炎の色（例: ${fl.colorReadings[0]}）`,
      answerEnSub: `${fl.name} / ${fl.colorName}`,
      isFormulaInput: false,
      flameColor: null,
      flameColorReveal: fl.hex,
      resultLeftHtml: fl.symbol,
      resultTitle: `${fl.name} → ${fl.colorName}`,
      resultSub: `${fl.colorReadings[0]} / ${fl.colorEn[0]}`,
      memo: fl.memo
    };
  }

  function resolveWeakKey(weakKey, idx) {
    const parts = weakKey.split("|");
    if (parts[0] === "elements") {
      const num = Number(parts[1].replace("el_", ""));
      const el = ELEMENTS.find((e) => e.number === num);
      return el ? elementToQuestion(el, idx) : null;
    }
    if (parts[0] === "formula") {
      const fm = FORMULAS.find((f) => f.id === parts[2]);
      return fm ? formulaToQuestion(fm, parts[1], idx) : null;
    }
    if (parts[0] === "ion") {
      const io = IONS.find((i) => i.id === parts[2]);
      return io ? ionToQuestion(io, parts[1], idx) : null;
    }
    if (parts[0] === "flame") {
      const fl = FLAMES.find((f) => f.id === parts[2]);
      return fl ? flameToQuestion(fl, parts[1], idx) : null;
    }
    return null;
  }

  // ===== 苦手ストレージ =====
  function loadWeakKeys() {
    try {
      const raw = localStorage.getItem(WEAK_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveWeakKeys(keys) {
    try {
      const unique = Array.from(new Set(keys));
      localStorage.setItem(WEAK_STORAGE_KEY, JSON.stringify(unique));
    } catch {
      // ignore storage errors
    }
    updateWeakOptionUI();
  }

  function updateWeakOptionUI() {
    const weakKeys = loadWeakKeys().filter((k) => resolveWeakKey(k, 0) !== null);
    els.weakCountLabel.textContent = `ミスした問題（${weakKeys.length}問）`;
    els.optWeak.disabled = weakKeys.length === 0;
    if (weakKeys.length === 0 && settings.theme === "weak") {
      selectTheme("elements");
    }
  }

  // ===== 設定UI =====
  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
  }

  function isCurrentFormulaInput() {
    return (
      (settings.theme === "formula" && settings.subcourse === "name_to_formula") ||
      (settings.theme === "ion" && settings.subcourse === "name_to_ion")
    );
  }

  function updateLanguageAndOptionsVisibility() {
    const formulaMode = isCurrentFormulaInput();
    els.langGroup.querySelectorAll(".opt-btn").forEach((b) => {
      b.disabled = formulaMode;
    });
    els.formulaInputNote.classList.toggle("hidden", !formulaMode);
    els.wrapShowNumber.classList.toggle("hidden", settings.theme !== "elements");
  }

  function renderSubcourses() {
    const list = SUBCOURSE_MAP[settings.theme] || [];
    if (list.length === 0) {
      els.subcourseGroup.classList.add("hidden");
      updateLanguageAndOptionsVisibility();
      return;
    }
    els.subcourseGroup.classList.remove("hidden");
    els.subcourseOptions.className = `option-cards ${list.length === 3 ? "three-col" : "two-col"}`;

    if (!list.some((item) => item.value === settings.subcourse)) {
      settings.subcourse = list[0].value;
    }

    els.subcourseOptions.innerHTML = "";
    for (const item of list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `opt-btn${item.value === settings.subcourse ? " active" : ""}`;
      btn.dataset.value = item.value;
      btn.innerHTML = `<strong>${item.title}</strong><span>${item.desc}</span>`;
      btn.addEventListener("click", () => {
        settings.subcourse = item.value;
        els.subcourseOptions.querySelectorAll(".opt-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.value === settings.subcourse);
        });
        updateLanguageAndOptionsVisibility();
      });
      els.subcourseOptions.appendChild(btn);
    }

    updateLanguageAndOptionsVisibility();
  }

  function selectTheme(value) {
    settings.theme = value;
    const group = document.querySelector(`.option-cards[data-setting="theme"]`);
    if (group) {
      group.querySelectorAll(".opt-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.value === value);
      });
    }
    renderSubcourses();
  }

  function selectOption(settingKey, value) {
    if (settingKey === "theme") {
      selectTheme(value);
      return;
    }
    settings[settingKey] = value;
    const group = document.querySelector(`.option-cards[data-setting="${settingKey}"]`);
    if (!group) return;
    group.querySelectorAll(".opt-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.value === value);
    });
  }

  document.querySelectorAll(".option-cards[data-setting]").forEach((group) => {
    const key = group.dataset.setting;
    group.addEventListener("click", (e) => {
      const btn = e.target.closest(".opt-btn");
      if (!btn || btn.disabled) return;
      selectOption(key, btn.dataset.value);
    });
  });

  els.optShowNumber.addEventListener("change", () => {
    settings.showNumber = els.optShowNumber.checked;
  });
  els.optShuffle.addEventListener("change", () => {
    settings.shuffle = els.optShuffle.checked;
  });

  els.btnSound.addEventListener("click", () => {
    settings.sound = !settings.sound;
    els.btnSound.textContent = settings.sound ? "🔊 効果音 ON" : "🔇 効果音 OFF";
    if (settings.sound) playHitSound();
  });

  // ===== 問題プール生成 =====
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getQuestionPool(customItems = null) {
    if (customItems && customItems.length > 0) {
      return customItems.slice();
    }
    switch (settings.theme) {
      case "elements": {
        let list = ELEMENTS;
        if (settings.subcourse === "basic20") list = ELEMENTS.filter((e) => e.number <= 20);
        else if (settings.subcourse === "important") list = ELEMENTS.filter((e) => e.important);
        return list.map((el, i) => elementToQuestion(el, i));
      }
      case "formula":
        return FORMULAS.map((fm, i) => formulaToQuestion(fm, settings.subcourse, i));
      case "ion":
        return IONS.map((io, i) => ionToQuestion(io, settings.subcourse, i));
      case "flame":
        return FLAMES.map((fl, i) => flameToQuestion(fl, settings.subcourse, i));
      case "weak":
        return loadWeakKeys()
          .map((k, i) => resolveWeakKey(k, i))
          .filter(Boolean);
      default:
        return [];
    }
  }

  function buildQueue(pool) {
    const ordered = settings.shuffle ? shuffleArray(pool) : pool.slice().sort((a, b) => a.order - b.order);
    if (settings.count === "all" || settings.count === "time60") {
      return ordered;
    }
    const n = Number(settings.count);
    return ordered.slice(0, Math.min(n, ordered.length));
  }

  // ===== ゲーム進行 =====
  function startGame(customItems = null) {
    const pool = getQuestionPool(customItems);
    if (pool.length === 0) return;

    const queue = buildQueue(pool);
    const isTimeAttack = settings.count === "time60";

    game = {
      pool,
      queue,
      queueIdx: 0,
      isTimeAttack,
      timeLimitMs: 60000,
      startTime: performance.now(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      correctKeys: 0,
      missKeys: 0,
      currentMisses: 0,
      hintUsed: false,
      matcher: null,
      history: [],
      customItems
    };

    els.memoText.textContent = "タイプして正解すると、ここに重要ポイントが表示されます。";
    showScreen("play");
    loadNextQuestion();
    startTimer();
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(() => {
      if (!game) return;
      updateHud();
      if (game.isTimeAttack) {
        const elapsed = performance.now() - game.startTime;
        if (elapsed >= game.timeLimitMs) {
          finishGame();
        }
      }
    }, 100);
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function getCurrentQuestion() {
    return game.queue[game.queueIdx];
  }

  function loadNextQuestion() {
    if (!game) return;
    if (game.queueIdx >= game.queue.length) {
      if (game.isTimeAttack) {
        game.queue = buildQueue(game.pool);
        game.queueIdx = 0;
      } else {
        finishGame();
        return;
      }
    }

    const q = getCurrentQuestion();
    game.currentMisses = 0;
    game.hintUsed = false;
    if (q.isFormulaInput || settings.lang === "en") {
      game.matcher = new MultiEnglishMatcher(q.answerEn);
    } else {
      game.matcher = new MultiRomajiMatcher(q.answerReadings);
    }

    renderQuestion();
    updateHud();
  }

  function renderQuestion() {
    const q = getCurrentQuestion();
    const isMemory = settings.studyMode === "memory" && !game.hintUsed;

    els.elementTile.dataset.cat = q.catColor;
    els.tileNumber.textContent = q.badgeLeft;
    const hideNum = q.showBadgeLeft && !settings.showNumber;
    els.tileNumber.classList.toggle("hidden-num", hideNum);
    els.tileCategory.textContent = q.badgeRight;

    // 炎色反応のカラーオーブ
    const activeFlameColor = q.flameColor || (!isMemory ? q.flameColorReveal : null);
    if (activeFlameColor) {
      els.flameSwatch.classList.remove("hidden");
      els.flameSwatch.style.setProperty("--flame-color", activeFlameColor);
    } else {
      els.flameSwatch.classList.add("hidden");
    }

    els.tileSymbol.innerHTML = q.promptHtml;
    els.tileSymbol.classList.remove("formula-text", "formula-long");
    if (q.promptLength >= 9) els.tileSymbol.classList.add("formula-long");
    else if (q.promptLength >= 3) els.tileSymbol.classList.add("formula-text");

    if (isMemory) {
      els.tileName.textContent = "？？？";
      els.tileName.classList.add("masked");
      if (q.isFormulaInput) {
        els.readingLine.textContent = "物質名に対応する化学式・イオン式をタイプ（例: h2so4, so42-）";
      } else {
        els.readingLine.textContent = settings.lang === "jp" ? "表示を見て答えを思い出してタイプ" : "Type the answer in English";
      }
      els.readingLine.classList.add("masked");
      els.btnHint.classList.remove("hidden");
    } else {
      els.tileName.innerHTML = (q.isFormulaInput || settings.lang === "jp") ? q.answerJp : q.answerEn[0];
      els.tileName.classList.remove("masked");
      els.readingLine.textContent = settings.lang === "en" && !q.isFormulaInput ? q.answerEnSub : q.answerDisplaySub;
      els.readingLine.classList.remove("masked");
      els.btnHint.classList.add("hidden");
    }

    renderTypingDisplay();
  }

  function renderTypingDisplay() {
    const disp = game.matcher.getDisplay();
    const isMemory = settings.studyMode === "memory" && !game.hintUsed;

    els.romajiTyped.textContent = disp.typed;
    if (isMemory) {
      els.romajiRemaining.textContent = "•".repeat(disp.remaining.length);
      els.romajiRemaining.classList.add("masked");
    } else {
      els.romajiRemaining.textContent = disp.remaining;
      els.romajiRemaining.classList.remove("masked");
    }
  }

  function updateHud() {
    if (!game) return;
    const elapsedSec = Math.max(0.1, (performance.now() - game.startTime) / 1000);
    const totalKeys = game.correctKeys + game.missKeys;
    const acc = totalKeys === 0 ? 100 : Math.round((game.correctKeys / totalKeys) * 100);
    const speed = (game.correctKeys / elapsedSec).toFixed(1);

    if (game.isTimeAttack) {
      const rem = Math.max(0, (game.timeLimitMs - (performance.now() - game.startTime)) / 1000);
      els.hudProgressLabel.textContent = "残り時間";
      els.hudProgress.textContent = `${rem.toFixed(1)}秒`;
      els.progressBar.style.width = `${Math.min(100, (rem / 60) * 100)}%`;
    } else {
      const currentNum = Math.min(game.queueIdx + 1, game.queue.length);
      els.hudProgressLabel.textContent = "問題";
      els.hudProgress.textContent = `${currentNum} / ${game.queue.length}`;
      els.progressBar.style.width = `${(game.queueIdx / game.queue.length) * 100}%`;
    }

    els.hudScore.textContent = String(game.score);
    els.hudCombo.textContent = String(game.combo);
    els.hudAccuracy.textContent = `${acc}%`;
    els.hudSpeed.textContent = `${speed} 打/秒`;
  }

  function triggerShake() {
    els.stageCard.classList.remove("shake");
    void els.stageCard.offsetWidth;
    els.stageCard.classList.add("shake");
  }

  function triggerFlashSuccess() {
    els.stageCard.classList.remove("flash-success");
    void els.stageCard.offsetWidth;
    els.stageCard.classList.add("flash-success");
    setTimeout(() => els.stageCard.classList.remove("flash-success"), 180);
  }

  function completeCurrentQuestion(skipped = false) {
    const q = getCurrentQuestion();
    const hadMiss = skipped || game.currentMisses > 0 || game.hintUsed;

    game.history.push({
      question: q,
      misses: game.currentMisses,
      skipped,
      hintUsed: game.hintUsed
    });

    const weakSet = new Set(loadWeakKeys());
    if (hadMiss) {
      weakSet.add(q.weakKey);
    } else if (settings.theme === "weak") {
      weakSet.delete(q.weakKey);
    }
    saveWeakKeys(Array.from(weakSet));

    if (!skipped) {
      const bonus = Math.max(20, 100 - game.currentMisses * 15) + Math.min(game.combo, 50);
      game.score += bonus;
      playClearSound();
      triggerFlashSuccess();
    } else {
      game.combo = 0;
      playMissSound();
    }

    els.memoText.textContent = `${q.resultTitle}：${q.memo}`;

    game.queueIdx += 1;
    loadNextQuestion();
  }

  function handleTypingKey(e) {
    if (!screens.play.classList.contains("active") || !game) return;
    if (!els.catalogModal.classList.contains("hidden")) return;

    if (e.key === "Escape") {
      e.preventDefault();
      stopTimer();
      game = null;
      showScreen("setup");
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      completeCurrentQuestion(true);
      return;
    }

    if (e.key === "Enter") {
      if (settings.studyMode === "memory" && !game.hintUsed) {
        e.preventDefault();
        revealHint();
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.isComposing || e.key === "Process") {
      els.inputHintMsg.textContent = "⚠️ 日本語入力（IME）がONです。半角英数に切り替えてください！";
      els.inputHintMsg.style.color = "#fbbf24";
      return;
    }

    const q = getCurrentQuestion();
    const allowSpaceOrFormula = q.isFormulaInput || settings.lang === "en";

    if (e.key === " " && !allowSpaceOrFormula) {
      if (settings.studyMode === "memory" && !game.hintUsed) {
        e.preventDefault();
        revealHint();
      }
      return;
    }

    if (e.key.length !== 1) return;
    const validPattern = allowSpaceOrFormula ? /^[a-zA-Z0-9()+\-\[\] ]$/ : /^[a-zA-Z\-]$/;
    if (!validPattern.test(e.key)) return;

    e.preventDefault();
    els.inputHintMsg.textContent = "キーボードでそのままタイプしてください（半角英数入力）";
    els.inputHintMsg.style.color = "";

    const res = game.matcher.input(e.key);
    if (res.accepted) {
      game.correctKeys += 1;
      game.combo += 1;
      if (game.combo > game.maxCombo) game.maxCombo = game.combo;
      game.score += 10 + Math.floor(game.combo / 5);
      playHitSound();
      renderTypingDisplay();
      updateHud();

      if (res.completed) {
        completeCurrentQuestion(false);
      }
    } else {
      game.missKeys += 1;
      game.currentMisses += 1;
      game.combo = 0;
      playMissSound();
      triggerShake();
      updateHud();
    }
  }

  function revealHint() {
    if (!game) return;
    game.hintUsed = true;
    renderQuestion();
  }

  function finishGame() {
    stopTimer();
    if (!game) return;

    const elapsedSec = Math.max(0.1, (performance.now() - game.startTime) / 1000);
    const totalKeys = game.correctKeys + game.missKeys;
    const acc = totalKeys === 0 ? 100 : Math.round((game.correctKeys / totalKeys) * 100);
    const speed = (game.correctKeys / elapsedSec).toFixed(1);

    let rank = "C";
    if (acc >= 96 && Number(speed) >= 3.5 && game.history.length > 0) rank = "S";
    else if (acc >= 90 && Number(speed) >= 2.5 && game.history.length > 0) rank = "A";
    else if (acc >= 75 && game.history.length > 0) rank = "B";

    const themeNames = {
      elements: "元素記号",
      formula: "化学式",
      ion: "イオン",
      flame: "炎色反応",
      weak: "苦手復習"
    };

    els.resultRank.textContent = rank;
    els.resultSummaryText.textContent = `${game.history.length}問クリア（${themeNames[settings.theme]} / ${settings.studyMode === "memory" ? "暗記テスト" : "練習モード"}）`;
    els.resScore.textContent = String(game.score);
    els.resSpeed.textContent = `${speed} 打/秒`;
    els.resAccuracy.textContent = `${acc}%`;
    els.resMaxCombo.textContent = String(game.maxCombo);
    els.resTime.textContent = `${elapsedSec.toFixed(1)}秒`;

    lastSessionMissedItems = game.history
      .filter((h) => h.misses > 0 || h.skipped || h.hintUsed)
      .map((h) => h.question);

    els.btnRetryWeak.classList.toggle("hidden", lastSessionMissedItems.length === 0);

    els.resultList.innerHTML = "";
    if (game.history.length === 0) {
      els.resultList.innerHTML = `<p style="color: var(--muted);">解答済みの問題はありませんでした。</p>`;
    } else {
      for (const item of game.history) {
        const q = item.question;
        const hasIssue = item.misses > 0 || item.skipped || item.hintUsed;
        const row = document.createElement("div");
        row.className = `result-row${hasIssue ? " has-miss" : ""}`;

        let badgeText = "ノーミス";
        if (item.skipped) badgeText = "スキップ";
        else if (item.misses > 0) badgeText = `ミス ${item.misses}`;
        else if (item.hintUsed) badgeText = "ヒント使用";

        row.innerHTML = `
          <div class="sym">${q.resultLeftHtml}</div>
          <div>
            <strong>${q.resultTitle}</strong>
            <div style="font-size:0.76rem;color:var(--muted);">${q.resultSub}</div>
          </div>
          <div class="memo-col">${q.memo}</div>
          <div><span class="miss-pill ${hasIssue ? "miss" : "ok"}">${badgeText}</span></div>
        `;
        els.resultList.appendChild(row);
      }
    }

    playFinishSound();
    const prevCustomItems = game.customItems;
    game = { customItems: prevCustomItems };
    showScreen("result");
  }

  // ===== 収録データ一覧モーダル =====
  function renderCatalog() {
    const q = els.catalogSearch.value.trim().toLowerCase();
    const onlyImportant = els.catalogOnlyImportant.checked;
    els.catalogImportantWrap.classList.toggle("hidden", activeCatalogTab !== "elements");
    els.catalogGrid.innerHTML = "";

    if (activeCatalogTab === "elements") {
      const filtered = ELEMENTS.filter((el) => {
        if (onlyImportant && !el.important) return false;
        if (!q) return true;
        return (
          el.symbol.toLowerCase().includes(q) ||
          el.name.toLowerCase().includes(q) ||
          el.reading.includes(q) ||
          el.en.toLowerCase().includes(q) ||
          el.memo.toLowerCase().includes(q) ||
          String(el.number) === q
        );
      });
      for (const el of filtered) {
        const card = document.createElement("div");
        card.className = "catalog-item";
        card.innerHTML = `
          <div class="catalog-item-top">
            <span class="catalog-item-sym">${el.symbol}</span>
            <span class="catalog-item-num">#${el.number} ${el.categoryLabel}</span>
          </div>
          <div class="catalog-item-name">${el.name}（${el.reading}）</div>
          <div class="catalog-item-sub">${el.en}</div>
          <div class="catalog-item-memo">${el.memo}</div>
        `;
        els.catalogGrid.appendChild(card);
      }
    } else if (activeCatalogTab === "formula") {
      const filtered = FORMULAS.filter((fm) => {
        if (!q) return true;
        return (
          fm.formula.toLowerCase().includes(q) ||
          fm.name.toLowerCase().includes(q) ||
          fm.reading.includes(q) ||
          fm.en.toLowerCase().includes(q) ||
          fm.memo.toLowerCase().includes(q)
        );
      });
      for (const fm of filtered) {
        const card = document.createElement("div");
        card.className = "catalog-item";
        card.innerHTML = `
          <div class="catalog-item-top">
            <span class="catalog-item-sym">${fm.formulaHtml}</span>
            <span class="catalog-item-num">${fm.categoryLabel}</span>
          </div>
          <div class="catalog-item-name">${fm.name}（${fm.reading}）</div>
          <div class="catalog-item-sub">${fm.en} / 入力: ${fm.formula}</div>
          <div class="catalog-item-memo">${fm.memo}</div>
        `;
        els.catalogGrid.appendChild(card);
      }
    } else if (activeCatalogTab === "ion") {
      const filtered = IONS.filter((io) => {
        if (!q) return true;
        return (
          io.formula.toLowerCase().includes(q) ||
          io.name.toLowerCase().includes(q) ||
          io.reading.includes(q) ||
          io.en.toLowerCase().includes(q) ||
          io.memo.toLowerCase().includes(q)
        );
      });
      for (const io of filtered) {
        const card = document.createElement("div");
        card.className = "catalog-item";
        card.innerHTML = `
          <div class="catalog-item-top">
            <span class="catalog-item-sym">${io.formulaHtml}</span>
            <span class="catalog-item-num">${io.categoryLabel}</span>
          </div>
          <div class="catalog-item-name">${io.name}（${io.reading}）</div>
          <div class="catalog-item-sub">${io.en} / 入力: ${io.formula}</div>
          <div class="catalog-item-memo">${io.memo}</div>
        `;
        els.catalogGrid.appendChild(card);
      }
    } else if (activeCatalogTab === "flame") {
      const filtered = FLAMES.filter((fl) => {
        if (!q) return true;
        return (
          fl.symbol.toLowerCase().includes(q) ||
          fl.name.toLowerCase().includes(q) ||
          fl.colorName.includes(q) ||
          fl.memo.toLowerCase().includes(q)
        );
      });
      for (const fl of filtered) {
        const card = document.createElement("div");
        card.className = "catalog-item";
        card.innerHTML = `
          <div class="catalog-item-top">
            <span class="catalog-item-sym">${fl.symbol}（${fl.name}）</span>
            <span class="catalog-item-num" style="color:${fl.hex};font-weight:700;">● ${fl.colorName}</span>
          </div>
          <div class="catalog-item-name">${fl.colorName}（${fl.colorReadings.join(" / ")}）</div>
          <div class="catalog-item-sub">${fl.en} / ${fl.colorEn.join(" / ")}</div>
          <div class="catalog-item-memo">${fl.memo}</div>
        `;
        els.catalogGrid.appendChild(card);
      }
    }
  }

  function openCatalog() {
    renderCatalog();
    els.catalogModal.classList.remove("hidden");
    els.catalogSearch.focus();
  }

  function closeCatalog() {
    els.catalogModal.classList.add("hidden");
  }

  els.catalogTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    activeCatalogTab = btn.dataset.tab;
    els.catalogTabs.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === activeCatalogTab);
    });
    renderCatalog();
  });

  // ===== イベント登録 =====
  els.btnStart.addEventListener("click", () => startGame());
  els.btnQuit.addEventListener("click", () => {
    stopTimer();
    game = null;
    showScreen("setup");
  });
  els.btnHint.addEventListener("click", revealHint);
  els.btnSkip.addEventListener("click", () => completeCurrentQuestion(true));

  els.btnRetry.addEventListener("click", () => {
    startGame(game && game.customItems ? game.customItems : null);
  });
  els.btnRetryWeak.addEventListener("click", () => {
    if (lastSessionMissedItems.length > 0) {
      startGame(lastSessionMissedItems.slice());
    }
  });
  els.btnBackSetup.addEventListener("click", () => {
    game = null;
    showScreen("setup");
  });

  els.btnCatalog.addEventListener("click", openCatalog);
  els.btnCloseCatalog.addEventListener("click", closeCatalog);
  els.catalogBackdrop.addEventListener("click", closeCatalog);
  els.catalogSearch.addEventListener("input", renderCatalog);
  els.catalogOnlyImportant.addEventListener("change", renderCatalog);

  window.addEventListener("keydown", (e) => {
    if (!els.catalogModal.classList.contains("hidden")) {
      if (e.key === "Escape") closeCatalog();
      return;
    }
    if (screens.setup.classList.contains("active") && e.key === "Enter") {
      e.preventDefault();
      startGame();
      return;
    }
    handleTypingKey(e);
  });

  // 初期化
  renderSubcourses();
  updateWeakOptionUI();
})();
