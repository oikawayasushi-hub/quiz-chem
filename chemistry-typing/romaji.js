// 日本語かな → ローマ字タイピング判定エンジン（NFAベース）& 英語タイピング対応

(function (global) {
  const DIGRAPHS = {
    "きゃ": ["kya"], "きゅ": ["kyu"], "きょ": ["kyo"],
    "ぎゃ": ["gya"], "ぎゅ": ["gyu"], "ぎょ": ["gyo"],
    "しゃ": ["sha", "sya"], "しゅ": ["shu", "syu"], "しょ": ["sho", "syo"], "しぇ": ["she", "sye"],
    "じゃ": ["ja", "zya", "jya"], "じゅ": ["ju", "zyu", "jyu"], "じょ": ["jo", "zyo", "jyo"], "じぇ": ["je", "zye", "jye"],
    "ちゃ": ["cha", "tya", "cya"], "ちゅ": ["chu", "tyu", "cyu"], "ちょ": ["cho", "tyo", "cyo"], "ちぇ": ["che", "tye", "cye"],
    "ぢゃ": ["dya"], "ぢゅ": ["dyu"], "ぢょ": ["dyo"],
    "にゃ": ["nya"], "にゅ": ["nyu"], "にょ": ["nyo"],
    "ひゃ": ["hya"], "ひゅ": ["hyu"], "ひょ": ["hyo"],
    "びゃ": ["bya"], "びゅ": ["byu"], "びょ": ["byo"],
    "ぴゃ": ["pya"], "ぴゅ": ["pyu"], "ぴょ": ["pyo"],
    "みゃ": ["mya"], "みゅ": ["myu"], "みょ": ["myo"],
    "りゃ": ["rya"], "りゅ": ["ryu"], "りょ": ["ryo"],
    "ふぁ": ["fa", "fua", "hua"], "ふぃ": ["fi", "fui", "hui"], "ふぇ": ["fe", "fue", "hue"], "ふぉ": ["fo", "fuo", "huo"],
    "ふゅ": ["fyu"],
    "てぃ": ["thi", "ti"], "でぃ": ["dhi", "di"],
    "とぅ": ["twu"], "どぅ": ["dwu"],
    "うぃ": ["wi", "whi"], "うぇ": ["we", "whe"], "うぉ": ["wo", "who"],
    "ゔぁ": ["va"], "ゔぃ": ["vi"], "ゔぇ": ["ve"], "ゔぉ": ["vo"],
    "つぁ": ["tsa"], "つぃ": ["tsi"], "つぇ": ["tse"], "つぉ": ["tso"]
  };

  const MONOGRAPHS = {
    "あ": ["a"], "い": ["i"], "う": ["u", "wu"], "え": ["e"], "お": ["o"],
    "か": ["ka", "ca"], "き": ["ki"], "く": ["ku", "cu", "qu"], "け": ["ke"], "こ": ["ko", "co"],
    "さ": ["sa"], "し": ["shi", "si", "ci"], "す": ["su"], "せ": ["se", "ce"], "そ": ["so"],
    "た": ["ta"], "ち": ["chi", "ti"], "つ": ["tsu", "tu"], "て": ["te"], "と": ["to"],
    "な": ["na"], "に": ["ni"], "ぬ": ["nu"], "ね": ["ne"], "の": ["no"],
    "は": ["ha"], "ひ": ["hi"], "ふ": ["fu", "hu"], "へ": ["he"], "ほ": ["ho"],
    "ま": ["ma"], "み": ["mi"], "む": ["mu"], "め": ["me"], "も": ["mo"],
    "や": ["ya"], "ゆ": ["yu"], "よ": ["yo"],
    "ら": ["ra"], "り": ["ri"], "る": ["ru"], "れ": ["re"], "ろ": ["ro"],
    "わ": ["wa"], "を": ["wo"],
    "が": ["ga"], "ぎ": ["gi"], "ぐ": ["gu"], "げ": ["ge"], "ご": ["go"],
    "ざ": ["za"], "じ": ["ji", "zi"], "ず": ["zu"], "ぜ": ["ze"], "ぞ": ["zo"],
    "だ": ["da"], "ぢ": ["di"], "づ": ["du"], "で": ["de"], "ど": ["do"],
    "ば": ["ba"], "び": ["bi"], "ぶ": ["bu"], "べ": ["be"], "ぼ": ["bo"],
    "ぱ": ["pa"], "ぴ": ["pi"], "ぷ": ["pu"], "ぺ": ["pe"], "ぽ": ["po"],
    "ゔ": ["vu"],
    "ぁ": ["xa", "la"], "ぃ": ["xi", "li"], "ぅ": ["xu", "lu"], "ぇ": ["xe", "le"], "ぉ": ["xo", "lo"],
    "ゃ": ["xya", "lya"], "ゅ": ["xyu", "lyu"], "ょ": ["xyo", "lyo"],
    "っ": ["xtu", "xtsu", "ltu", "ltsu"],
    "ー": ["-"]
  };

  const N_BLOCKING_NEXT = "あいうえおなにぬねのやゆよゃゅょんー";
  const VOWELS_AND_N = new Set(["a", "i", "u", "e", "o", "n", "-"]);

  function getTransitions(kana, idx) {
    const transitions = [];
    if (idx >= kana.length) return transitions;

    const ch = kana[idx];

    // 「ん」の特別処理
    if (ch === "ん") {
      const next = kana[idx + 1];
      if (next && !N_BLOCKING_NEXT.includes(next)) {
        transitions.push({ romaji: "n", advance: 1 });
      }
      transitions.push({ romaji: "nn", advance: 1 });
      transitions.push({ romaji: "xn", advance: 1 });
      return transitions;
    }

    // 「っ」の特別処理（次の子音を重ねる＋単体入力）
    if (ch === "っ") {
      if (idx + 1 < kana.length) {
        const nextTrans = getBaseTransitions(kana, idx + 1);
        for (const nt of nextTrans) {
          const firstChar = nt.romaji[0];
          if (!VOWELS_AND_N.has(firstChar)) {
            transitions.push({
              romaji: firstChar + nt.romaji,
              advance: 1 + nt.advance
            });
          }
        }
      }
      for (const r of MONOGRAPHS["っ"]) {
        transitions.push({ romaji: r, advance: 1 });
      }
      return transitions;
    }

    return getBaseTransitions(kana, idx);
  }

  function getBaseTransitions(kana, idx) {
    const transitions = [];
    if (idx + 1 < kana.length) {
      const di = kana.slice(idx, idx + 2);
      if (DIGRAPHS[di]) {
        for (const r of DIGRAPHS[di]) {
          transitions.push({ romaji: r, advance: 2 });
        }
      }
    }
    const ch = kana[idx];
    if (MONOGRAPHS[ch]) {
      for (const r of MONOGRAPHS[ch]) {
        transitions.push({ romaji: r, advance: 1 });
      }
    }
    return transitions;
  }

  function buildCanonicalRemaining(kana, idx) {
    let out = "";
    let i = idx;
    while (i < kana.length) {
      const trans = getTransitions(kana, i);
      if (trans.length === 0) {
        i += 1;
        continue;
      }
      out += trans[0].romaji;
      i += trans[0].advance;
    }
    return out;
  }

  class RomajiMatcher {
    constructor(kana) {
      this.kana = kana;
      this.typed = "";
      // 状態: { idx: number, buffer: string, target: string, advance: number }
      // target === "" の状態は idx の先頭（まだ現在トークンを打ち始めていない）を表す
      this.states = [{ idx: 0, buffer: "", target: "", advance: 0 }];
    }

    isComplete() {
      return this.states.some((s) => s.idx >= this.kana.length && s.buffer === "");
    }

    input(rawKey) {
      if (this.isComplete()) return { accepted: false, completed: true };
      const key = rawKey.toLowerCase();
      if (key.length !== 1) return { accepted: false, completed: false };

      const nextStates = [];
      const seen = new Set();

      const addState = (s) => {
        const k = `${s.idx}|${s.buffer}|${s.target}|${s.advance}`;
        if (!seen.has(k)) {
          seen.add(k);
          nextStates.push(s);
        }
      };

      for (const st of this.states) {
        if (st.idx >= this.kana.length) continue;

        if (st.buffer === "") {
          const trans = getTransitions(this.kana, st.idx);
          for (const t of trans) {
            if (t.romaji.startsWith(key)) {
              if (t.romaji.length === 1) {
                addState({ idx: st.idx + t.advance, buffer: "", target: "", advance: 0 });
              } else {
                addState({ idx: st.idx, buffer: key, target: t.romaji, advance: t.advance });
              }
            }
          }
        } else {
          const nextBuf = st.buffer + key;
          if (st.target.startsWith(nextBuf)) {
            if (nextBuf.length === st.target.length) {
              addState({ idx: st.idx + st.advance, buffer: "", target: "", advance: 0 });
            } else {
              addState({ idx: st.idx, buffer: nextBuf, target: st.target, advance: st.advance });
            }
          }
        }
      }

      if (nextStates.length === 0) {
        return { accepted: false, completed: false };
      }

      this.states = nextStates;
      this.typed += key;
      return { accepted: true, completed: this.isComplete() };
    }

    getDisplay() {
      if (this.isComplete()) {
        return { typed: this.typed, remaining: "", kanaDone: this.kana.length };
      }
      // 最も進んでいる状態（または現在トークンが確定しやすい状態）を代表表示に使う
      let best = this.states[0];
      let bestScore = -1;
      for (const st of this.states) {
        const remCurrent = st.target ? st.target.slice(st.buffer.length) : "";
        const remRest = buildCanonicalRemaining(
          this.kana,
          st.target ? st.idx + st.advance : st.idx
        );
        const totalRemLen = remCurrent.length + remRest.length;
        const score = st.idx * 1000 - totalRemLen;
        if (score > bestScore) {
          bestScore = score;
          best = st;
        }
      }
      const remCurrent = best.target ? best.target.slice(best.buffer.length) : "";
      const remRest = buildCanonicalRemaining(
        this.kana,
        best.target ? best.idx + best.advance : best.idx
      );
      return {
        typed: this.typed,
        remaining: remCurrent + remRest,
        kanaDone: best.idx
      };
    }
  }

  class EnglishMatcher {
    constructor(word) {
      this.word = word;
      this.lower = word.toLowerCase();
      this.index = 0;
    }

    isComplete() {
      return this.index >= this.word.length;
    }

    input(rawKey) {
      if (this.isComplete()) return { accepted: false, completed: true };
      const key = rawKey.toLowerCase();
      if (key.length !== 1) return { accepted: false, completed: false };
      if (this.lower[this.index] === key) {
        this.index += 1;
        return { accepted: true, completed: this.isComplete() };
      }
      return { accepted: false, completed: false };
    }

    getDisplay() {
      return {
        typed: this.word.slice(0, this.index),
        remaining: this.word.slice(this.index),
        kanaDone: this.index
      };
    }
  }

  class MultiRomajiMatcher {
    constructor(kanaList) {
      const list = Array.isArray(kanaList) ? kanaList : [kanaList];
      this.matchers = list.map((k) => new RomajiMatcher(k));
    }

    isComplete() {
      return this.matchers.some((m) => m.isComplete());
    }

    input(rawKey) {
      if (this.isComplete()) return { accepted: false, completed: true };
      const alive = [];
      for (const m of this.matchers) {
        const res = m.input(rawKey);
        if (res.accepted) {
          alive.push(m);
        }
      }
      if (alive.length === 0) {
        return { accepted: false, completed: false };
      }
      this.matchers = alive;
      return { accepted: true, completed: this.isComplete() };
    }

    getDisplay() {
      const completed = this.matchers.find((m) => m.isComplete());
      if (completed) return completed.getDisplay();
      return this.matchers[0].getDisplay();
    }
  }

  class MultiEnglishMatcher {
    constructor(wordList) {
      const list = Array.isArray(wordList) ? wordList : [wordList];
      this.matchers = list.map((w) => new EnglishMatcher(w));
    }

    isComplete() {
      return this.matchers.some((m) => m.isComplete());
    }

    input(rawKey) {
      if (this.isComplete()) return { accepted: false, completed: true };
      const alive = [];
      for (const m of this.matchers) {
        const res = m.input(rawKey);
        if (res.accepted) {
          alive.push(m);
        }
      }
      if (alive.length === 0) {
        return { accepted: false, completed: false };
      }
      this.matchers = alive;
      return { accepted: true, completed: this.isComplete() };
    }

    getDisplay() {
      const completed = this.matchers.find((m) => m.isComplete());
      if (completed) return completed.getDisplay();
      return this.matchers[0].getDisplay();
    }
  }

  global.TypingEngine = {
    RomajiMatcher,
    EnglishMatcher,
    MultiRomajiMatcher,
    MultiEnglishMatcher
  };
})(window);
