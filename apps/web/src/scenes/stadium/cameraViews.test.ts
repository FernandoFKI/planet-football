import { describe, expect, it } from 'vitest';
import { cameraPose } from './cameraViews';
import { stadiumLayout } from './layout';
import { stadiumSpec } from './stadiumSpec';
import { ATMOSPHERE, TIME_LABELS } from './timeOfDay';

const layout = stadiumLayout(
  stadiumSpec({
    stadiumType: 'LARGE',
    hasRoof: false,
    colors: { primary: '#000000', secondary: null },
  }),
);
const dist = (p: [number, number, number]) => Math.hypot(...p);

describe('vistas do estádio', () => {
  it('em tela em pé a visão geral se afasta para caber o estádio', () => {
    const wide = cameraPose('overview', layout, 1.6).position;
    const tall = cameraPose('overview', layout, 0.46).position;
    expect(dist(tall)).toBeGreaterThan(dist(wide) * 1.8);
    // a visão geral fica fora do estádio
    expect(dist(wide)).toBeGreaterThan(layout.extent.x);
  });

  it('a beira do campo fica na altura de uma pessoa; a arquibancada, no anel de cima', () => {
    expect(cameraPose('pitch', layout).position[1]).toBeLessThan(0.3);
    const eye = cameraPose('stands', layout).position;
    const opposite = layout.sections[0].tiers;
    expect(eye[1]).toBeGreaterThan(opposite[opposite.length - 1].h0);
    expect(eye[2]).toBeGreaterThan(layout.inner.b);
  });
});

describe('hora do dia', () => {
  it('dia apagado, noite acesa, fim de tarde no meio', () => {
    expect(ATMOSPHERE.day.floodlights).toBe(0);
    expect(ATMOSPHERE.night.floodlights).toBe(1);
    expect(ATMOSPHERE.dusk.floodlights).toBeGreaterThan(0);
    expect(ATMOSPHERE.dusk.floodlights).toBeLessThan(1);
    expect(TIME_LABELS.night).toBe('Noite');
    expect(ATMOSPHERE.night.sun).toBeNull();
  });
});
