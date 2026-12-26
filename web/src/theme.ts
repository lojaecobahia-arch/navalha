import { createTheme } from '@mui/material/styles';
import { ptBR } from '@mui/material/locale';

/** Temas de barbearia que a barbearia pode escolher em Minha Empresa › Aparência. */
export const TEMAS = {
  classico: {
    nome: 'Clássico', descricao: 'Couro, latão e creme de barbearia tradicional.',
    cafe: '#1E1915', cafe2: '#2A231D', couro: '#8B5A2B', latao: '#C9A14A', creme: '#F5EFE6', borda: '#E6DCCD',
    papel: '#FFFDF9', texto: '#241D18', texto2: '#75685B', poste: ['#A3322B', '#1F3550'],
  },
  verde: {
    nome: 'Verde Inglês', descricao: 'Verde-garrafa das cadeiras de couro, com detalhes dourados.',
    cafe: '#13241D', cafe2: '#1C3329', couro: '#1F5C46', latao: '#C9A14A', creme: '#F1F0E8', borda: '#DDDCCF',
    papel: '#FFFEFA', texto: '#1A2420', texto2: '#5F6B64', poste: ['#A3322B', '#1F3550'],
  },
  bordo: {
    nome: 'Bordô Vintage', descricao: 'Vinho escuro e dourado claro, ar de salão antigo.',
    cafe: '#241318', cafe2: '#331C22', couro: '#7A2E3A', latao: '#D9B26F', creme: '#F7F0EA', borda: '#E8D9CF',
    papel: '#FFFCFA', texto: '#2A1A1D', texto2: '#7A666A', poste: ['#7A2E3A', '#2A2A2A'],
  },
  grafite: {
    nome: 'Grafite e Cobre', descricao: 'Moderno: preto grafite, cobre e cinza claro.',
    cafe: '#16181B', cafe2: '#22262A', couro: '#A4562A', latao: '#D7925A', creme: '#F2F2F0', borda: '#E0DFDC',
    papel: '#FFFFFF', texto: '#1C1E21', texto2: '#6A6E73', poste: ['#A4562A', '#16181B'],
  },
} as const;
export type ChaveTema = keyof typeof TEMAS;
export type Aparencia = { tema: ChaveTema; botao: string | null };

/** Cores sugeridas para os botões (além da cor do próprio tema). */
export const CORES_BOTAO = ['#8B5A2B', '#1F5C46', '#7A2E3A', '#A4562A', '#1F3550', '#3E3A36', '#2E7D5B', '#6B4E9B'];

export const CHAVE_APARENCIA = 'navalha_aparencia';

