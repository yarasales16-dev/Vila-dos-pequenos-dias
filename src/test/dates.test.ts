import { describe, expect, it } from 'vitest';
import { addDays, eachDate, isLocalDate, localDateFromTimestamp, monthGrid, weekRange, weekday } from '../domain/dates';

describe('datas locais', () => {
  it('valida o formato e datas inexistentes', () => {
    expect(isLocalDate('2026-02-28')).toBe(true);
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('2026-2-3')).toBe(false);
    expect(isLocalDate(20260101)).toBe(false);
  });

  it('soma dias atravessando meses, anos e anos bissextos', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('usa o horário local, não UTC, para converter instantes', () => {
    const lateNight = new Date(2026, 9, 25, 23, 30).getTime();
    expect(localDateFromTimestamp(lateNight)).toBe('2026-10-25');
    const earlyMorning = new Date(2026, 9, 26, 0, 10).getTime();
    expect(localDateFromTimestamp(earlyMorning)).toBe('2026-10-26');
  });

  it('semana vai de domingo a sábado', () => {
    expect(weekday('2026-10-25')).toBe(0); // domingo
    expect(weekRange('2026-10-28')).toEqual({ start: '2026-10-25', end: '2026-10-31' });
    expect(weekRange('2026-10-25')).toEqual({ start: '2026-10-25', end: '2026-10-31' });
    expect(eachDate('2026-10-30', '2026-11-02')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
  });

  it('monta a grade mensal com semanas completas', () => {
    const grid = monthGrid('2026-10');
    expect(grid[0].slice(0, 4)).toEqual([null, null, null, null]); // 1º de outubro de 2026 é quinta
    expect(grid[0][4]).toBe('2026-10-01');
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
});
