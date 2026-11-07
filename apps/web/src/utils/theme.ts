/**
 * Tema claro/escuro. A escolha fica no localStorage; "sistema" segue o
 * prefers-color-scheme. O index.html aplica a mesma regra antes do React (para
 * não piscar o tema errado): mude os dois juntos.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_KEY = 'pf:tema';

/** Cor da barra do navegador (meta theme-color) = paper de cada tema. */
export const THEME_COLOR = { light: '#E9EDEF', dark: '#0E1823' } as const;

const CHOICES: ThemeChoice[] = ['system', 'light', 'dark'];

export function readThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return CHOICES.includes(v as ThemeChoice) ? (v as ThemeChoice) : 'system';
  } catch {
    return 'system';
  }
}

export function saveThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* armazenamento indisponível: vale só nesta visita */
  }
}

export const resolveTheme = (choice: ThemeChoice, systemDark: boolean) =>
  choice === 'dark' || (choice === 'system' && systemDark);

export const darkQuery = () =>
  typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)');

/** Aplica no <html> (data-theme, color-scheme via CSS) e na barra do navegador. */
export function applyTheme(dark: boolean) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light);
}