export function lerAparencia(): Aparencia {
  try {
    const a = JSON.parse(localStorage.getItem(CHAVE_APARENCIA) || '{}');
    return { tema: a.tema in TEMAS ? a.tema : 'classico', botao: /^#[0-9a-f]{6}$/i.test(a.botao || '') ? a.botao : null };
  } catch { return { tema: 'classico', botao: null }; }
}

// ---- utilitários de cor ----
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const misturar = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h: string) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Contraste entre duas cores (1 a 21). */
export const contraste = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const textoSobre = (fundo: string) => (contraste(fundo, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#1A1A1A');

/** Monta as cores efetivas de uma aparência (tema + cor dos botões, se escolhida). */
export function coresDe(a: Aparencia) {
  const t = TEMAS[a.tema];
  const prim = a.botao || t.couro;
  return {
    ...t, couro: prim,
    primariaEscura: misturar(prim, '#000000', 0.22), primariaMedia: misturar(prim, '#FFFFFF', 0.25), primariaClaro: misturar(prim, '#FFFFFF', 0.86),
    textoBotao: textoSobre(prim),
  };
}

const AP = lerAparencia();
const C = coresDe(AP);

/** Cores da marca em uso (lidas uma vez ao abrir o sistema). */
export const MARCA = {
  cafe: C.cafe, cafe2: C.cafe2, couro: C.couro, latao: C.latao, creme: C.creme, borda: C.borda,
  vermelho: C.poste[0], marinho: C.poste[1], serif: 'Fraunces, Georgia, serif',
};

export const faixaPoste = (p: readonly string[], fundo = '#F5EFE6') =>
  `repeating-linear-gradient(-45deg, ${p[0]} 0 7px, ${fundo} 7px 14px, ${p[1]} 14px 21px, ${fundo} 21px 28px)`;
/** Faixa listrada do poste de barbeiro. */
export const FAIXA_POSTE = faixaPoste(C.poste);

// Variáveis CSS usadas pelas telas (botões, chips e realces seguem a cor escolhida).
if (typeof document !== 'undefined') {
  const s = document.documentElement.style;
  s.setProperty('--nv-primaria', C.couro);
  s.setProperty('--nv-primaria-escura', C.primariaEscura);
  s.setProperty('--nv-primaria-media', C.primariaMedia);
  s.setProperty('--nv-primaria-claro', C.primariaClaro);
  s.setProperty('--nv-destaque-rgb', rgb(C.latao).join(','));
}

export const theme = createTheme(
  {
    palette: {
      primary: { main: C.couro, dark: C.primariaEscura, light: C.primariaMedia, contrastText: C.textoBotao },
      secondary: { main: C.latao, contrastText: C.cafe },
      success: { main: '#1F9D63' },
      error: { main: '#E5484D' },
      warning: { main: '#E8930C' },
      background: { default: C.creme, paper: C.papel },
      text: { primary: C.texto, secondary: C.texto2 },
      divider: C.borda,
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: 'Manrope, system-ui, sans-serif',
      h3: { fontFamily: MARCA.serif, fontWeight: 700 },
      h4: { fontFamily: MARCA.serif, fontWeight: 700, letterSpacing: -0.3 },
      h5: { fontFamily: MARCA.serif, fontWeight: 700 },
      h6: { fontFamily: MARCA.serif, fontWeight: 600 },
      subtitle1: { fontWeight: 700 },
      button: { textTransform: 'none', fontWeight: 700, letterSpacing: 0.2 },
    },
    components: {
      MuiCssBaseline: { styleOverrides: { body: { backgroundColor: C.creme } } },
      MuiCard: { styleOverrides: { root: { border: `1px solid ${C.borda}`, boxShadow: '0 1px 0 rgba(60,40,20,.04), 0 6px 18px -12px rgba(60,40,20,.18)' } } },
      MuiPaper: { styleOverrides: { outlined: { borderColor: C.borda } } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { borderRadius: 6 }, containedPrimary: { boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.18)' } },
      },
      MuiChip: { styleOverrides: { root: { borderRadius: 6, fontWeight: 600 } } },
      MuiOutlinedInput: { styleOverrides: { root: { backgroundColor: C.papel }, notchedOutline: { borderColor: misturar(C.borda, '#000000', 0.06) } } },
      // Telas estreitas: a tabela rola de lado dentro do cartão em vez de cortar as colunas
      MuiTable: { styleOverrides: { root: { '@media (max-width:1199.95px)': { display: 'block', overflowX: 'auto' } } } },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: misturar(C.borda, '#FFFFFF', 0.35) },
          head: { fontWeight: 700, color: C.texto2, backgroundColor: misturar(C.creme, '#FFFFFF', 0.5), textTransform: 'uppercase', fontSize: 12, letterSpacing: 0.6 },
        },
      },
      MuiTabs: { defaultProps: { variant: 'scrollable', scrollButtons: 'auto', allowScrollButtonsMobile: true } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 700 } } },
      MuiDialog: { styleOverrides: { paper: { backgroundColor: C.papel, '@media (max-width:599.95px)': { margin: 12, maxWidth: 'calc(100% - 24px)', width: 'calc(100% - 24px)' } } } },
    },
  },
  ptBR,
);
