// 盤の部品の絵。コード製の SVG（ChatGPT の画像生成につながらなかったため。つながったら assets-src → PNG に差し替える）。
// どれも 100x100 の中に描く。足もとは下寄り。

const svg = (cls: string, body: string): string =>
  `<svg class="spr ${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${body}</svg>`;

/** 木。 */
export const treeArt = (): string =>
  svg(
    'tree-art',
    `<ellipse cx="50" cy="90" rx="26" ry="5.5" fill="#2c4a2a" opacity=".22"/>
     <rect x="44" y="64" width="12" height="25" rx="3" fill="#8a5a3a"/>
     <rect x="44" y="64" width="5" height="25" rx="2.5" fill="#a46f48"/>
     <circle cx="50" cy="40" r="28" fill="#3f9a4e"/>
     <circle cx="33" cy="52" r="18" fill="#3f9a4e"/>
     <circle cx="67" cy="52" r="18" fill="#3f9a4e"/>
     <circle cx="42" cy="32" r="16" fill="#58b865"/>
     <circle cx="30" cy="48" r="10" fill="#58b865"/>
     <circle cx="60" cy="26" r="5" fill="#7fd08a" opacity=".8"/>
     <circle cx="62" cy="52" r="3.4" fill="#e5484d"/><circle cx="40" cy="58" r="3" fill="#e5484d"/>`,
  );

/** テント。 */
export const tentArt = (): string =>
  svg(
    'tent-art',
    `<ellipse cx="50" cy="88" rx="38" ry="6" fill="#2c4a2a" opacity=".22"/>
     <path d="M8 86 L50 14 L92 86 Z" fill="#ff8a4c"/>
     <path d="M50 14 L92 86 L66 86 Z" fill="#f06f33"/>
     <path d="M50 14 L8 86 L22 86 Z" fill="#ffa874"/>
     <path d="M50 44 L66 86 L34 86 Z" fill="#7a3d1e"/>
     <path d="M50 44 L50 86" stroke="#5a2a12" stroke-width="2"/>
     <path d="M50 14 L50 6" stroke="#8a5a3a" stroke-width="3" stroke-linecap="round"/>
     <path d="M50 6 L62 10 L50 14 Z" fill="#e5484d"/>`,
  );

/** 草（ここにはテントが無い、の印）。 */
export const grassArt = (): string =>
  svg(
    'grass-art',
    `<path d="M26 78 C24 62 28 50 34 42 C36 54 38 66 38 78 Z" fill="#7fd08a"/>
     <path d="M40 80 C38 56 46 38 52 28 C56 44 58 62 54 80 Z" fill="#58b865"/>
     <path d="M58 78 C60 64 66 52 74 46 C74 58 72 68 68 78 Z" fill="#7fd08a"/>
     <path d="M30 80 L72 80" stroke="#3f9a4e" stroke-width="3" stroke-linecap="round"/>`,
  );

/** たき火の炎（クリアで灯る）。 */
export const flameArt = (): string =>
  svg(
    'flame-art',
    `<path d="M50 8 C58 26 76 38 74 60 C72 78 60 90 50 90 C38 90 26 78 26 60 C26 46 36 40 38 28 C44 34 46 38 46 38 C46 28 46 18 50 8 Z" fill="#ff7a2e"/>
     <path d="M50 38 C56 50 64 56 62 68 C60 78 56 84 50 84 C44 84 38 78 38 68 C38 58 46 54 50 38 Z" fill="#ffc83d"/>
     <path d="M50 62 C54 68 56 72 54 78 C53 82 51 82 50 82 C48 82 46 80 46 76 C46 70 48 68 50 62 Z" fill="#fff3b0"/>`,
  );

/** たき火（薪 + 炎）。ホームの絵。 */
export const campfireArt = (): string =>
  svg(
    'campfire-art',
    `<ellipse cx="50" cy="90" rx="30" ry="5" fill="#2c4a2a" opacity=".22"/>
     <path d="M50 14 C58 30 74 40 72 60 C70 74 60 82 50 82 C40 82 30 74 28 60 C28 48 38 42 40 30 C46 36 47 38 47 38 C47 30 47 22 50 14 Z" fill="#ff7a2e"/>
     <path d="M50 44 C55 54 62 58 60 68 C59 75 55 79 50 79 C45 79 41 75 40 68 C40 60 47 57 50 44 Z" fill="#ffc83d"/>
     <rect x="22" y="78" width="56" height="9" rx="4.5" fill="#8a5a3a" transform="rotate(-8 50 82)"/>
     <rect x="22" y="78" width="56" height="9" rx="4.5" fill="#a46f48" transform="rotate(8 50 82)"/>`,
  );
