"use strict";

/* ---------- 曲データ ----------
   音は音階の番号で書きます。1=ド 2=レ 3=ミ 4=ファ 5=ソ 6=ラ 7=シ 8=高いド
   [音, 長さ（拍）]、和音は [[音, 音], 長さ]、休符は [0, 長さ]          */
const SONGS = [
  {
    id: "kirakira",
    title: "きらきら星",
    note: "みんな知っている曲。まずはこれから。",
    bpm: 96,
    notes: [
      [1,1],[1,1],[5,1],[5,1],[6,1],[6,1],[5,2],
      [4,1],[4,1],[3,1],[3,1],[2,1],[2,1],[1,2],
      [5,1],[5,1],[4,1],[4,1],[3,1],[3,1],[2,2],
      [5,1],[5,1],[4,1],[4,1],[3,1],[3,1],[2,2],
      [1,1],[1,1],[5,1],[5,1],[6,1],[6,1],[5,2],
      [4,1],[4,1],[3,1],[3,1],[2,1],[2,1],[1,2],
    ],
  },
  {
    id: "kaeru",
    title: "かえるの合唱",
    note: "音が順番に並ぶので、待ち時間が読みやすい曲。",
    bpm: 104,
    notes: [
      [1,1],[2,1],[3,1],[4,1],[5,1],[4,1],[3,1],[2,1],
      [1,1],[3,1],[4,1],[5,1],[6,1],[5,1],[4,1],[3,1],
      [1,1],[0,1],[1,1],[0,1],[1,1],[0,1],[1,1],[0,1],
      [1,1],[1,1],[2,1],[2,1],[3,1],[3,1],[4,1],[4,1],
      [5,1],[4,1],[3,1],[2,1],[1,3],[0,1],
    ],
  },
  {
    id: "mary",
    title: "メリーさんのひつじ",
    note: "短くて覚えやすい。少人数でも遊べます。",
    bpm: 100,
    notes: [
      [3,1],[2,1],[1,1],[2,1],[3,1],[3,1],[3,2],
      [2,1],[2,1],[2,2],[3,1],[5,1],[5,2],
      [3,1],[2,1],[1,1],[2,1],[3,1],[3,1],[3,1],[3,1],
      [2,1],[2,1],[3,1],[2,1],[1,3],[0,1],
    ],
  },
  {
    id: "katayori",
    title: "偏りソング（自作）",
    note: "ドの担当は大忙し。ほかの人は、来る一音に緊張します。",
    bpm: 112,
    notes: [
      [1,1],[1,1],[1,1],[1,1],[1,1],[1,1],[5,2],
      [1,1],[1,1],[1,1],[1,1],[3,1],[3,1],[2,2],
      [1,1],[1,1],[1,1],[1,1],[1,1],[1,1],[6,2],
      [5,1],[5,1],[4,1],[4,1],[3,1],[2,1],[1,2],
      [1,1],[1,1],[1,1],[1,1],[8,2],[5,2],
      [1,1],[1,1],[1,1],[1,1],[3,1],[2,1],[1,2],
    ],
  },
  {
    id: "waon",
    title: "和音ソング（自作）",
    note: "二人で同時に鳴らす和音が続きます。息を合わせて。",
    bpm: 88,
    notes: [
      [[1,3],1],[[1,3],1],[[4,6],1],[[4,6],1],[[5,7],1],[[5,7],1],[[1,3],2],
      [[2,4],1],[[2,4],1],[[5,7],1],[[5,7],1],[[1,3],2],[0,1],
      [[6,8],1],[[6,8],1],[[4,6],1],[[4,6],1],[[5,7],1],[[5,7],1],[[1,3],2],
      [[4,6],1],[[5,7],1],[[1,3],3],[0,1],
    ],
  },
];

