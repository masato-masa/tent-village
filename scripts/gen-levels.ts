// 面を作る。  npm run levels  → src/levels.json
//
// 解（テントの配置）を先に作り、各テントに木を 1 本つけ、行列の数を数える。
// それを論理ソルバー（人の手筋だけ）で解かせ、解ききれた = 推測なしで解ける = 唯一解、の面だけ採用する。
// 乱数のシードは「面の番号 x 100003 + 試行回数」。同じ入力から必ず同じ面になる。
// 目標の段階に届かないときは、予算ごとに条件をゆるめる（最後は必ず通る）。
import { writeFileSync } from 'node:fs';
import { makePuzzle } from '../src/engine.ts';
import { logicSolve } from '../src/solver.ts';

const mulberry32 = (a: number) => (): number => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

interface Spec {
  w: number;
  h: number;
  trees: number;
  minTier: number; // 必要な段階の下限
  maxTier: number; // 上限（段階 3 を使わせない世界がある）
  minT3: number; // 段階 3 を使う回数の下限
}

interface World {
  name: string;
  trick: string;
  specs: Spec[];
}

const S = (w: number, h: number, trees: number, minTier: number, maxTier: number, minT3 = 0): Spec => ({ w, h, trees, minTier, maxTier, minT3 });

const WORLDS: World[] = [
  {
    name: 'はじめての キャンプ',
    trick: '行と列の数、木のとなり',
    specs: [S(5, 5, 4, 1, 1), S(5, 5, 5, 1, 1), S(5, 5, 5, 1, 1), S(5, 5, 6, 1, 1), S(6, 6, 6, 1, 1), S(6, 6, 7, 1, 1), S(6, 6, 7, 1, 1), S(6, 6, 8, 1, 1)],
  },
  {
    name: 'もりの みち',
    trick: '木の候補が重なるところは草',
    specs: [S(6, 6, 7, 2, 2), S(6, 6, 7, 2, 2), S(6, 6, 8, 2, 2), S(7, 7, 9, 2, 2), S(7, 7, 9, 2, 2), S(7, 7, 10, 2, 2), S(7, 7, 10, 2, 2), S(7, 7, 11, 2, 2)],
  },
  {
    name: 'かわべの むら',
    trick: 'ペアが決まった木とテント',
    specs: [S(7, 7, 10, 2, 2), S(7, 7, 10, 2, 2), S(8, 8, 12, 2, 2), S(8, 8, 12, 2, 2), S(8, 8, 13, 3, 3, 1), S(8, 8, 13, 3, 3, 1), S(8, 8, 14, 3, 3, 1), S(8, 8, 14, 3, 3, 2)],
  },
  {
    name: 'やまの ふもと',
    trick: '「ここに置いたら？」を 1 手だけ考える',
    specs: [S(8, 8, 13, 3, 3, 1), S(8, 8, 14, 3, 3, 2), S(9, 9, 15, 3, 3, 2), S(9, 9, 16, 3, 3, 2), S(9, 9, 16, 3, 3, 3), S(9, 9, 17, 3, 3, 3), S(9, 9, 17, 3, 3, 3), S(9, 9, 18, 3, 3, 4)],
  },
  {
    name: 'ほしぞらの キャンプ',
    trick: '仮定を何度も重ねる',
    specs: [S(9, 9, 17, 3, 3, 3), S(9, 9, 18, 3, 3, 4), S(10, 10, 19, 3, 3, 4), S(10, 10, 20, 3, 3, 4), S(10, 10, 20, 3, 3, 5), S(10, 10, 21, 3, 3, 5), S(10, 10, 22, 3, 3, 6), S(10, 10, 22, 3, 3, 6)],
  },
];

/** 解を作る: k 個のテントを 8 近傍で接しないように置き、それぞれに隣の木を 1 本つける。 */
function candidate(spec: Spec, rnd: () => number): { rows: string[]; sol: string[]; rowN: number[]; colN: number[] } | null {
  const { w, h, trees: k } = spec;
  const tent = new Uint8Array(w * h);
  const order = Array.from({ length: w * h }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const tents: number[] = [];
  for (const c of order) {
    if (tents.length >= k) break;
    const x = c % w;
    const y = (c / w) | 0;
    let ok = true;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && tent[ny * w + nx]) { ok = false; break; }
    }
    if (ok) {
      tent[c] = 1;
      tents.push(c);
    }
  }
  if (tents.length < k) return null;
  const tree = new Uint8Array(w * h);
  for (const t of tents) {
    const x = t % w;
    const y = (t / w) | 0;
    const opts: number[] = [];
    if (y > 0) opts.push(t - w);
    if (y < h - 1) opts.push(t + w);
    if (x > 0) opts.push(t - 1);
    if (x < w - 1) opts.push(t + 1);
    const free = opts.filter((o) => !tent[o] && !tree[o]);
    if (!free.length) return null;
    tree[free[Math.floor(rnd() * free.length)]!] = 1;
  }
  const rows: string[] = [];
  const sol: string[] = [];
  const rowN = new Array<number>(h).fill(0);
  const colN = new Array<number>(w).fill(0);
  for (let y = 0; y < h; y++) {
    let r = '';
    let s = '';
    for (let x = 0; x < w; x++) {
      r += tree[y * w + x] ? 'T' : '.';
      s += tent[y * w + x] ? 'A' : '.';
      if (tent[y * w + x]) {
        rowN[y]!++;
        colN[x]!++;
      }
    }
    rows.push(r);
    sol.push(s);
  }
  return { rows, sol, rowN, colN };
}

