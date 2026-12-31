import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeadersNote } from './Leaders';

describe('LeadersNote', () => {
  it('cita a fonte da lista oficial', () => {
    const html = renderToStaticMarkup(<LeadersNote official provider="API-Football" />);
    expect(html).toContain('Fonte: <span translate="no">API-Football</span>.');
    expect(html).not.toContain('Lista parcial');
  });

  it('avisa quando a lista oficial ficou parcial', () => {
    const html = renderToStaticMarkup(<LeadersNote official provider="API-Football" partial />);
    expect(html).toContain(
      'Lista parcial: a fonte tem dados inconsistentes para alguns jogadores.',
    );
  });

  it('lista contada pelos lances não fala em fonte', () => {
    expect(renderToStaticMarkup(<LeadersNote official={false} provider={null} />)).toContain(
      'Gols contra e lances anulados ficam de fora.',
    );
  });
});
