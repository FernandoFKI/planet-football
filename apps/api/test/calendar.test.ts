import { describe, expect, it } from 'vitest';
import { countByLocalDay, daysBetween, localDate, localDayRange } from '../src/services/calendar';

const BRT = -180;

describe('datas no fuso do torcedor', () => {
  it('o dia 22 em Brasília vai das 03h UTC do dia 22 às 03h UTC do dia 23', () => {
    const { from, to } = localDayRange('2024-06-22', BRT);
    expect(from.toISOString()).toBe('2024-06-22T03:00:00.000Z');
    expect(to.toISOString()).toBe('2024-06-23T03:00:00.000Z');
  });

  it('jogo às 21h30 de Brasília conta no próprio dia', () => {
    expect(localDate(new Date('2024-06-23T00:30:00Z'), BRT)).toBe('2024-06-22');
    expect(localDate(new Date('2024-06-23T00:30:00Z'), 0)).toBe('2024-06-23');
  });

  it('agrupa por dia local e conta os ao vivo', () => {
    const days = countByLocalDay(
      [
        { scheduledAtUtc: new Date('2024-06-23T00:30:00Z'), live: false },
        { scheduledAtUtc: new Date('2024-06-22T19:00:00Z'), live: true },
        { scheduledAtUtc: new Date('2024-06-23T19:00:00Z'), live: false },
      ],
      BRT,
    );
    expect(days).toEqual([
      { date: '2024-06-22', count: 2, live: 1 },
      { date: '2024-06-23', count: 1, live: 0 },
    ]);
  });

  it('conta dias entre datas', () => {
    expect(daysBetween('2024-06-01', '2024-07-01')).toBe(30);
  });
});
