import { findErrors, GRASS, isWin, puzzleOf, solutionOf, TENT } from '../../engine.ts';
import { getLevel, nextLevelId, starsFor } from '../../levels.ts';
import { hintFor } from '../../solver.ts';
import { iconBack, iconGear, iconGrass, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { flameArt, grassArt, tentArt, treeArt } from '../sprites.ts';
import type { Deps } from '../types.ts';

const DRAG_PX = 7;
const LONG_MS = 380;

/** はじめの数面だけ、盤の下に 1 行の手引きを出す。 */
const TUTORIAL: Record<string, string> = {
  '1-1': '木の となりに テントを 1 つずつ。数字は 行・列の数',
  '1-2': 'テントは ななめでも くっつかない',
  '1-5': '数字が 0 の行・列は 草。長押しや ドラッグで 草を まとめて 置ける',
  '2-1': '木の テントの候補が 重なる所は 草になる。ヒントも 使ってね',
};

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const p = puzzleOf(level);
  const sol = solutionOf(level);
  const { w, h } = p;
  const total = p.trees.length;
  const next = nextLevelId(level.id);

  const marks = new Uint8Array(w * h);
  let history: Uint8Array[] = [];
  let hints = 0;
  let grassMode = false;
  let cleared = false;
  let disposed = false;
  let hintMsg = '';
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  // 盤: 1 行目・1 列目が数字、残りがマス。
  let cells = '<div class="corner"></div>';
  for (let x = 0; x < w; x++) cells += `<div class="clue col-clue" data-c="${x}"><span>${p.colN[x]}</span></div>`;
  for (let y = 0; y < h; y++) {
    cells += `<div class="clue row-clue" data-r="${y}"><span>${p.rowN[y]}</span></div>`;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      cells += `<div class="cell${p.tree[i] ? ' tree' : ''}" data-i="${i}">${p.tree[i] ? treeArt() : ''}</div>`;
    }
  }

  root.innerHTML = `
    <div class="app app-game game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar">
          <span class="stat"><span class="stat-label">テント</span><span class="stat-num placed">0</span><span class="stat-label">/ ${total}</span></span>
          <span class="stat"><span class="stat-label">ヒント</span><span class="stat-num hintn">0</span></span>
        </div>
      </header>
      <div class="board-wrap">
        <div class="board" style="--cols:${w + 0.6};--rows:${h + 0.6}">
          <div class="field" style="--nx:${w};--ny:${h}">${cells}</div>
        </div>
        <p class="msg-line" aria-live="polite"></p>
      </div>
      <footer class="footer">
        <button class="tool undo-btn" type="button" aria-label="もどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
        <button class="tool grass-btn" type="button" aria-label="草モード" aria-pressed="false">${iconGrass()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">できた!</p>
          <div class="stars"></div>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージせんたく</button>
          </div>
        </div>
      </div>
    </div>`;

  const q = <T extends HTMLElement | SVGElement>(sel: string): T => root.querySelector<T>(sel)!;
  const boardEl = q<HTMLElement>('.board');
  const fieldEl = q<HTMLElement>('.field');
  const msgEl = q<HTMLElement>('.msg-line');
  const placedEl = q<HTMLElement>('.placed');
  const hintnEl = q<HTMLElement>('.hintn');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const grassBtn = q<HTMLButtonElement>('.grass-btn');
  const msg = q<HTMLElement>('.game-message');
  const cellEls: (HTMLElement | undefined)[] = [];
  fieldEl.querySelectorAll<HTMLElement>('.cell').forEach((c) => (cellEls[Number(c.dataset.i)] = c));
  const rowClues = Array.from(fieldEl.querySelectorAll<HTMLElement>('.row-clue'));
  const colClues = Array.from(fieldEl.querySelectorAll<HTMLElement>('.col-clue'));
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const shown = new Uint8Array(w * h);
  let errText = '';

  function drawCell(i: number): void {
    const el = cellEls[i]!;
    const m = marks[i]!;
    el.querySelectorAll('.tent-art, .grass-art, .flame-art').forEach((f) => f.remove());
    if (m === TENT) el.insertAdjacentHTML('beforeend', tentArt());
    else if (m === GRASS) el.insertAdjacentHTML('beforeend', grassArt());
    el.dataset.m = String(m);
    shown[i] = m;
  }

  /** 状態を画面へ。差分のマスだけ描き直し、エラー表示と数を更新する。 */
  function sync(): void {
    for (let i = 0; i < w * h; i++) if (!p.tree[i] && shown[i] !== marks[i]) drawCell(i);
    const err = findErrors(p, marks);
    cellEls.forEach((el, i) => el?.classList.toggle('bad', err.cells.has(i)));
    const rc = new Array<number>(h).fill(0);
    const cc = new Array<number>(w).fill(0);
    let n = 0;
    for (let i = 0; i < w * h; i++) {
      if (marks[i] !== TENT) continue;
      n++;
      rc[(i / w) | 0]!++;
      cc[i % w]!++;
    }
    rowClues.forEach((el, y) => {
      el.classList.toggle('over', err.rows.has(y));
      el.classList.toggle('done', rc[y] === p.rowN[y]);
    });
    colClues.forEach((el, x) => {
      el.classList.toggle('over', err.cols.has(x));
      el.classList.toggle('done', cc[x] === p.colN[x]);
    });
    placedEl.textContent = String(n);
    hintnEl.textContent = String(hints);
    undoBtn.disabled = history.length === 0;
    // 盤の下の 1 行: まちがい > ヒント > 手引き
    let touch = false;
    let noTree = false;
    for (const i of err.cells) {
      if (marks[i] !== TENT) continue;
      if (p.n8[i]!.some((j) => marks[j] === TENT)) touch = true;
      if (!p.n4[i]!.some((j) => p.tree[j])) noTree = true;
    }
    errText = touch
      ? 'テントが くっついているよ（ななめも だめ）'
      : noTree
        ? 'となりに 木が ない テントが あるよ'
        : err.rows.size || err.cols.size
          ? 'テントが 多すぎる 行や列が あるよ'
          : '';
    renderMsg();
  }

  function renderMsg(): void {
    const t = errText || hintMsg || TUTORIAL[level.id] || '';
    msgEl.textContent = t;
    msgEl.classList.toggle('error', !!errText);
  }

  function clearHintMarks(): void {
    hintMsg = '';
    cellEls.forEach((el) => el?.classList.remove('hint-target', 'hint-focus', 'hint-wrong'));
  }

  function pop(i: number): void {
    const s = cellEls[i]!.querySelector('.spr');
    s?.animate(
      [
        { transform: 'scale(0.2) translateY(20%)', opacity: 0 },
        { transform: 'scale(1.18) translateY(-3%)', opacity: 1, offset: 0.55 },
        { transform: 'scale(0.94)', offset: 0.78 },
        { transform: 'scale(1)' },
      ],
      { duration: 340, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)' },
    );
  }

  // ---- 操作 ----
  let snap: Uint8Array | null = null; // 1 回の操作（タップ・ドラッグ）の開始前の状態
  let snapPushed = false;
  function begin(): void {
    snap = marks.slice();
    snapPushed = false;
  }
  function set(i: number, v: number): void {
    if (marks[i] === v) return;
    if (!snapPushed && snap) {
      history.push(snap);
      snapPushed = true;
    }
    const before = marks[i]!;
    marks[i] = v;
    clearHintMarks();
    sync();
    if (v === TENT) {
      pop(i);
      const err = findErrors(p, marks);
      if (err.cells.has(i)) sfx.bad();
      else sfx.pop();
    } else if (v === GRASS) {
      pop(i);
      sfx.grass();
    } else if (before === TENT) sfx.erase();
    else sfx.erase();
    checkWin();
  }

  const isTree = (i: number): boolean => !!p.tree[i];
  /** タップ: 通常は テント ⇄ なし（草はなしに戻す）。草モードは 草 ⇄ なし。 */
  function tap(i: number): void {
    const m = marks[i]!;
    if (grassMode) set(i, m === GRASS ? 0 : m === TENT ? 0 : GRASS);
    else set(i, m === 0 ? TENT : 0);
  }
  /** 長押し: 通常は 草の印、草モードは テントを置く。 */
  function alt(i: number): number {
    const m = marks[i]!;
    if (grassMode) {
      set(i, m === TENT ? 0 : TENT);
      return -1;
    }
    const v = m === GRASS ? 0 : GRASS;
    set(i, v);
    return v;
  }

  function checkWin(): void {
    if (cleared || !isWin(marks, sol)) return;
    cleared = true;
    clearHintMarks();
    const tents: number[] = [];
    for (let i = 0; i < w * h; i++) if (marks[i] === TENT) tents.push(i);
    boardEl.classList.add('won');
    tents.forEach((t, k) => {
      later(() => {
        const el = cellEls[t];
        if (!el) return;
        el.insertAdjacentHTML('beforeend', flameArt());
        el.classList.add('lit');
        sfx.ignite(k);
      }, 260 + k * 110);
    });
    later(showClear, 260 + tents.length * 110 + 700);
  }

  function showClear(): void {
    if (disposed) return;
    const stars = starsFor(hints);
    deps.store.record(level.id, stars);
    sfx.clear();
    q('.stars').innerHTML = [0, 1, 2].map((i) => `<span class="star${i < stars ? ' on' : ''}" style="--i:${i}">★</span>`).join('');
    q('.message-sub').textContent = hints === 0 ? 'ヒントなしで クリア!' : `ヒント ${hints} 回 ・ ヒントなしで ★3`;
    msg.hidden = false;
  }

  function undo(): void {
    if (cleared || !history.length) return;
    const s = history.pop()!;
    marks.set(s);
    sfx.undo();
    clearHintMarks();
    sync();
  }

  function reset(): void {
    timers.forEach((t) => window.clearTimeout(t));
    timers.clear();
    marks.fill(0);
    history = [];
    cleared = false;
    boardEl.classList.remove('won');
    cellEls.forEach((el) => el?.classList.remove('lit'));
    msg.hidden = true;
    clearHintMarks();
    for (let i = 0; i < w * h; i++) if (!p.tree[i]) drawCell(i);
    sync();
  }

  function hint(): void {
    if (cleared || !msg.hidden) return;
    const hnt = hintFor(p, marks, sol);
    if (!hnt) return;
    clearHintMarks();
    hints++;
    sfx.hint();
    hintMsg = hnt.reason;
    const el = cellEls[hnt.cell]!;
    el.classList.add(hnt.kind === 'wrong' ? 'hint-wrong' : 'hint-target');
    for (const f of hnt.focus) cellEls[f]?.classList.add('hint-focus');
    // 何を置けばよいかを、マスの上に薄く見せる
    if (hnt.kind === 'ded') hintMsg += hnt.val === TENT ? '（→ テント）' : '（→ 草）';
    sync();
  }

  // ---- ポインタ: タップ / 長押し / ドラッグ（草のまとめ塗り） ----
  interface Gesture {
    id: number;
    x: number;
    y: number;
    start: number;
    moved: boolean;
    long: boolean;
    paint: number; // -1 = 塗らない
    last: number;
    timer: number;
  }
  let g: Gesture | null = null;
  const cellAt = (cx: number, cy: number): number => {
    const el = document.elementFromPoint(cx, cy)?.closest<HTMLElement>('.cell');
    if (!el || !root.contains(el)) return -1;
    return Number(el.dataset.i);
  };
  /** a から b までのマスを、縦横ななめに間を埋めて返す（指は飛び飛びにしか来ない）。 */
  function line(a: number, b: number): number[] {
    let x0 = a % w;
    let y0 = (a / w) | 0;
    const x1 = b % w;
    const y1 = (b / w) | 0;
    const out: number[] = [];
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    for (let n = 0; n < 64; n++) {
      out.push(y0 * w + x0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
    return out;
  }
  function paintCell(i: number, v: number): void {
    if (isTree(i)) return;
    const m = marks[i]!;
    if (v === GRASS && m === 0) set(i, GRASS);
    else if (v === 0 && m === GRASS) set(i, 0);
  }

  const onDown = (ev: PointerEvent): void => {
    if (cleared || !msg.hidden) return;
    const c = cellAt(ev.clientX, ev.clientY);
    if (c < 0 || isTree(c)) return;
    ev.preventDefault();
    try {
      boardEl.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
    begin();
    const gg: Gesture = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, start: c, moved: false, long: false, paint: -1, last: c, timer: 0 };
    gg.timer = window.setTimeout(() => {
      if (g !== gg || gg.moved) return;
      gg.long = true;
      const v = alt(c);
      gg.paint = v;
    }, LONG_MS);
    g = gg;
  };
  const onMove = (ev: PointerEvent): void => {
    if (!g || ev.pointerId !== g.id) return;
    if (!g.moved) {
      if (g.long) {
        if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < DRAG_PX) return;
        g.moved = true;
      } else {
        if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < DRAG_PX) return;
        g.moved = true;
        window.clearTimeout(g.timer);
        // 開始マスが空なら草を塗る、草なら消す。テントから始めたときは何もしない。
        const m = marks[g.start]!;
        g.paint = m === TENT ? -1 : m === GRASS ? 0 : GRASS;
        if (g.paint >= 0) paintCell(g.start, g.paint);
      }
    }
    if (g.paint < 0) return;
    const c = cellAt(ev.clientX, ev.clientY);
    if (c < 0 || c === g.last) return;
    for (const k of line(g.last, c)) paintCell(k, g.paint);
    g.last = c;
  };
  const onUp = (ev: PointerEvent): void => {
    if (!g || ev.pointerId !== g.id) return;
    const was = g;
    g = null;
    window.clearTimeout(was.timer);
    if (!was.moved && !was.long) tap(was.start);
  };
  boardEl.addEventListener('pointerdown', onDown);
  boardEl.addEventListener('pointermove', onMove);
  boardEl.addEventListener('pointerup', onUp);
  boardEl.addEventListener('pointercancel', () => {
    if (g) window.clearTimeout(g.timer);
    g = null;
  });
  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.help-btn')) openHelpSheet();
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.undo-btn')) undo();
    else if (t.closest('.retry-btn')) reset();
    else if (t.closest('.hint-btn')) hint();
    else if (t.closest('.grass-btn')) {
      grassMode = !grassMode;
      grassBtn.setAttribute('aria-pressed', String(grassMode));
      grassBtn.classList.toggle('on', grassMode);
    } else if (t.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (t.closest('.again-btn')) reset();
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
  };
  root.addEventListener('click', onClick);
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'z' || ev.key === 'Backspace') undo();
  };
  window.addEventListener('keydown', onKey);

  sync();

  return () => {
    disposed = true;
    timers.forEach((t) => window.clearTimeout(t));
    if (g) window.clearTimeout(g.timer);
    boardEl.removeEventListener('pointerdown', onDown);
    boardEl.removeEventListener('pointermove', onMove);
    boardEl.removeEventListener('pointerup', onUp);
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}
