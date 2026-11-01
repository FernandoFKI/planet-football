/**
 * Paleta do globo político de mesa. Países em tons de papel colorido,
 * vizinhos sempre diferentes; oceano azul acinzentado.
 */
export const globeTheme = {
  ocean: '#5E89AC',
  /** Seis tons pastel para países (índice vindo da coloração de mapa). */
  lands: ['#EBD3A0', '#E7B9A6', '#C5D9A9', '#D2C2E3', '#F0E09E', '#B5D3CD'],
  /** Países fora de foco quando um país está aberto. */
  landMuted: '#DCE2E1',
  /** Estados: tons mais vivos do mesmo papel. */
  regions: ['#E9C77F', '#E4A48C', '#AFCF8C', '#C1ABDD', '#EED577', '#98C5BC'],
  ink: '#16232D',
  /** Linhas vetoriais: cor + opacidade (THREE.Color não aceita rgba). */
  borderOpacity: 0.32,
  coastOpacity: 0.5,
  regionBorder: '#FFFFFF',
  hoverFill: '#FFFFFF',
  pin: '#D2452F',
};

export const landColor = (i: number) => globeTheme.lands[i % globeTheme.lands.length];
export const regionColor = (i: number) => globeTheme.regions[i % globeTheme.regions.length];
