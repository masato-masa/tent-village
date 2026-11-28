// 論理ソルバー（人が使う手筋だけ）と、解の個数を数えるソルバー。
//
// 手筋の段階（= 必要な推論の段階。面の難しさはこれで測る）
//   段階 1: 数が満ちた行列 / 残りが全部テント / 木の候補が 1 つ / テントのまわりは草 / 木のとなりでない所は草
//   段階 2: 木の候補がどこでも同じマスに触れる→そこは草 / テントと木のペアが決まる→・となりの木がぜんぶペア済みの所は草
//   段階 3: 「ここにテントを置くと段階 1〜2 で矛盾する」→草（草と仮定して矛盾→テント）。仮定は 1 段だけ
import { GRASS, type Puzzle, TENT, TREE, U } from './engine.ts';

export interface Ded {
  cell: number;
  val: 1 | 2;
  tier: 1 | 2 | 3;
  reason: string;
  focus: number[]; // 理由に関わるマス（木など）。ヒントで光らせる
}

export function initialState(p: Puzzle): Uint8Array {
  const s = new Uint8Array(p.w * p.h);
  for (const t of p.trees) s[t] = TREE;
  return s;
}

const cands = (p: Puzzle, s: ArrayLike<number>, tree: number): number[] =>
  p.n4[tree]!.filter((c) => !p.tree[c] && s[c] !== GRASS);

/** 二部マッチングの大きさ。adj[u] は u がつながれる相手の一覧。 */
function matching(adj: number[][]): number {
  const owner = new Map<number, number>();
  const tryAug = (u: number, seen: Set<number>): boolean => {
    for (const v of adj[u]!) {
      if (seen.has(v)) continue;
      seen.add(v);
      const o = owner.get(v);
      if (o === undefined || tryAug(o, seen)) {
        owner.set(v, u);
        return true;
      }
    }
    return false;
  };
  let n = 0;
  for (let u = 0; u < adj.length; u++) if (tryAug(u, new Set())) n++;
  return n;
}

export function contradiction(p: Puzzle, s: ArrayLike<number>): boolean {
  const rt = new Array<number>(p.h).fill(0);
  const ru = new Array<number>(p.h).fill(0);
  const ct = new Array<number>(p.w).fill(0);
  const cu = new Array<number>(p.w).fill(0);
  const tents: number[] = [];
  for (let i = 0; i < p.w * p.h; i++) {
    const y = (i / p.w) | 0;
    const x = i % p.w;
    if (s[i] === TENT) {
      rt[y]!++;
      ct[x]!++;
      tents.push(i);
      if (p.n8[i]!.some((j) => s[j] === TENT)) return true;
    } else if (s[i] === U) {
      ru[y]!++;
      cu[x]!++;
    }
  }
  for (let y = 0; y < p.h; y++) if (rt[y]! > p.rowN[y]! || rt[y]! + ru[y]! < p.rowN[y]!) return true;
  for (let x = 0; x < p.w; x++) if (ct[x]! > p.colN[x]! || ct[x]! + cu[x]! < p.colN[x]!) return true;
  if (tents.length > p.trees.length) return true;
  // 木は全部ペアになれるか
  const adjT = p.trees.map((t) => cands(p, s, t));
  if (adjT.some((a) => a.length === 0)) return true;
  if (matching(adjT) < p.trees.length) return true;
  // テントは全部ペアになれるか
  const adjC = tents.map((c) => p.n4[c]!.filter((j) => p.tree[j]));
  if (adjC.some((a) => a.length === 0)) return true;
  if (matching(adjC) < tents.length) return true;
  return false;
}

/** 木とテントのペア。テントのとなりの木が 1 本しか残っていなければ、そのテントはその木のもの。 */
function owners(p: Puzzle, s: ArrayLike<number>): Map<number, number> {
  const treeOwner = new Map<number, number>(); // 木 → テント
  const tentDone = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < p.w * p.h; i++) {
      if (s[i] !== TENT || tentDone.has(i)) continue;
      const free = p.n4[i]!.filter((j) => p.tree[j] && !treeOwner.has(j));
      if (free.length === 1) {
        treeOwner.set(free[0]!, i);
        tentDone.add(i);
        changed = true;
      }
    }
  }
  return treeOwner;
}

