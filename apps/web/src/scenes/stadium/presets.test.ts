import { describe, expect, it } from 'vitest';
import { stadiumLayout } from './layout';
import { findPreset, normalizeName, PRESETS } from './presets';
import { PITCH, stadiumSpec } from './stadiumSpec';

const spec = (name: string, countryCode = 'BR', capacity = 45_000) =>
  stadiumSpec({
    name,
    capacity,
    stadiumType: 'LARGE',
    hasRoof: false,
    countryCode,
    colors: { primary: '#C8102E', secondary: '#000000' },
  });

describe('presets de estádios conhecidos', () => {
  it('normaliza acentos, apóstrofos e pontuação', () => {
    expect(normalizeName("St. James' Park")).toBe('st james park');
    expect(normalizeName('Estádio Cícero Pompeu de Toledo (Morumbi)')).toBe(
      'estadio cicero pompeu de toledo morumbi',
    );
  });

  it('acha pelo nome que o provedor manda', () => {
    const cases: [string, string][] = [
      ['Estadio Jornalista Mário Filho (Maracanã)', 'maracana'],
      ['Estádio Cícero Pompeu de Toledo', 'morumbi'],
      ['Morumbis', 'morumbi'],
      ['Allianz Parque', 'allianz-parque'],
      ['Neo Química Arena', 'neo-quimica-arena'],
      ['Arena Corinthians', 'neo-quimica-arena'],
      ['Estádio São Januário', 'sao-januario'],
      ['Estádio Governador Magalhães Pinto', 'mineirao'],
      ['Estádio Nilton Santos', 'nilton-santos'],
      ['Arena Fonte Nova', 'fonte-nova'],
      ['Estádio Urbano Caldeira', 'vila-belmiro'],
    ];
    for (const [name, id] of cases) expect(findPreset(name, 'BR')?.id, name).toBe(id);
    expect(findPreset('Anfield', 'GB')?.id).toBe('anfield');
    expect(findPreset("St. James' Park", 'GB')?.id).toBe('st-james-park');
  });

  it('estádios das ligas europeias e da Libertadores, pelo nome do provedor', () => {
    const cases: [string, string, string][] = [
      ['Estadio Santiago Bernabéu', 'ES', 'bernabeu'],
      ['Spotify Camp Nou', 'ES', 'camp-nou'],
      ['Estadi Olímpic Lluís Companys', 'ES', 'montjuic'],
      ['Estadio Cívitas Metropolitano', 'ES', 'metropolitano'],
      ['Estadio Ramón Sánchez Pizjuán', 'ES', 'sanchez-pizjuan'],
      ['Estadio de Mestalla', 'ES', 'mestalla'],
      ['San Mamés Barria', 'ES', 'san-mames'],
      ['Estadio Benito Villamarín', 'ES', 'benito-villamarin'],
      ['Stadio Giuseppe Meazza', 'IT', 'san-siro'],
      ['Stadio Olimpico', 'IT', 'olimpico-roma'],
      ['Stadio Olimpico Grande Torino', 'IT', 'grande-torino'],
      ['Stadio Diego Armando Maradona', 'IT', 'maradona'],
      ['Allianz Stadium', 'IT', 'allianz-stadium'],
      ['Signal-Iduna-Park', 'DE', 'signal-iduna-park'],
      ['Allianz Arena', 'DE', 'allianz-arena'],
      ['Olympiastadion Berlin', 'DE', 'olympiastadion-berlin'],
      ['VELTINS-Arena', 'DE', 'veltins-arena'],
      ['Deutsche Bank Park', 'DE', 'deutsche-bank-park'],
      ['Parc des Princes', 'FR', 'parc-des-princes'],
      ['Orange Vélodrome', 'FR', 'velodrome'],
      ['Groupama Stadium', 'FR', 'groupama-stadium'],
      ['La Bombonera', 'AR', 'bombonera'],
      ['Estadio Alberto José Armando', 'AR', 'bombonera'],
      ['Estadio Mâs Monumental', 'AR', 'monumental'],
      ['Estadio Monumental Antonio Vespucio Liberti', 'AR', 'monumental'],
      ['Estadio Presidente Juan Domingo Perón', 'AR', 'cilindro'],
      ['Estadio Centenario', 'UY', 'centenario'],
    ];
    for (const [name, country, id] of cases) expect(findPreset(name, country)?.id, name).toBe(id);
    // nome parecido em outro país não pega o preset
    expect(findPreset('Allianz Stadium', 'AU')).toBeNull();
    expect(findPreset('Estadio Monumental José Fierro', 'AR')).toBeNull();
    expect(findPreset('Allianz Arena', 'IT')).toBeNull();
    // cada liga nova tem presets
    for (const c of ['ES', 'IT', 'DE', 'FR', 'AR'])
      expect(PRESETS.filter((p) => p.country === c).length, c).toBeGreaterThanOrEqual(3);
  });

  it('a forma geral dos presets novos', () => {
    expect(spec('Allianz Arena', 'DE').roof).toBe('ring');
    expect(spec('Stadio Olimpico', 'IT').plan).toBe('track');
    expect(spec('Olympiastadion Berlin', 'DE').openEnd).toBe(true);
    const dortmund = spec('Signal Iduna Park', 'DE', 81_000);
    expect(dortmund.archetype).toBe('english');
    expect(dortmund.cornerStands).toBe(true);
    // o fundo sul: um anel só, bem mais fundo que os outros
    expect(dortmund.stands?.left?.tiers).toHaveLength(1);
    expect(dortmund.stands!.left!.tiers[0].rows).toBeGreaterThan(18);
    const bombonera = spec('La Bombonera', 'AR', 54_000);
    expect(bombonera.stands?.main?.tiers[0].rows).toBeLessThan(6);
    expect(bombonera.stands?.opposite?.tiers).toHaveLength(3);
  });

  it('preset só vale no país dele', () => {
    expect(findPreset('Estadio Independencia', 'AR')).toBeNull();
    expect(findPreset('Estádio Independência', 'BR')?.id).toBe('independencia');
    expect(findPreset('Anfield', 'BR')).toBeNull();
    expect(findPreset('Estádio desconhecido', 'BR')).toBeNull();
  });

  it('ids únicos e trechos já normalizados', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) for (const m of p.match) expect(normalizeName(m)).toBe(m);
  });

  it('a forma geral de alguns presets', () => {
    const maracana = spec('Maracanã');
    expect([maracana.archetype, maracana.plan, maracana.roof, maracana.tiers.length]).toEqual([
      'classic',
      'oval',
      'ring',
      2,
    ]);
    const morumbi = spec('Morumbi');
    expect(morumbi.roof).toBe('none');
    expect(morumbi.lights).toBe('rim');
    expect(spec('Allianz Parque').archetype).toBe('arena');
    expect(spec('Arena Fonte Nova').openEnd).toBe(true);
    expect(spec('Nilton Santos').plan).toBe('track');
    expect(spec('Anfield', 'GB').stands?.left?.tiers[0].rows).toBeGreaterThan(14);
  });

  it('todo preset gera uma planta válida, com o campo inteiro livre', () => {
    for (const p of PRESETS) {
      const layout = stadiumLayout(spec(p.match[0], p.country));
      expect(layout.inner.a, p.id).toBeGreaterThan(PITCH.length / 2);
      expect(layout.inner.b, p.id).toBeGreaterThan(PITCH.width / 2);
      expect(layout.top, p.id).toBeGreaterThan(0.5);
      expect(layout.screens.length, p.id).toBeGreaterThan(0);
      expect(layout.spots.length, p.id).toBeGreaterThan(0);
      expect(layout.spots.length, p.id).toBeLessThanOrEqual(4);
      expect(layout.standsEye.every(Number.isFinite), p.id).toBe(true);
      for (const s of layout.sections) {
        if (s.roof) expect(s.roof.dIn, p.id).toBeLessThan(s.roof.dOut);
        for (const [x, z] of s.path.pts) {
          // nenhuma arquibancada começa dentro do campo
          const inside = Math.abs(x) < PITCH.length / 2 && Math.abs(z) < PITCH.width / 2;
          expect(inside, p.id).toBe(false);
        }
      }
    }
  });
});
