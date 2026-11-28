import { ALL_LEVELS } from '../../levels.ts';
import { iconGear } from '../icons.ts';
import { openDevSheet, openSettingsSheet } from '../sheets.ts';
import { campfireArt, tentArt, treeArt } from '../sprites.ts';
import type { Deps } from '../types.ts';

/** ホームの絵。岩・魚・ペンギン・氷穴が一列に並ぶ。 */
const art = (): string => `
<div class="home-hero" aria-hidden="true">
  ${treeArt().replace('spr tree-art', 'spr tree-art hero-tree')}
  ${tentArt().replace('spr tent-art', 'spr tent-art hero-tent')}
  ${campfireArt().replace('spr campfire-art', 'spr campfire-art hero-fire')}
  ${treeArt().replace('spr tree-art', 'spr tree-art hero-tree2')}
</div>`;

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const draw = (): void => {
    const total = store.total();
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <div class="home-art">${art()}</div>
          <h1 class="home-title">テントむら</h1>
          <p class="home-sub">木の となりに テントを たてよう</p>
          <div class="home-buttons">
            <button class="home-btn primary resume-btn" type="button">${total > 0 ? 'つづきから' : 'はじめる'}</button>
            <button class="home-btn select-btn" type="button">ステージを えらぶ</button>
          </div>
          <p class="home-progress">★ ${total} / ${ALL_LEVELS.length * 3}</p>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
  };
  draw();
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.resume-btn')) deps.go({ screen: 'play', levelId: store.firstUncleared() });
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.dev-pill')) openDevSheet(store, draw);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