function tier1(p: Puzzle, s: ArrayLike<number>): Ded[] {
  const out: Ded[] = [];
  const W = p.w;
  const rt = new Array<number>(p.h).fill(0);
  const ru = new Array<number>(p.h).fill(0);
  const ct = new Array<number>(W).fill(0);
  const cu = new Array<number>(W).fill(0);
  for (let i = 0; i < W * p.h; i++) {
    if (s[i] === TENT) {
      rt[(i / W) | 0]!++;
      ct[i % W]!++;
    } else if (s[i] === U) {
      ru[(i / W) | 0]!++;
      cu[i % W]!++;
    }
  }
  const push = (cell: number, val: 1 | 2, reason: string, focus: number[] = []): void => {
    out.push({ cell, val, tier: 1, reason, focus });
  };
  for (let i = 0; i < W * p.h; i++) {
    if (s[i] !== U) continue;
    const y = (i / W) | 0;
    const x = i % W;
    const near = p.n4[i]!.filter((j) => p.tree[j]);
    const touch = p.n8[i]!.find((j) => s[j] === TENT);
    if (!near.length) push(i, GRASS, '木の となりじゃないから、テントは置けない');
    else if (touch !== undefined) push(i, GRASS, 'テントの まわり（ななめも）には 置けない', [touch]);
    else if (rt[y] === p.rowN[y]) push(i, GRASS, 'この行は テントが そろったから、のこりは 草');
    else if (ct[x] === p.colN[x]) push(i, GRASS, 'この列は テントが そろったから、のこりは 草');
    else if (rt[y]! + ru[y]! === p.rowN[y]) push(i, TENT, 'この行は のこりの マスが ぜんぶ テント');
    else if (ct[x]! + cu[x]! === p.colN[x]) push(i, TENT, 'この列は のこりの マスが ぜんぶ テント');
  }
  for (const t of p.trees) {
    const c = cands(p, s, t);
    if (c.length === 1 && s[c[0]!] === U) push(c[0]!, TENT, 'この木の テントは、ここにしか 置けない', [t]);
  }
  return out;
}

function tier2(p: Puzzle, s: ArrayLike<number>): Ded[] {
  const out: Ded[] = [];
  const push = (cell: number, val: 1 | 2, reason: string, focus: number[]): void => {
    out.push({ cell, val, tier: 2, reason, focus });
  };
  // 木の候補が 2 つ以上: どの候補に置いても触れるマスは草
  for (const t of p.trees) {
    const c = cands(p, s, t);
    if (c.length < 2) continue;
    for (const x of p.n8[c[0]!]!) {
      if (s[x] !== U || c.includes(x)) continue;
      if (c.every((k) => p.n8[k]!.includes(x))) {
        push(x, GRASS, 'この木の テントは どこに置いても ここに ふれるから、ここは 草', [t]);
      }
    }
  }
  // ペアが決まった木・テント
  const treeOwner = owners(p, s);
  for (let i = 0; i < p.w * p.h; i++) {
    if (s[i] !== U) continue;
    const near = p.n4[i]!.filter((j) => p.tree[j]);
    if (near.length && near.every((j) => treeOwner.has(j))) {
      push(i, GRASS, 'となりの木は もう ほかの テントと ペアだから、ここは 草', near);
    }
  }
  return out;
}

/** 段階 1〜2 だけで、矛盾が出るまで進める。矛盾したら false。s を書き換える。 */
export function propagate(p: Puzzle, s: Uint8Array): boolean {
  for (let guard = 0; guard < 500; guard++) {
    if (contradiction(p, s)) return false;
    let ds = tier1(p, s);
    if (!ds.length) ds = tier2(p, s);
    if (!ds.length) return true;
    for (const d of ds) {
      if (s[d.cell] === U) s[d.cell] = d.val;
      else if (s[d.cell] !== d.val) return false;
    }
  }
  return true;
}

function tier3(p: Puzzle, s: Uint8Array, firstOnly = false): Ded[] {
  const out: Ded[] = [];
  for (let i = 0; i < p.w * p.h; i++) {
    if (s[i] !== U) continue;
    const a = s.slice();
    a[i] = TENT;
    if (!propagate(p, a)) {
      out.push({ cell: i, val: GRASS, tier: 3, reason: 'ここに テントを 置くと、あとで どこかが 合わなくなる。だから 草', focus: [] });
      if (firstOnly) return out;
      continue;
    }
    const b = s.slice();
    b[i] = GRASS;
    if (!propagate(p, b)) {
      out.push({ cell: i, val: TENT, tier: 3, reason: 'ここが 草だと、あとで どこかが 合わなくなる。だから テント', focus: [] });
      if (firstOnly) return out;
    }
  }
  return out;
}

/** いまの状態から、一番かんたんな手筋で決まるマスを返す。 */
export function nextDeductions(p: Puzzle, s: Uint8Array): Ded[] {
  let ds = tier1(p, s);
  if (ds.length) return ds;
  ds = tier2(p, s);
  if (ds.length) return ds;
  return tier3(p, s);
}

