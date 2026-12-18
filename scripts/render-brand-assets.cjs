const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const brand = require('../src/features/theme/brandColors.json');

// Render the leaf, growth bars, and orbit at the safe-area sizes used by the launchers.
const symbol = (colors) => `
  <path fill="${colors.leaf}" d="M24 65C14 33 46 10 88 13 74 18 69 48 49 53 40 55 31 53 24 65Z"/>
  <path fill="${colors.detail}" d="M24 65C29 48 49 36 71 26 49 42 36 54 24 65Z"/>
  <path fill="${colors.arrow}" d="M66 55 78 42 74 38 91 34 88 51 83 47 71 60Z"/>
  <rect x="34" y="64" width="10" height="15" rx="2.4" fill="${colors.leaf}"/>
  <rect x="48" y="58" width="10" height="23" rx="2.4" fill="${colors.leaf}"/>
  <rect x="62" y="51" width="10" height="27" rx="2.4" fill="${colors.leaf}"/>
  <path fill="${colors.arrow}" d="M25 51C10 64 20 85 42 89 65 94 90 78 89 57 83 73 65 84 45 82 28 81 19 68 25 51Z"/>
`;

const color = { leaf: brand.primary, detail: brand.secondary, arrow: brand.black };
const onPink = { leaf: brand.secondary, detail: brand.black, arrow: brand.secondary };
const onBlack = { leaf: brand.primary, detail: brand.black, arrow: brand.secondary };
const mask = { leaf: brand.secondary, detail: brand.secondary, arrow: brand.secondary };
const temporary = mkdtempSync(path.join(tmpdir(), 'growfi-brand-'));

function render(name, size, mark, options = {}) {
  const { background, inset = 0 } = options;
  const scale = 1 - 2 * inset / 100;
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    ${background ? `<rect width="100" height="100" fill="${background}"/>` : ''}
    <g transform="translate(${inset} ${inset}) scale(${scale})">${symbol(mark)}</g>
  </svg>`;
  const input = path.join(temporary, 'mark.svg');
  writeFileSync(input, source);
  execFileSync('rsvg-convert', [
    '--width', String(size), '--height', String(size),
    '--output', path.join(__dirname, '..', 'assets', name),
    input,
  ]);
}

try {
  render('growfi-icon-pink.png', 1024, onPink, { background: brand.primary, inset: 8 });
  render('growfi-adaptive-pink.png', 432, onPink, { inset: 18 });
  render('growfi-adaptive-mono.png', 432, mask, { inset: 18 });
  render('growfi-favicon-pink.png', 48, color);
  render('growfi-splash-pink.png', 1024, onBlack);
} finally {
  rmSync(temporary, { recursive: true });
}
