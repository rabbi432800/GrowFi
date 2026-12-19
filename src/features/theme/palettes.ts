import brand from './brandColors.json';

export const surfaceRadius = 5;

const { primary: pink, secondary: white, black } = brand;

export type ThemeMode = 'light' | 'dark';

function palette(mode: ThemeMode) {
  const light = mode === 'light';
  const surface = light ? white : black;
  const ink = light ? black : white;

  return {
    primary: pink,
    onPrimary: white,
    background: surface,
    surface,
    ink,
    muted: ink,
    placeholder: light ? '#595959' : '#BDBDBD',
    chart: {
      income: light ? '#216443' : '#9DE3B8',
      savings: light ? '#215C9D' : '#9BC7FF',
      expense: pink,
      remaining: light ? '#595959' : '#BDBDBD',
      other: light ? '#80520A' : '#F7CA78',
    },
    border: ink,
    cardDivider: light ? '#EDEAE7' : '#292725',
    hero: light ? pink : black,
    heroText: white,
    heroLine: light ? white : pink,
    avatarSurface: black,
    coverScrim: `${black}B8`,
    bankTile: white,
    capsule: { background: white, border: pink, text: black, amount: black },
    accent: pink,
    control: surface,
    selected: pink,
    highlighted: surface,
    receivable: surface,
    payable: surface,
    walletTile: surface,
    storedTile: surface,
    storedInk: ink,
    success: ink,
    warning: ink,
    error: pink,
    stable: ink,
    icons: {
      information: light ? '#215C9D' : '#9BC7FF',
      transfer: light ? '#215C9D' : '#9BC7FF',
      report: light ? '#68459B' : '#D3BAFF',
      award: light ? '#80520A' : '#F7CA78',
      income: light ? '#216443' : '#9DE3B8',
      expense: light ? '#9F2836' : '#FFADB7',
      pulse: light ? '#176964' : '#91DAD4',
      dashboard: {
        transfer: light ? '#0868E7' : '#82B9FF',
        loans: light ? '#5534E8' : '#BBAAFF',
        shield: light ? '#087E81' : '#52CBD0',
        pulse: light ? '#B73576' : '#FF97C6',
        bloom: light ? '#4E9B29' : '#8FCE6B',
      },
    },
    navigationShadow: light ? `${black}26` : `${white}26`,
    sheetShadow: `${black}44`,
    blurScrim: `${black}30`,
    scrim: `${black}A6`,
    orbit: { outer: pink, inner: ink, track: ink, symbol: ink },
    garden: {
      leaves: [pink, ink, pink, pink, ink, pink],
      soil: ink, stem: ink, seed: pink, ripple: pink,
      coin: white, coinRim: pink, coinEdge: black, coinLight: pink,
    },
  };
}

export type Palette = ReturnType<typeof palette>;

export const palettes: Record<ThemeMode, Palette> = {
  light: palette('light'),
  dark: palette('dark'),
};

export const splashColors = {
  background: black,
  text: white,
  accent: pink,
};