/* ドレミ…の周波数（C4 から） */
const FREQ = { 1: 261.63, 2: 293.66, 3: 329.63, 4: 349.23, 5: 392.0, 6: 440.0, 7: 493.88, 8: 523.25 };
const PLAYER_COLORS = ["#c0392b", "#2471a3", "#1e8449", "#b7950b", "#7a2e6d", "#ca6f1e", "#148f77", "#616a6b"];

/* ---------- 状態 ---------- */
const state = {
  playerCount: 4,
  song: SONGS[0],
  players: [],        // { pitches: [degree, ...] }
  events: [],         // { beat, degree, owners: [playerIndex], done, judged }
  totalBeats: 0,
  phase: "setup",     // setup | listen | practice | performance | result
  practiceGroup: 0,
  perfStart: 0,
  timer: null,
  stats: { onTime: 0, late: 0, early: 0, missed: 0 },
};

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 音 ---------- */
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
function ringBell(degree, when = 0) {
  const ctx = ensureAudio();
  const t = ctx.currentTime + when;
  const base = FREQ[degree];
  if (!base) return;
  // ハンドベルらしい倍音の重なり。高い倍音ほど早く消えます。
  const partials = [
    [1.0, 0.55, 2.4],
    [2.02, 0.28, 1.6],
    [2.74, 0.16, 1.0],
    [3.76, 0.09, 0.6],
    [5.4, 0.05, 0.35],
  ];
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  for (const [ratio, gain, decay] of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = base * ratio;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }
}
function speak(text) {
  try {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 1.15;
    speechSynthesis.speak(u);
  } catch (_) { /* 声が出なくても画面表示で進めます */ }
}

/* ---------- 割り当て ---------- */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function assignPitches() {
  // 一人一音に固定します。人数が音程数より少ないときは、出現回数の多い音から
  // 優先して配り、配り切れない音は自動で鳴ります。人数が多いときは、
  // 同じ音を複数人で担当します（出現回数の多い音から重ねます）。
  const counts = new Map();
  for (const [pitch] of state.song.notes) {
    const degrees = Array.isArray(pitch) ? pitch : pitch > 0 ? [pitch] : [];
    degrees.forEach((p) => counts.set(p, (counts.get(p) || 0) + 1));
  }
  // 同じ出現回数の音は、毎回違う配り方になるよう先に混ぜておきます。
  const byFrequency = shuffle([...counts.keys()])
    .sort((a, b) => counts.get(b) - counts.get(a));
  const assignment = Array.from(
    { length: state.playerCount },
    (_, i) => byFrequency[i % byFrequency.length]
  );
  state.players = shuffle(assignment).map((pitch) => ({ pitches: [pitch] }));
}
function buildEvents() {
  state.events = [];
  let beat = 0;
  for (const [pitch, len] of state.song.notes) {
    const degrees = Array.isArray(pitch) ? pitch : pitch > 0 ? [pitch] : [];
    for (const degree of degrees) {
      const owners = state.players
        .map((p, i) => (p.pitches.includes(degree) ? i : -1))
        .filter((i) => i >= 0);
      state.events.push({ beat, degree, owners, done: false, judged: null });
    }
    beat += len;
  }
  state.totalBeats = beat;
}
const secPerBeat = () => 60 / state.song.bpm;

/* ---------- 画面 ---------- */
function showScreen(name) {
  for (const id of ["setup", "game", "result"]) {
    $("screen-" + id).classList.toggle("hidden", id !== name);
  }
}
function setPhase(label, message) {
  $("phase-label").textContent = label;
  if (message !== undefined) $("message").textContent = message;
}
function setProgress(ratio) {
  $("progress").style.width = Math.min(100, Math.max(0, ratio * 100)) + "%";
}
function renderButtons() {
  const wrap = $("buttons");
  wrap.innerHTML = "";
  state.players.forEach((player, i) => {
    const btn = document.createElement("button");
    btn.className = "bell";
    btn.style.background = PLAYER_COLORS[i % PLAYER_COLORS.length];
    btn.dataset.player = i;
    btn.innerHTML = `<span class="num">${i + 1}</span><span class="sub">${i + 1}ばん</span>`;
    btn.setAttribute("aria-label", `${i + 1}ばんのボタン`);
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pressPlayer(i);
    });
    wrap.appendChild(btn);
  });
}
const bellEl = (i) => document.querySelector(`.bell[data-player="${i}"]`);
function clearHighlights() {
  document.querySelectorAll(".bell").forEach((b) => b.classList.remove("calling", "listening"));
}
function flashButton(i) {
  const el = bellEl(i);
  if (!el) return;
  el.classList.add("pressed");
  setTimeout(() => el.classList.remove("pressed"), 160);
}

