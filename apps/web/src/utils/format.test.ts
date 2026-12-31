import { describe, expect, it } from 'vitest';
import {
  formatCoords,
  formatKickoff,
  formatMinute,
  initials,
  statusLabel,
  placeLabel,
  addDays,
  addMonths,
  formatDayTitle,
  formatMonthTitle,
  monthGrid,
  todayLocal,
  countryName,
} from './format';

describe('formatação', () => {
  it('converte o horário UTC para o fuso do usuário', () => {
    // 00:30 UTC do dia 23 = 21:30 do dia 22 em Brasília
    const { date, time } = formatKickoff('2024-06-23T00:30:00.000Z', 'America/Sao_Paulo');
    expect(time).toBe('21:30');
    expect(date).toContain('22');
  });

  it('formata minuto com acréscimos', () => {
    expect(formatMinute(45, 3)).toBe("45+3'");
    expect(formatMinute(67, null)).toBe("67'");
    expect(formatMinute(null, null)).toBe('');
  });

  it('coordenadas no formato de atlas', () => {
    expect(formatCoords(-22.9068, -43.1729)).toBe('22°54′ S, 43°10′ O');
    expect(formatCoords(41.9, 12.5)).toBe('41°54′ N, 12°30′ L');
    expect(formatCoords(-15.9999, 0)).toBe('16°00′ S, 0°00′ L');
  });

  it('traduz status e gera iniciais', () => {
    expect(statusLabel('FINISHED')).toBe('Encerrado');
    expect(initials('Vasco da Gama')).toBe('VG');
    expect(initials('São Paulo')).toBe('SP');
  });
});

describe('placeLabel', () => {
  it('não repete o nome quando cidade e estado coincidem', () => {
    expect(placeLabel('Rio de Janeiro', 'Rio de Janeiro')).toBe('Rio de Janeiro');
    expect(placeLabel('Niterói', 'Rio de Janeiro')).toBe('Niterói, Rio de Janeiro');
    expect(placeLabel(null, 'Bahia')).toBe('Bahia');
  });
});

describe('datas da agenda', () => {
  it('soma dias e meses sem cair em datas inválidas', () => {
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2024-01-15', -1)).toBe('2023-12-15');
  });

  it('títulos por extenso', () => {
    expect(formatDayTitle('2024-06-22')).toBe('Sábado, 22 de junho de 2024');
    expect(formatMonthTitle('2024-06-22')).toBe('Junho de 2024');
  });

  it('calendário começa no domingo e completa as semanas', () => {
    const weeks = monthGrid('2024-06-10'); // junho/2024 começa num sábado
    expect(weeks[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(weeks[0][6]).toBe('2024-06-01');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
  });

  it('hoje no formato AAAA-MM-DD', () => {
    expect(todayLocal(new Date(2024, 5, 2, 23, 59))).toBe('2024-06-02');
  });
});

describe('countryName (modo leve, sem mapa)', () => {
  it('traduz o código e recusa o que não existe', () => {
    expect(countryName('BR')).toBe('Brasil');
    expect(countryName('gb')).toBe('Reino Unido');
    expect(countryName('XX')).toBeNull();
    expect(countryName('BRA')).toBeNull();
  });
});
