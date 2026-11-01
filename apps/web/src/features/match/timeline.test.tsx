import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { MatchEventDTO } from '@pf/shared';
import { EventTimeline } from './EventTimeline';

const ev = (p: Partial<MatchEventDTO>): MatchEventDTO => ({
  id: Math.random(),
  type: 'GOAL',
  detail: 'Normal Goal',
  minute: 10,
  extraMinute: null,
  status: 'VALID',
  side: 'home',
  player: { id: 1, name: 'André Silva' },
  assist: null,
  ...p,
});

describe('EventTimeline', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <EventTimeline
        events={[
          ev({ minute: 10, assist: { id: 2, name: 'Rodrigo Nestor' } }),
          ev({
            minute: 45,
            extraMinute: 3,
            type: 'OWN_GOAL',
            player: { id: 3, name: 'A. Franco' },
          }),
          ev({
            minute: 46,
            type: 'SUBSTITUTION',
            side: 'away',
            player: { id: 4, name: 'J. Calleri' },
            assist: { id: 5, name: 'Wellington Rato' },
          }),
          ev({
            minute: 77,
            type: 'YELLOW',
            detail: 'Yellow Card (Argument)',
            player: { id: 6, name: 'Maicon' },
          }),
          ev({ minute: 88, status: 'CANCELLED', player: { id: 7, name: 'Vegetti' } }),
        ]}
      />
    </MemoryRouter>,
  );

  it('nomes levam à página do jogador', () => {
    expect(html).toContain('href="/player/5"'); // quem entra na substituição
    expect(html).toContain('href="/player/3"');
  });

  it('separa os tempos e mostra acréscimos', () => {
    expect(html).toContain('Intervalo');
    expect(html.indexOf("45+3'")).toBeLessThan(html.indexOf('Intervalo'));
  });

  it('descreve cada tipo de lance', () => {
    expect(html).toContain('assistência de Rodrigo Nestor');
    expect(html).toContain('gol contra');
    expect(html).toContain('Wellington Rato');
    expect(html).toContain('sai J. Calleri');
    expect(html).toContain('reclamação');
  });

  it('gol anulado aparece riscado', () => {
    expect(html).toContain('anulado');
    expect(html).toContain('line-through');
  });
});
