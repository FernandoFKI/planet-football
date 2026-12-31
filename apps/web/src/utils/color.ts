/** Luminância relativa de uma cor hex (0 preto, 1 branco). */
export function luminance(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Escolhe uma cor do clube que apareça sobre o fundo do tema: no claro evita
 * branco; no escuro evita preto e azul-marinho (que somem no papel escuro).
 */
export function readableColor(
  primary: string | null,
  secondary: string | null,
  fallback: string,
  dark = false,
) {
  for (const c of [primary, secondary])
    if (c && (dark ? luminance(c) > 0.1 : luminance(c) < 0.75)) return c;
  return fallback;
}

/** Tinta do tema (variável CSS): vale como cor reserva nos dois temas. */
export const INK = 'rgb(var(--pf-ink))';

/** Razão de contraste WCAG entre duas cores hex (1 a 21). */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Texto legível sobre uma cor de fundo: a tinta escura ou o branco, o que contrastar mais. */
export const textOn = (bg: string) =>
  contrast(bg, '#16232D') >= contrast(bg, '#FFFFFF') ? '#16232D' : '#FFFFFF';

/** Cor reserva de clube sem cor cadastrada: oceano escurecido (branco passa de 4,5:1). */
export const CLUB_FALLBACK = '#44708F';