/* ---------- 楽譜 ----------
   曲の音の並びをセル列で表示します。担当者ごとに色分けし、休符は灰色、
   和音は縦に積みます。担当がいない音（自動演奏）は薄い灰色です。      */
let scoreCells = [];   // { beat, el }
let scoreCurrent = -1;
function renderScore() {
  const wrap = $("score");
  wrap.innerHTML = "";
  wrap.classList.remove("hidden");
  scoreCells = [];
  scoreCurrent = -1;
  let beat = 0;
  for (const [pitch, len] of state.song.notes) {
    const cell = document.createElement("div");
    cell.className = "score-cell";
    cell.style.width = `${Math.max(34, len * 40)}px`;
    const degrees = Array.isArray(pitch) ? pitch : pitch > 0 ? [pitch] : [];
    if (degrees.length === 0) {
      const rest = document.createElement("div");
      rest.className = "score-note rest";
      rest.textContent = "休";
      cell.appendChild(rest);
    }
    for (const degree of degrees) {
      const owners = state.players
        .map((p, i) => (p.pitches.includes(degree) ? i : -1))
        .filter((i) => i >= 0);
      const note = document.createElement("div");
      note.className = "score-note" + (owners.length === 0 ? " auto" : "");
      if (owners.length > 0) {
        note.style.background = PLAYER_COLORS[owners[0] % PLAYER_COLORS.length];
        note.textContent = owners.map((i) => i + 1).join("・");
      } else {
        note.textContent = "♪";
      }
      cell.appendChild(note);
    }
    wrap.appendChild(cell);
    scoreCells.push({ beat, el: cell });
    beat += len;
  }
  wrap.scrollLeft = 0;
}
function hideScore() {
  $("score").classList.add("hidden");
  scoreCells = [];
  scoreCurrent = -1;
}
/* 指定した拍を含むセルを現在位置として強調し、見える位置までスクロールします。 */
function highlightScore(beat) {
  let index = -1;
  scoreCells.forEach((cell, i) => { if (cell.beat <= beat) index = i; });
  if (index === scoreCurrent) return;
  scoreCurrent = index;
  scoreCells.forEach((cell, i) => {
    cell.el.classList.toggle("current", i === index);
    cell.el.classList.toggle("past", i < index);
  });
  if (index < 0) return;
  const wrap = $("score");
  const cell = scoreCells[index].el;
  const target = cell.offsetLeft - wrap.clientWidth / 2 + cell.clientWidth / 2;
  wrap.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
}

/* ---------- フェーズ: 自分の音を聞く ---------- */
async function runListen() {
  state.phase = "listen";
  showScreen("game");
  renderButtons();
  hideScore();
  $("next-button").classList.add("hidden");
  setPhase("自分の音を聞く", "一人ずつ、自分の音を3回聞きます");
  await sleep(900);
  for (let i = 0; i < state.players.length; i++) {
    if (state.phase !== "listen") return;
    clearHighlights();
    bellEl(i).classList.add("listening");
    setPhase("自分の音を聞く", `${i + 1}ばんの音です`);
    speak(`${i + 1}ばんの音`);
    setProgress(i / state.players.length);
    await sleep(1000);
    for (let round = 0; round < 3; round++) {
      if (state.phase !== "listen") return;
      state.players[i].pitches.forEach((degree, k) => ringBell(degree, k * 0.45));
      await sleep(1100);
    }
    await sleep(350);
  }
  clearHighlights();
  setProgress(1);
  setPhase("自分の音を聞く", "覚えましたか。つぎは練習です");
  const next = $("next-button");
  next.textContent = "練習をはじめる";
  next.classList.remove("hidden");
  next.onclick = () => { next.classList.add("hidden"); runPractice(); };
}

