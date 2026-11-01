import { describe, expect, it } from 'vitest';
import { cameraPose } from './cameraViews';
import { stadiumLayout } from './GenericStadium';
import { stadiumSpec } from './stadiumSpec';

const layout = stadiumLayout(stadiumSpec('LARGE', false, { primary: '#000000', secondary: null }));
const dist = (p: [number, number, number]) => Math.hypot(...p);

describe('vistas do estádio', () => {
  it('em tela em pé a visão geral se afasta para caber o estádio', () => {
    const wide = cameraPose('overview', layout, 1.6).position;
    const tall = cameraPose('overview', layout, 0.46).position;
    expect(dist(tall)).toBeGreaterThan(dist(wide) * 1.8);
  });

  it('a beira do campo fica na altura de uma pessoa; a arquibancada, acima do último anel', () => {
    expect(cameraPose('pitch', layout).position[1]).toBeLessThan(0.3);
    expect(cameraPose('stands', layout).position[1]).toBeGreaterThan(layout.top);
  });
});