const out: unknown[] = [];
const seen = new Set<string>();
let levelIdx = 0;
const t0 = Date.now();
WORLDS.forEach((world, wi) => {
  const made: { lv: { id: string; rows: string[]; rowN: number[]; colN: number[]; sol: string[]; tier: number; t3: number }; rounds: number[]; trees: number }[] = [];
  world.specs.forEach((spec, li) => {
    levelIdx++;
    let found: { rows: string[]; sol: string[]; rowN: number[]; colN: number[]; tier: number; t3: number; rounds: number[] } | null = null;
    // 予算ごとに条件をゆるめる梯子。最後の段（minT3 = 0 / minTier = 1）は必ず通る。
    const rungs: { minTier: number; minT3: number; tries: number }[] = [];
    for (let m = spec.minT3; m >= 0; m--) rungs.push({ minTier: spec.minTier, minT3: m, tries: m === spec.minT3 ? 60000 : 20000 });
    for (let t = spec.minTier - 1; t >= 1; t--) rungs.push({ minTier: t, minT3: 0, tries: 40000 });
    rungs.push({ minTier: 1, minT3: 0, tries: 200000 });
    let attempt = 0;
    outer: for (const r of rungs) {
      for (let n = 0; n < r.tries; n++, attempt++) {
        const rnd = mulberry32(levelIdx * 100003 + attempt);
        const c = candidate(spec, rnd);
        if (!c) continue;
        const key = c.rows.join('/');
        if (seen.has(key)) continue;
        const p = makePuzzle(c.rows, c.rowN, c.colN);
        // 段階 1・2 で全部決まる面は、段階 3 を使わずに済む（その場合は maxTier の制限だけ見る）
        const res = logicSolve(p, spec.maxTier);
        if (!res.solved) continue;
        if (res.tier < r.minTier || res.tier > spec.maxTier) continue;
        if (res.rounds[2] < r.minT3 || res.rounds[2] > spec.minT3 + 2) continue;
        seen.add(key);
        found = { ...c, tier: res.tier, t3: res.rounds[2], rounds: res.rounds };
        break outer;
      }
    }
    if (!found) throw new Error(`面 ${wi + 1}-${li + 1} が作れない`);
    const lv = { id: `${wi + 1}-${li + 1}`, rows: found.rows, rowN: found.rowN, colN: found.colN, sol: found.sol, tier: found.tier, t3: found.t3 };
    made.push({ lv, rounds: found.rounds, trees: spec.trees });
    console.log(`${lv.id} ${spec.w}x${spec.h} 木${spec.trees} 段階${found.tier} 手筋の回数 ${found.rounds.join('/')} （試行 ${attempt + 1}）`);
  });
  // TV-4: ワールド内を「推論の段階 → 仮定の回数 → 木の数 → 段階 2 の手筋の回数」の順に並べ替える（面 ID は 1..8 の位置のまま）。
  // 作るときは位置ごとの仕様で作るので、仕様の並びが単調でなくても、ここで難度順にそろえる。
  made.sort((a, b) => a.lv.tier - b.lv.tier || a.rounds[2]! - b.rounds[2]! || a.trees - b.trees || a.rounds[1]! - b.rounds[1]!);
  const levels = made.map((m, i) => ({ ...m.lv, id: `${wi + 1}-${i + 1}` }));
  levels.forEach((l, i) => console.log(`  並べ替え後 ${l.id} 段階${l.tier} 仮定${l.t3} 木${made[i]!.trees} 手筋 ${made[i]!.rounds.join('/')}`));
  out.push({ name: world.name, trick: world.trick, levels });
});
writeFileSync('src/levels.json', JSON.stringify(out, null, 1) + '\n');
console.log(`done ${levelIdx} 面 ${Date.now() - t0}ms`);
