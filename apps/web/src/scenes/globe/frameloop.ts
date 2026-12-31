/**
 * Quando o globo precisa desenhar sem parar: só com o giro automático ligado
 * (tela inicial, sem foco e sem movimento reduzido). Parado, ele desenha sob
 * demanda: ao arrastar, no voo da câmera, no hover e quando os dados mudam.
 * Assim não gasta GPU nem bateria à toa, justamente de quem pediu menos movimento.
 */
export function globeFrameloop({
  paused,
  spin,
  reducedMotion,
  focused,
}: {
  paused: boolean;
  spin: boolean;
  reducedMotion: boolean;
  focused: boolean;
}): 'always' | 'demand' | 'never' {
  if (paused) return 'never';
  return spin && !reducedMotion && !focused ? 'always' : 'demand';
}