/* ---------- フェーズ: 練習 ---------- */
function practiceGroups() {
  const groups = [];
  for (const ev of state.events) {
    const last = groups[groups.length - 1];
    if (last && last.beat === ev.beat) last.events.push(ev);
    else groups.push({ beat: ev.beat, events: [ev] });
  }
  return groups;
}
let groups = [];
async function runPractice() {
  state.phase = "practice";
  buildEvents();
  renderScore();
  groups = practiceGroups();
  state.practiceGroup = 0;
  setPhase("練習", "番号が呼ばれたら、自分のボタンを押してください");
  speak("練習をはじめます");
  await sleep(1100);
  advancePractice();
}
async function advancePractice() {
  if (state.phase !== "practice") return;
  clearHighlights();
  if (state.practiceGroup >= groups.length) {
    setProgress(1);
    setPhase("練習", "練習おわり。つぎは本番です");
    speak("練習おわり");
    const next = $("next-button");
    next.textContent = "本番をはじめる";
    next.classList.remove("hidden");
    next.onclick = () => { next.classList.add("hidden"); runPerformance(); };
    return;
  }
  const group = groups[state.practiceGroup];
  setProgress(group.beat / state.totalBeats);
  highlightScore(group.beat);
  // 担当がいない音は自動で鳴らします。
  const auto = group.events.filter((ev) => ev.owners.length === 0);
  const mine = group.events.filter((ev) => ev.owners.length > 0);
  auto.forEach((ev) => { ringBell(ev.degree); ev.done = true; });
  if (mine.length === 0) {
    state.practiceGroup++;
    await sleep(500);
    advancePractice();
    return;
  }
  const called = [...new Set(mine.flatMap((ev) => ev.owners))].sort((a, b) => a - b);
  called.forEach((i) => bellEl(i).classList.add("calling"));
  setPhase("練習", `${called.map((i) => i + 1).join("ばん、")}ばんの出番です`);
  speak(called.map((i) => `${i + 1}ばん`).join("、"));
}
function practicePress(playerIndex) {
  const group = groups[state.practiceGroup];
  if (!group) return false;
  const ev = group.events.find((e) => !e.done && e.owners.includes(playerIndex));
  if (!ev) return false;
  ev.done = true;
  ringBell(ev.degree);
  if (group.events.every((e) => e.done)) {
    state.practiceGroup++;
    clearHighlights();
    setTimeout(advancePractice, 420);
  }
  return true;
}