export interface LogicResult {
  solved: boolean;
  tier: number; // 必要だった最大の段階
  rounds: [number, number, number]; // 各段階の手筋に頼った回数（行き詰まるたびに 1）
  state: Uint8Array;
}

export function logicSolve(p: Puzzle, maxTier = 3): LogicResult {
  const s = initialState(p);
  const rounds: [number, number, number] = [0, 0, 0];
  let tier = 0;
  for (let guard = 0; guard < 400; guard++) {
    if (!s.some((v) => v === U)) break;
    let ds = tier1(p, s);
    if (!ds.length) ds = tier2(p, s);
    if (!ds.length && maxTier >= 3) ds = tier3(p, s, true);
    if (!ds.length) break;
    let any = 0;
    for (const d of ds) {
      if (s[d.cell] !== U) continue;
      s[d.cell] = d.val;
      any++;
    }
    if (!any) break;
    rounds[ds[0]!.tier - 1]!++;
    tier = Math.max(tier, ds[0]!.tier);
  }
  const solved = !s.some((v) => v === U) && !contradiction(p, s);
  return { solved, tier, rounds, state: s };
}

/** 解の個数を数える（異なるテント集合の数）。limit に達したら打ち切る。 */
export function countSolutions(p: Puzzle, limit = 2): { count: number; first: number[] | null } {
  const W = p.w;
  const trees = [...p.trees].sort((a, b) => a - b);
  const rc = new Array<number>(p.h).fill(0);
  const cc = new Array<number>(W).fill(0);
  const placed = new Uint8Array(W * p.h);
  const found = new Set<string>();
  let first: number[] | null = null;
  const cur: number[] = [];

  const rec = (k: number): void => {
    if (found.size >= limit) return;
    if (k === trees.length) {
      for (let y = 0; y < p.h; y++) if (rc[y] !== p.rowN[y]) return;
      for (let x = 0; x < W; x++) if (cc[x] !== p.colN[x]) return;
      const key = [...cur].sort((a, b) => a - b);
      const str = key.join(',');
      if (!found.has(str)) {
        found.add(str);
        if (!first) first = key;
      }
      return;
    }
    const t = trees[k]!;
    const ty = (t / W) | 0;
    // この木より 2 行以上上の行は、もう増えない
    for (let y = 0; y < ty - 1; y++) if (rc[y] !== p.rowN[y]) return;
    for (const c of p.n4[t]!) {
      if (p.tree[c] || placed[c]) continue;
      const y = (c / W) | 0;
      const x = c % W;
      if (rc[y]! >= p.rowN[y]! || cc[x]! >= p.colN[x]!) continue;
      if (p.n8[c]!.some((j) => placed[j])) continue;
      placed[c] = 1;
      rc[y]!++;
      cc[x]!++;
      cur.push(c);
      rec(k + 1);
      cur.pop();
      rc[y]!--;
      cc[x]!--;
      placed[c] = 0;
    }
  };
  rec(0);
  return { count: found.size, first };
}

export interface Hint {
  kind: 'wrong' | 'ded';
  cell: number;
  val: 1 | 2 | 0;
  reason: string;
  focus: number[];
}

/** ヒント。まず自分の印の間違いを探し、なければ論理で必ず決まる 1 マスを返す。 */
export function hintFor(p: Puzzle, marks: ArrayLike<number>, sol: Uint8Array): Hint | null {
  const s = initialState(p);
  for (let i = 0; i < p.w * p.h; i++) {
    if (p.tree[i]) continue;
    const m = marks[i]!;
    if (m === TENT && !sol[i]) return { kind: 'wrong', cell: i, val: 0, reason: 'ここの テントは まちがい。数か 木と 合わない', focus: [] };
    if (m === GRASS && sol[i]) return { kind: 'wrong', cell: i, val: 0, reason: 'ここの 草は まちがい。ここには テントが 入る', focus: [] };
    if (m === TENT || m === GRASS) s[i] = m;
  }
  // 「木のとなりじゃない」は当たり前すぎるので後回し。テントが決まる手筋を先に見せる。
  const rank = (x: Ded): number => (x.reason.startsWith('木の となり') ? 2 : x.val === TENT ? 0 : 1);
  const ds = nextDeductions(p, s).sort((a, b) => rank(a) - rank(b));
  const d = ds.find((x) => x.val === (sol[x.cell] ? TENT : GRASS)) ?? ds[0];
  if (d) return { kind: 'ded', cell: d.cell, val: d.val, reason: d.reason, focus: d.focus };
  for (let i = 0; i < p.w * p.h; i++) {
    if (!p.tree[i] && s[i] === U) return { kind: 'ded', cell: i, val: sol[i] ? TENT : GRASS, reason: 'ほかの 手がかりから ここが 決まる', focus: [] };
  }
  return null;
}
