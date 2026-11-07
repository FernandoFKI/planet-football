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

/** Texto legível sobre uma cor de fundo. */
export const textOn = (bg: string) => (luminance(bg) > 0.45 ? '#16232D' : '#FFFFFF');
