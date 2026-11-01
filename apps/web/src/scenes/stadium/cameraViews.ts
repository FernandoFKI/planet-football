import { PITCH } from './stadiumSpec';
import type { StadiumLayout } from './GenericStadium';

export type CameraView = 'overview' | 'stands' | 'pitch';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export const VIEW_LABELS: Record<CameraView, string> = {
  overview: 'Visão geral',
  stands: 'Arquibancada',
  pitch: 'Beira do campo',
};

/** Distância da câmera na visão geral, proporcional ao tamanho do estádio. */
export const overviewReach = (layout: StadiumLayout) => 9 + layout.total * 1.6;

/** Posições de câmera do visualizador (unidade: 1 = 10 m; origem no centro do campo). */
/**
 * `aspect` (largura/altura da tela): em tela em pé o estádio precisa de mais
 * distância para caber de lado a lado.
 */
export function cameraPose(view: CameraView, layout: StadiumLayout, aspect = 1.6): CameraPose {
  const fit = aspect < 1.2 ? Math.pow(1.2 / aspect, 0.85) : 1;
  switch (view) {
    case 'overview': {
      const r = overviewReach(layout) * 1.12 * fit;
      // de lado, fora da diagonal das torres de refletores
      return { position: [r * 0.38, r * 0.6, r * 1.12], target: [0, 0, 0] };
    }
    case 'stands':
      // no meio do anel mais alto, atrás da linha lateral
      return {
        position: [1.2, layout.top + 0.45, PITCH.width / 2 + PITCH.margin + layout.total * 0.95],
        target: [0, 0, -0.6],
      };
    case 'pitch':
      // perto da bandeirinha de escanteio, na altura de uma pessoa em pé
      return {
        position: [PITCH.length / 2 - 0.6, 0.18, PITCH.width / 2 + 0.5],
        target: [0, 0.25, -0.5],
      };
  }
}
