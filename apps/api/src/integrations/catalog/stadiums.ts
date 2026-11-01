/**
 * Coordenadas de estádios conhecidos. O provedor não informa coordenadas
 * (decisão D8); sem elas, todos os estádios de uma cidade cairiam no mesmo ponto.
 * Casamento por trecho do nome normalizado. Valores aproximados (precisão de ~200 m).
 */
export interface StadiumOverride {
  /** Trechos do nome normalizado; basta um bater. */
  match: string[];
  /** Nome de exibição (opcional). */
  name?: string;
  lat: number;
  lng: number;
  roof?: boolean;
}

export const STADIUM_OVERRIDES: StadiumOverride[] = [
  { match: ['cicero pompeu', 'morumbi'], name: 'Morumbis', lat: -23.6, lng: -46.7203 },
  { match: ['allianz parque'], name: 'Allianz Parque', lat: -23.5275, lng: -46.6788 },
  {
    match: ['neo quimica', 'arena corinthians'],
    name: 'Neo Química Arena',
    lat: -23.5453,
    lng: -46.4742,
  },
  {
    match: ['vila belmiro', 'urbano caldeira'],
    name: 'Vila Belmiro',
    lat: -23.9511,
    lng: -46.3389,
  },
  { match: ['maracana', 'jornalista mario filho'], name: 'Maracanã', lat: -22.9122, lng: -43.2302 },
  { match: ['sao januario'], name: 'São Januário', lat: -22.8908, lng: -43.2286 },
  { match: ['nilton santos', 'engenhao'], name: 'Nilton Santos', lat: -22.8932, lng: -43.2922 },
  { match: ['mineirao', 'magalhaes pinto'], name: 'Mineirão', lat: -19.8659, lng: -43.9711 },
  { match: ['arena mrv'], name: 'Arena MRV', lat: -19.9246, lng: -44.0045, roof: false },
  { match: ['independencia'], name: 'Independência', lat: -19.9089, lng: -43.9178 },
  { match: ['arena do gremio'], name: 'Arena do Grêmio', lat: -29.9739, lng: -51.1948 },
  { match: ['beira rio', 'jose pinheiro borda'], name: 'Beira-Rio', lat: -30.0654, lng: -51.2358 },
  {
    match: ['ligga arena', 'arena da baixada', 'joaquim americo'],
    name: 'Ligga Arena',
    lat: -25.4482,
    lng: -49.2769,
    roof: true,
  },
  { match: ['couto pereira'], name: 'Couto Pereira', lat: -25.4211, lng: -49.2595 },
  {
    match: ['fonte nova', 'octavio mangabeira'],
    name: 'Arena Fonte Nova',
    lat: -12.9787,
    lng: -38.5043,
  },
  { match: ['barradao', 'manoel barradas'], name: 'Barradão', lat: -12.9269, lng: -38.4313 },
  { match: ['castelao'], name: 'Castelão', lat: -3.8071, lng: -38.5224 },
  { match: ['arena pantanal'], name: 'Arena Pantanal', lat: -15.6036, lng: -56.1206 },
  { match: ['antonio accioly'], name: 'Antônio Accioly', lat: -16.6629, lng: -49.2556 },
  { match: ['haile pinheiro', 'serrinha'], name: 'Hailé Pinheiro', lat: -16.6856, lng: -49.2167 },
  { match: ['heriberto hulse'], name: 'Heriberto Hülse', lat: -28.6801, lng: -49.3833 },
  { match: ['alfredo jaconi'], name: 'Alfredo Jaconi', lat: -29.1658, lng: -51.1803 },
  { match: ['nabi abi chedid'], name: 'Nabi Abi Chedid', lat: -22.9604, lng: -46.5432 },
  {
    match: ['ilha do retiro', 'adelmar da costa'],
    name: 'Ilha do Retiro',
    lat: -8.0628,
    lng: -34.9035,
  },
  { match: ['arena pernambuco'], name: 'Arena Pernambuco', lat: -8.0403, lng: -35.0081 },
  { match: ['mane garrincha'], name: 'Mané Garrincha', lat: -15.7835, lng: -47.8992 },
];
