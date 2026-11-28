// 全面の再検証: 唯一解（別の数え方のソルバーで解の個数を数える）・論理だけで解ける（推測なし）・
// 解がルールを満たす・盤の寸法・重複なし・ヒントだけで最後まで進める。
//   npm test
import { isWin, puzzleOf, solutionOf, TENT, GRASS, findErrors } from '../src/engine.ts';
import data from '../src/levels.json' with { type: 'json' };
import { countSolutions, hintFor, logicSolve } from '../src/solver.ts';
import type { LevelDef } from '../src/engine.ts';

const ALL = (data as { levels: LevelDef[] }[]).flatMap((w) => w.levels);
let ng = 0;
let unique = 0;
let logic = 0;
let hintOk = 0;
const seen = new Set<string>();
const t0 = Date.now();
const tiers = [0, 0, 0, 0];
let maxT3 = 0;
for (const l of ALL) {
  const p = puzzleOf(l);
  const sol = solutionOf(l);
  const problems: string[] = [];
  const nTent = sol.reduce((a, b) => a + b, 0);
  if (nTent !== p.trees.length) problems.push(`テント ${nTent} と木 ${p.trees.length} の数が違う`);
  if (p.w < 5 || p.w > 10 || p.h < 5 || p.h > 10) problems.push('盤の寸法が範囲外');
  // 1) 解の個数
  const cs = countSolutions(p, 2);
  if (cs.count !== 1) problems.push(`解が ${cs.count} 通り`);
  else {
    unique++;
    const planted = Array.from(sol.keys()).filter((i) => sol[i]);
    if (cs.first!.join(',') !== planted.join(',')) problems.push('保存した解が唯一解と違う');
  }
  // 2) 論理だけで解ける
  const lg = logicSolve(p);
  if (!lg.solved) problems.push('論理だけでは解けない（推測が要る）');
  else {
    logic++;
    tiers[lg.tier]!++;
    maxT3 = Math.max(maxT3, lg.rounds[2]);
    if (lg.tier !== l.tier || lg.rounds[2] !== l.t3) problems.push(`段階の記録が古い（保存 ${l.tier}/${l.t3}、実測 ${lg.tier}/${lg.rounds[2]}）`);
    for (let i = 0; i < p.w * p.h; i++) if (!p.tree[i] && (lg.state[i] === TENT ? 1 : 0) !== sol[i]) { problems.push('論理の結果が解と違う'); break; }
  }
  // 3) 解がルールを満たす（行列・接触・木とのペア）
  const s = new Uint8Array(p.w * p.h);
  for (let i = 0; i < s.length; i++) if (sol[i]) s[i] = TENT;
  const e = findErrors(p, s);
  if (e.cells.size || e.rows.size || e.cols.size) problems.push('解がルール違反');
  for (let y = 0; y < p.h; y++) if (l.rowN[y] !== Array.from({ length: p.w }, (_, x) => sol[y * p.w + x]!).reduce((a, b) => a + b, 0)) problems.push(`行 ${y} の数が違う`);
  for (let x = 0; x < p.w; x++) if (l.colN[x] !== Array.from({ length: p.h }, (_, y) => sol[y * p.w + x]!).reduce((a, b) => a + b, 0)) problems.push(`列 ${x} の数が違う`);
  if (!isWin(s, sol)) problems.push('isWin が解で通らない');
  // 4) ヒントだけで最後まで進める（間違った印から始めても、まず間違いを指す）
  const marks = new Uint8Array(p.w * p.h);
  let steps = 0;
  let done = false;
  for (; steps < p.w * p.h + 5; steps++) {
    if (isWin(marks, sol)) { done = true; break; }
    const h = hintFor(p, marks, sol);
    if (!h || h.kind !== 'ded') break;
    if (marks[h.cell] !== 0) break;
    marks[h.cell] = h.val;
    if (h.val === TENT ? !sol[h.cell] : !!sol[h.cell]) { problems.push('ヒントが解と食い違う'); break; }
  }
  if (done || isWin(marks, sol)) hintOk++;
  else problems.push('ヒントだけでは最後まで進めない');
  // 5) 間違った印は最初に指摘される
  const bad = new Uint8Array(p.w * p.h);
  const wrong = Array.from(sol.keys()).find((i) => !sol[i] && !p.tree[i] && p.n4[i]!.some((j) => p.tree[j]))!;
  bad[wrong] = TENT;
  const hw = hintFor(p, bad, sol);
  if (!hw || hw.kind !== 'wrong' || hw.cell !== wrong) problems.push('間違いを指摘しない');
  void GRASS;
  const k = l.rows.join('/');
  if (seen.has(k)) problems.push('重複');
  seen.add(k);
  if (problems.length) {
    ng++;
    console.log(`NG ${l.id}: ${problems.join(' / ')}`);
  }
}
const sizes = ALL.map((l) => `${l.rows[0]!.length}x${l.rows.length}`);
console.log(`${ALL.length} 面 | 唯一解 ${unique}/${ALL.length} | 論理だけで解ける ${logic}/${ALL.length} | ヒントだけで完走 ${hintOk}/${ALL.length}`);
console.log(`必要な段階 1:${tiers[1]} 2:${tiers[2]} 3:${tiers[3]}、段階 3 の仮定は最大 ${maxT3} 回 | 盤 ${[...new Set(sizes)].join(' ')} | NG ${ng}（${Date.now() - t0}ms）`);
process.exit(ng ? 1 : 0);
