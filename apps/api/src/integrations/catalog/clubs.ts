/**
 * Ajustes editoriais de clubes. O provedor manda nomes sem acento
 * ("Sao Paulo", "Vasco DA Gama") e não informa cores oficiais.
 * Chave: nome do provedor normalizado (normalizeName).
 */
export interface ClubOverride {
  name: string;
  shortName: string;
  primary: string;
  secondary: string;
  text: string;
}

const c = (name: string, shortName: string, primary: string, secondary: string, text: string) => ({
  name,
  shortName,
  primary,
  secondary,
  text,
});

export const CLUB_OVERRIDES: Record<string, ClubOverride> = {
  // Série A 2024
  'athletico paranaense': c(
    'Athletico Paranaense',
    'Athletico-PR',
    '#C8102E',
    '#000000',
    '#FFFFFF',
  ),
  'atletico paranaense': c('Athletico Paranaense', 'Athletico-PR', '#C8102E', '#000000', '#FFFFFF'),
  'atletico goianiense': c('Atlético Goianiense', 'Atlético-GO', '#D50000', '#000000', '#FFFFFF'),
  'atletico mg': c('Atlético Mineiro', 'Atlético-MG', '#000000', '#FFFFFF', '#FFFFFF'),
  'atletico mineiro': c('Atlético Mineiro', 'Atlético-MG', '#000000', '#FFFFFF', '#FFFFFF'),
  bahia: c('Bahia', 'Bahia', '#0055A5', '#E30613', '#FFFFFF'),
  botafogo: c('Botafogo', 'Botafogo', '#000000', '#FFFFFF', '#FFFFFF'),
  corinthians: c('Corinthians', 'Corinthians', '#FFFFFF', '#000000', '#000000'),
  criciuma: c('Criciúma', 'Criciúma', '#FFD200', '#000000', '#000000'),
  cruzeiro: c('Cruzeiro', 'Cruzeiro', '#003DA5', '#FFFFFF', '#FFFFFF'),
  cuiaba: c('Cuiabá', 'Cuiabá', '#00843D', '#FFD200', '#FFFFFF'),
  flamengo: c('Flamengo', 'Flamengo', '#C8102E', '#000000', '#FFFFFF'),
  fluminense: c('Fluminense', 'Fluminense', '#7A1E3A', '#00613C', '#FFFFFF'),
  fortaleza: c('Fortaleza', 'Fortaleza', '#0033A0', '#E30613', '#FFFFFF'),
  'fortaleza ec': c('Fortaleza', 'Fortaleza', '#0033A0', '#E30613', '#FFFFFF'),
  gremio: c('Grêmio', 'Grêmio', '#0D80BF', '#000000', '#FFFFFF'),
  internacional: c('Internacional', 'Internacional', '#E30613', '#FFFFFF', '#FFFFFF'),
  juventude: c('Juventude', 'Juventude', '#00843D', '#FFFFFF', '#FFFFFF'),
  palmeiras: c('Palmeiras', 'Palmeiras', '#006437', '#FFFFFF', '#FFFFFF'),
  'rb bragantino': c('Red Bull Bragantino', 'Bragantino', '#FFFFFF', '#D50032', '#001E3C'),
  'red bull bragantino': c('Red Bull Bragantino', 'Bragantino', '#FFFFFF', '#D50032', '#001E3C'),
  'sao paulo': c('São Paulo', 'São Paulo', '#FFFFFF', '#D4001C', '#000000'),
  'vasco da gama': c('Vasco da Gama', 'Vasco', '#000000', '#FFFFFF', '#FFFFFF'),
  vitoria: c('Vitória', 'Vitória', '#E30613', '#000000', '#FFFFFF'),
  // Outros frequentes
  santos: c('Santos', 'Santos', '#FFFFFF', '#000000', '#000000'),
  sport: c('Sport', 'Sport', '#E30613', '#000000', '#FFFFFF'),
  'sport recife': c('Sport', 'Sport', '#E30613', '#000000', '#FFFFFF'),
  ceara: c('Ceará', 'Ceará', '#000000', '#FFFFFF', '#FFFFFF'),
  mirassol: c('Mirassol', 'Mirassol', '#FFD200', '#00843D', '#000000'),
  goias: c('Goiás', 'Goiás', '#00843D', '#FFFFFF', '#FFFFFF'),
  coritiba: c('Coritiba', 'Coritiba', '#00613C', '#FFFFFF', '#FFFFFF'),
  'america mineiro': c('América Mineiro', 'América-MG', '#00843D', '#000000', '#FFFFFF'),
  avai: c('Avaí', 'Avaí', '#0055A5', '#FFFFFF', '#FFFFFF'),
  chapecoense: c('Chapecoense', 'Chapecoense', '#00843D', '#FFFFFF', '#FFFFFF'),
  'chapecoense af': c('Chapecoense', 'Chapecoense', '#00843D', '#FFFFFF', '#FFFFFF'),
};
