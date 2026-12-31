import { PITCH } from './stadiumSpec';
import type { StadiumLayout } from './layout';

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
export const overviewReach = (layout: StadiumLayout) =>
  4 + Math.max(layout.outerW, layout.outerH * 1.25) * 0.62;

/**
 * Posições de câmera do visualizador (unidade: 1 = 10 m; origem no centro do campo).
 * `aspect` (largura/altura da tela): em tela em pé o estádio precisa de mais
 * distância para caber de lado a lado.
 */
export function cameraPose(view: CameraView, layout: StadiumLayout, aspect = 1.6): CameraPose {
  const fit = aspect < 1.2 ? Math.pow(1.2 / aspect, 0.95) : 1;
  switch (view) {
    case 'overview': {
      const r = overviewReach(layout) * 1.08 * fit;
      // de lado, um pouco alto: dá para ver o campo por cima da cobertura
      return { position: [r * 0.38, r * 0.55, r * 1.12], target: [0, 0.2, 0] };
    }
    case 'stands':
      // no alto da tribuna oposta, olhando a principal
      return { position: layout.standsEye, target: [0, 0, -0.6] };
    case 'pitch':
      // perto da bandeirinha de escanteio, na altura de uma pessoa em pé
      return {
        position: [PITCH.length / 2 - 0.6, 0.18, PITCH.width / 2 + 0.5],
        target: [0, 0.25, -0.5],
      };
  }
}
