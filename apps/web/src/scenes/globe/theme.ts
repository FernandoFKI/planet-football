/**
 * Paleta do globo político de mesa. Países em tons de papel colorido,
 * vizinhos sempre diferentes; oceano azul acinzentado. À noite (tema escuro):
 * oceano azul-noite, os mesmos tons pastel mais apagados (misturados ~45% com o
 * azul-noite) e linhas claras sobre o fundo escuro.
 */
export interface GlobePalette {
  ocean: string;
  /** Seis tons pastel para países (índice vindo da coloração de mapa). */
  lands: string[];
  /** Países fora de foco quando um país está aberto. */
  landMuted: string;
  /** Estados: tons mais vivos do mesmo papel. */
  regions: string[];
  /** Fronteiras, litoral e contorno do selecionado. */
  ink: string;
  /** Linhas vetoriais: cor + opacidade (THREE.Color não aceita rgba). */
  borderOpacity: number;
  coastOpacity: number;
  regionBorder: string;
  /** Grade de meridianos e paralelos. */
  graticule: string;
  graticuleOpacity: number;
  hoverFill: string;
  hoverOpacity: number;
}

export const GLOBE_LIGHT: GlobePalette = {
  ocean: '#5E89AC',
  lands: ['#EBD3A0', '#E7B9A6', '#C5D9A9', '#D2C2E3', '#F0E09E', '#B5D3CD'],
  landMuted: '#DCE2E1',
  regions: ['#E9C77F', '#E4A48C', '#AFCF8C', '#C1ABDD', '#EED577', '#98C5BC'],
  ink: '#16232D',
  borderOpacity: 0.32,
  coastOpacity: 0.5,
  regionBorder: '#FFFFFF',
  graticule: '#FFFFFF',
  graticuleOpacity: 0.16,
  hoverFill: '#FFFFFF',
  hoverOpacity: 0.38,
};

export const GLOBE_DARK: GlobePalette = {
  ocean: '#1D3A57',
  lands: ['#8A836C', '#887570', '#758671', '#7D7A91', '#8D8A6B', '#6D8385'],
  landMuted: '#4C575F',
  regions: ['#988860', '#957268', '#748D68', '#7F779A', '#9B915B', '#668786'],
  // linhas mais claras que o fundo: a tinta vira giz
  ink: '#E7EDF2',
  borderOpacity: 0.4,
  coastOpacity: 0.55,
  regionBorder: '#C9D4DC',
  graticule: '#B9CCDD',
  graticuleOpacity: 0.18,
  hoverFill: '#FFFFFF',
  hoverOpacity: 0.22,
};

export const globePalette = (dark: boolean) => (dark ? GLOBE_DARK : GLOBE_LIGHT);

export const landColor = (p: GlobePalette, i: number) => p.lands[i % p.lands.length];
export const regionColor = (p: GlobePalette, i: number) => p.regions[i % p.regions.length];
