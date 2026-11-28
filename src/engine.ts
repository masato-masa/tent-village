// 盤・隣接・勝ち判定。盤は w x h の 1 次元配列（i = y * w + x）。
export const U = 0; // 不明
export const TENT = 1; // テント
export const GRASS = 2; // 草（ここには無い）
export const TREE = 3; // 木

export interface Puzzle {
  w: number;
  h: number;
  tree: Uint8Array; // 1 = 木
  trees: number[]; // 木のマス
  rowN: number[]; // 各行のテント数
  colN: number[]; // 各列のテント数
  n4: number[][]; // 上下左右
  n8: number[][]; // 8 近傍
}

export interface LevelDef {
  id: string;
  rows: string[]; // 'T' = 木、'.' = 空き
  rowN: number[];
  colN: number[];
  sol: string[]; // 'A' = テント
  tier: number;
  t3: number;
}

export function makePuzzle(rows: string[], rowN: number[], colN: number[]): Puzzle {
  const h = rows.length;
  const w = rows[0]!.length;
  const tree = new Uint8Array(w * h);
  const trees: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (rows[(i / w) | 0]![i % w] === 'T') {
      tree[i] = 1;
      trees.push(i);
    }
  }
  const n4: number[][] = [];
  const n8: number[][] = [];
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = (i / w) | 0;
    const a: number[] = [];
    const b: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        b.push(ny * w + nx);
        if (!dx || !dy) a.push(ny * w + nx);
      }
    }
    n4.push(a);
    n8.push(b);
  }
  return { w, h, tree, trees, rowN, colN, n4, n8 };
}

export const puzzleOf = (l: LevelDef): Puzzle => makePuzzle(l.rows, l.rowN, l.colN);

/** 解（テントの集合）を 0/1 の配列にする。 */
export const solutionOf = (l: LevelDef): Uint8Array => {
  const w = l.rows[0]!.length;
  const out = new Uint8Array(w * l.rows.length);
  l.sol.forEach((r, y) => {
    for (let x = 0; x < w; x++) if (r[x] === 'A') out[y * w + x] = 1;
  });
  return out;
};

/** 盤の上で今すぐ赤くするマス（テント同士の接触・行列の超過・木の無いテント）。 */
export function findErrors(p: Puzzle, s: ArrayLike<number>): { cells: Set<number>; rows: Set<number>; cols: Set<number> } {
  const cells = new Set<number>();
  const rows = new Set<number>();
  const cols = new Set<number>();
  const rc = new Array<number>(p.h).fill(0);
  const cc = new Array<number>(p.w).fill(0);
  for (let i = 0; i < p.w * p.h; i++) {
    if (s[i] !== TENT) continue;
    rc[(i / p.w) | 0]!++;
    cc[i % p.w]!++;
    if (p.n8[i]!.some((j) => s[j] === TENT)) cells.add(i);
    if (!p.n4[i]!.some((j) => p.tree[j])) cells.add(i);
  }
  for (let y = 0; y < p.h; y++) if (rc[y]! > p.rowN[y]!) rows.add(y);
  for (let x = 0; x < p.w; x++) if (cc[x]! > p.colN[x]!) cols.add(x);
  for (let i = 0; i < p.w * p.h; i++) {
    if (s[i] === TENT && (rows.has((i / p.w) | 0) || cols.has(i % p.w))) cells.add(i);
  }
  return { cells, rows, cols };
}

/** 勝ち: テントの集合が解と一致。（唯一解なので、規則を全部満たす配置は解しかない） */
export function isWin(s: ArrayLike<number>, sol: Uint8Array): boolean {
  for (let i = 0; i < sol.length; i++) if ((s[i] === TENT ? 1 : 0) !== sol[i]) return false;
  return true;
}
