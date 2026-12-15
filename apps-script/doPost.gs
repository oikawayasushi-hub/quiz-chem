/**
 * 小テスト結果 受信用 Apps Script (doPost)
 *
 * LockService により書き込みを直列化し、クラス全員が同時に送信しても
 * 行の上書き・取りこぼしが起きないようにしている。
 *
 * 【設置方法】
 * 1. 記録先スプレッドシートを開く → 拡張機能 → Apps Script
 * 2. 既存の doPost 関数をこのファイルの内容で置き換える
 * 3. 「デプロイ」→「デプロイを管理」→ 鉛筆アイコン →
 *    バージョン「新バージョン」を選んで「デプロイ」
 *    ※「新しいデプロイ」で作り直すとURLが変わり、全HTMLの
 *      SUBMIT_URL を差し替える必要が出るので注意
 */

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    // 先客の書き込みが終わるまで最大30秒待つ(通常は一瞬で取得できる)
    lock.waitLock(30000);

    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("Responses") || ss.insertSheet("Responses");

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["受信日時", "学籍番号", "クイズ名", "得点", "問題数", "合否", "誤答した問題", "クラス", "補足"]);
    } else if (sheet.getRange(1, 9).getValue() === "") {
      // 既存のシートに「補足」列（定着度・ドリルのタイム）の見出しを追加
      sheet.getRange(1, 9).setValue("補足");
    }

    const studentId = String(data.studentId);
    const className = studentId.substring(1, 2);

    sheet.appendRow([
      new Date(),
      studentId,
      data.quizName,
      data.score,
      data.total,
      data.passed,
      (data.missed || []).join(" / "),
      className,
      data.note || ""   // 例: 定着★14/24（K1:2 K2:1 …）／ タイム 52.3 秒
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);

  } finally {
    lock.releaseLock();
  }
}

/**
 * 取り組み状況の読み取りAPI (取り組み状況.html から使用)
 *
 * GET ?studentId=1104 に対して、その生徒のクイズごとの合否と挑戦回数を返す。
 * プライバシー配慮のため、得点・日時などの詳細は返さない。
 * 例: {"ok":true,"quizzes":{"113 元素記号と元素名（原子番号1〜20）":{"passed":true,"attempts":3}}}
 */
function doGet(e) {
  const studentId = String((e.parameter && e.parameter.studentId) || '').trim();
  if (!/^(20(0[0-9]|10)|1[1-6](0[1-9]|[1-3][0-9]|40))$/.test(studentId)) {
    return jsonOut_({ ok: false, error: 'invalid studentId' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Responses');
  const quizzes = {};

  if (sheet && sheet.getLastRow() >= 2) {
    // 列: 受信日時, 学籍番号, クイズ名, 得点, 問題数, 合否, ...
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
    rows.forEach(function (row) {
      if (String(row[1]) !== studentId) return;
      const name = String(row[2]);
      const passed = String(row[5]) === '合格';
      if (!quizzes[name]) quizzes[name] = { passed: false, attempts: 0 };
      quizzes[name].attempts++;
      if (passed) quizzes[name].passed = true;
    });
  }

  return jsonOut_({ ok: true, quizzes: quizzes });
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * 冬休み課題（214 係数・量的関係）の実施状況を一覧にする（先生用）
 *
 * 【使い方】Apps Script の画面で関数「summarize214Homework」を選んで ▶実行。
 *   「冬休み課題214」シートが作られ（あれば作り直し）、1年生全員分が
 *   学籍番号順に並ぶ。どちらにも記録がない生徒は「未着手」と表示される。
 *   ※ Responses に一度でも何かのクイズを送った生徒が対象（名簿は使わない）
 *   ※ 実行するだけなので、デプロイのし直しは不要
 *   毎朝自動で更新したいときは、トリガー（時計アイコン）で
 *   この関数を「日付ベースのタイマー」に設定する。
 */
function summarize214Homework() {
  const TASKS = [
    { name: '214 化学反応式の係数の決め方（練習）', label: '係数' },
    { name: '214 化学反応の量的関係（ステップ練習）', label: '量的関係' }
  ];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const src = ss.getSheetByName('Responses');
  if (!src || src.getLastRow() < 2) return;

  // 列: 受信日時, 学籍番号, クイズ名, 得点, 問題数, 合否, 誤答, クラス, 補足
  const rows = src.getRange(2, 1, src.getLastRow() - 1, 9).getValues();
  const students = {};   // sid -> { 係数: {...}, 量的関係: {...} }
  rows.forEach(function (r) {
    const sid = String(r[1]);
    if (!/^1[1-6](0[1-9]|[1-3][0-9]|40)$/.test(sid)) return;   // 1年生のみ
    if (!students[sid]) students[sid] = {};
    TASKS.forEach(function (t) {
      if (String(r[2]) !== t.name) return;
      const cur = students[sid][t.label];
      // 最新の記録を採用（合格は一度でも合格なら合格のまま）
      if (!cur || r[0] >= cur.date) {
        students[sid][t.label] = {
          date: r[0], score: r[3], total: r[4], note: r[8],
          passed: (cur && cur.passed) || String(r[5]) === '合格'
        };
      } else if (String(r[5]) === '合格') {
        cur.passed = true;
      }
    });
  });

  const head = ['学籍番号', '組', '状況'];
  TASKS.forEach(function (t) { head.push(t.label + '：達成', t.label + '：進み', t.label + '：詳細', t.label + '：最終記録'); });
  const out = [head];
  Object.keys(students).sort().forEach(function (sid) {
    const s = students[sid];
    const nDone = TASKS.filter(function (t) { return s[t.label] && s[t.label].passed; }).length;
    const nAny = TASKS.filter(function (t) { return s[t.label]; }).length;
    const row = [sid, Number(sid.substring(1, 2)),
      nDone === TASKS.length ? '完了' : nAny ? '取り組み中' : '未着手'];
    TASKS.forEach(function (t) {
      const v = s[t.label];
      if (v) row.push(v.passed ? '✅' : '', v.score + ' / ' + v.total, v.note, v.date);
      else row.push('', '', '', '');
    });
    out.push(row);
  });

  let sh = ss.getSheetByName('冬休み課題214');
  if (sh) sh.clear(); else sh = ss.insertSheet('冬休み課題214');
  sh.getRange(1, 1, out.length, head.length).setValues(out);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#eef2f7');
  if (out.length > 1) {
    sh.getRange(2, 7, out.length - 1, 1).setNumberFormat('m/d H:mm');
    sh.getRange(2, 11, out.length - 1, 1).setNumberFormat('m/d H:mm');
    // 状況の色分け
    const rules = [
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('完了').setBackground('#d9f2e3')
        .setRanges([sh.getRange(2, 3, out.length - 1, 1)]).build(),
      SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('未着手').setBackground('#fde2e1')
        .setRanges([sh.getRange(2, 3, out.length - 1, 1)]).build()
    ];
    sh.setConditionalFormatRules(rules);
  }
  sh.autoResizeColumns(1, head.length);
}
