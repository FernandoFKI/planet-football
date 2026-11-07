import { describe, expect, it } from 'vitest';
import {
  compareStadiums,
  distanceMeters,
  findSameStadium,
  groupDuplicates,
  isSuspect,
  similarNames,
  stadiumKey,
} from '../src/ingestion/stadiumMatch';

const morumbi = { id: 8, name: 'Morumbi', cityId: 1, lat: -23.6, lng: -46.7203, matchCount: 0 };
const morumbis = {
  id: 24,
  name: 'MorumBIS',
  cityId: 1,
  lat: -23.6008,
  lng: -46.7207,
  matchCount: 18,
};
const allianz = {
  id: 3,
  name: 'Allianz Parque',
  cityId: 1,
  lat: -23.5275,
  lng: -46.6788,
  matchCount: 19,
};

describe('nomes de estádio', () => {
  it('ignora acentos, maiúsculas e palavras genéricas', () => {
    expect(stadiumKey('Estádio do Morumbi')).toBe('morumbi');
    expect(stadiumKey('Arena')).toBe('arena');
  });

  it('acha parecidos', () => {
    expect(similarNames('Morumbi', 'MorumBIS')).toBe(true);
    expect(similarNames('Estádio Jornalista Mário Filho', 'Estadio Jornalista Mario Filho')).toBe(
      true,
    );
    expect(similarNames('Arena da Baixada', 'Arena Baixada')).toBe(true);
  });

  it('não confunde estádios diferentes', () => {
    expect(similarNames('Morumbi', 'Allianz Parque')).toBe(false);
    expect(similarNames('Estádio Municipal X', 'Estádio Municipal Y')).toBe(false);
    expect(similarNames('Arena MRV', 'Arena Pantanal')).toBe(false);
  });
});

describe('distância', () => {
  it('mede em metros', () => {
    expect(distanceMeters(morumbi, morumbis)).toBeLessThan(150);
    expect(distanceMeters(morumbi, allianz)).toBeGreaterThan(8000);
  });
});

describe('mesmo estádio', () => {
  it('reaproveita o que está perto e tem nome parecido', () => {
    expect(findSameStadium(morumbis, [allianz, morumbi])?.id).toBe(8);
  });

  it('sem coordenadas, aceita nome parecido na mesma cidade', () => {
    const semPonto = { ...morumbi, lat: null, lng: null };
    expect(
      findSameStadium({ name: 'MorumBIS', cityId: 1, lat: null, lng: null }, [semPonto])?.id,
    ).toBe(8);
    expect(
      findSameStadium({ name: 'MorumBIS', cityId: 2, lat: null, lng: null }, [semPonto]),
    ).toBeNull();
  });

  it('não junta vizinhos de nome diferente nem homônimos longe', () => {
    const vizinho = { ...allianz, lat: -23.6003, lng: -46.7205 };
    expect(findSameStadium({ ...morumbis }, [vizinho])).toBeNull();
    const longe = { ...morumbi, lat: -22.9, lng: -43.2 };
    expect(findSameStadium({ ...morumbis }, [longe])).toBeNull();
  });

  it('agrupa e põe primeiro o de mais partidas', () => {
    const groups = groupDuplicates([morumbi, allianz, morumbis]);
    expect(groups.map((g) => g.map((s) => s.id))).toEqual([[24, 8]]);
  });

  it('marca como suspeito o que só está perto', () => {
    const vizinho = { ...allianz, lat: -23.6003, lng: -46.7205 };
    expect(isSuspect(compareStadiums(morumbi, vizinho))).toBe(true);
  });
});