/* ---------- フェーズ: 本番 ---------- */
function runPerformance() {
  state.phase = "performance";
  buildEvents();
  renderScore();
  state.stats = { onTime: 0, late: 0, early: 0, missed: 0 };
  setPhase("本番", "曲は止まりません。自分の出番で押してください");
  speak("本番です");
  const countIn = 4; // 4拍のカウントイン
  state.perfStart = performance.now() / 1000 + countIn * secPerBeat();
  let lastCount = countIn;
  clearInterval(state.timer);
  state.timer = setInterval(() => {
    if (state.phase !== "performance") { clearInterval(state.timer); return; }
    const now = performance.now() / 1000;
    const beatNow = (now - state.perfStart) / secPerBeat();
    if (beatNow < 0) {
      const c = Math.ceil(-beatNow);
      if (c !== lastCount) { lastCount = c; setPhase("本番", `はじまります… ${c}`); }
      return;
    }
    setPhase("本番", "♪");
    setProgress(beatNow / state.totalBeats);
    highlightScore(beatNow);
    // 担当がいない音は自動で鳴らします。
    for (const ev of state.events) {
      if (!ev.done && ev.owners.length === 0 && beatNow >= ev.beat) {
        ev.done = true;
        ringBell(ev.degree);
      }
    }
    if (beatNow > state.totalBeats + 2) finishPerformance();
  }, 50);
}
function performancePress(playerIndex) {
  const now = performance.now() / 1000;
  const beatNow = (now - state.perfStart) / secPerBeat();
  const mine = state.events.filter((ev) => !ev.done && ev.owners.includes(playerIndex));
  // 過ぎた音を古い順に、それが無ければ直近の出番を拾います。
  const overdue = mine.filter((ev) => ev.beat <= beatNow).sort((a, b) => a.beat - b.beat)[0];
  const upcoming = mine
    .filter((ev) => ev.beat > beatNow && ev.beat - beatNow <= 0.6)
    .sort((a, b) => a.beat - b.beat)[0];
  const ev = overdue || upcoming;
  if (!ev) return false;
  ev.done = true;
  ringBell(ev.degree);
  const dtSec = (beatNow - ev.beat) * secPerBeat();
  if (Math.abs(dtSec) <= 0.25) state.stats.onTime++;
  else if (dtSec > 0.25) state.stats.late++;
  else state.stats.early++;
  return true;
}
function finishPerformance() {
  clearInterval(state.timer);
  state.phase = "result";
  clearHighlights();
  const missed = state.events.filter((ev) => !ev.done && ev.owners.length > 0).length;
  state.stats.missed = missed;
  const total = state.events.filter((ev) => ev.owners.length > 0).length;
  const s = state.stats;
  let comment;
  if (s.missed === 0 && s.late === 0) comment = "完璧です。曲として成立しました。";
  else if (s.missed === 0) comment = "全部鳴りました。少しグダグダなところも味です。";
  else if (s.onTime >= total / 2) comment = "だいぶ曲になっていました。";
  else comment = "グダグダでしたね。もう一度やると、きっと良くなります。";
  $("result-text").textContent =
    `ぴったり ${s.onTime} 回\n遅れて鳴った ${s.late} 回\n早かった ${s.early} 回\n鳴らなかった ${s.missed} 回\n\n${comment}`;
  showScreen("result");
}

/* ---------- ボタン ---------- */
function pressPlayer(i) {
  ensureAudio();
  flashButton(i);
  if (state.phase === "practice") {
    if (!practicePress(i)) ringBell(state.players[i].pitches[0]);
  } else if (state.phase === "performance") {
    if (!performancePress(i)) ringBell(state.players[i].pitches[0]);
  }
  // 聞くフェーズでは、3回だけ聞く約束なので鳴らしません。
}
document.addEventListener("keydown", (e) => {
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= state.players.length) pressPlayer(n - 1);
});

/* ---------- 設定画面 ---------- */
function initSetup() {
  const select = $("song-select");
  SONGS.forEach((song) => {
    const opt = document.createElement("option");
    opt.value = song.id;
    opt.textContent = song.title;
    select.appendChild(opt);
  });
  const syncSong = () => {
    state.song = SONGS.find((s) => s.id === select.value) || SONGS[0];
    $("song-note").textContent = state.song.note;
  };
  select.addEventListener("change", syncSong);
  syncSong();

  const out = $("player-count");
  $("count-minus").addEventListener("click", () => {
    state.playerCount = Math.max(1, state.playerCount - 1);
    out.textContent = state.playerCount;
  });
  $("count-plus").addEventListener("click", () => {
    state.playerCount = Math.min(8, state.playerCount + 1);
    out.textContent = state.playerCount;
  });

  $("start-button").addEventListener("click", () => {
    ensureAudio();
    assignPitches();
    runListen();
  });
  $("quit-button").addEventListener("click", () => {
    state.phase = "setup";
    clearInterval(state.timer);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    showScreen("setup");
  });
  $("again-button").addEventListener("click", () => {
    assignPitches();
    runListen();
  });
  $("back-button").addEventListener("click", () => showScreen("setup"));
}
initSetup();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
