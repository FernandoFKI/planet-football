import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { LineupDTO, LineupPlayerDTO } from '@pf/shared';
import { playerPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { TabPanel, Tabs } from '../../components/Tabs';
import { textOn } from '../../utils/color';

/** "Guilherme Estrella" → "Estrella"; "P. Vegetti" → "Vegetti"; "David" → "David". */
export function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1 || name.length <= 11) return name;
  return parts[parts.length - 1];
}

/** Posição no campo (em %) a partir do grid "linha:coluna" da API. Linha 1 = goleiro. */
export function gridPosition(grid: string | null, rowsInTeam: number, colsInRow: number) {
  if (!grid) return null;
  const [row, col] = grid.split(':').map(Number);
  if (!row || !col) return null;
  const top = rowsInTeam > 1 ? 90 - ((row - 1) / (rowsInTeam - 1)) * 76 : 50;
  const left = ((col - 0.5) / colsInRow) * 100;
  return { top, left };
}

function Pitch({ lineup }: { lineup: LineupDTO }) {
  const rows = new Map<number, LineupPlayerDTO[]>();
  for (const p of lineup.starters) {
    const row = Number(p.grid?.split(':')[0]);
    if (row) rows.set(row, [...(rows.get(row) ?? []), p]);
  }
  const rowCount = Math.max(1, ...rows.keys());
  const kit = lineup.kitPrimaryColor ?? lineup.team.primaryColor ?? '#2E6B4A';
  const number = lineup.kitNumberColor ?? textOn(kit);

  return (
    <div className="relative mx-auto aspect-[68/90] w-full max-w-[22rem] overflow-hidden rounded-xl bg-[repeating-linear-gradient(0deg,#4E9A63_0,#4E9A63_10%,#55A36A_10%,#55A36A_20%)] shadow-inner">
      {/* marcações */}
      <div className="absolute inset-3 rounded-sm border-2 border-white/55" aria-hidden />
      <div className="absolute inset-x-3 top-1/2 border-t-2 border-white/55" aria-hidden />
      <div
        className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/55"
        aria-hidden
      />
      <div
        className="absolute bottom-3 left-1/2 h-[16%] w-[48%] -translate-x-1/2 border-2 border-b-0 border-white/55"
        aria-hidden
      />
      <div
        className="absolute top-3 left-1/2 h-[16%] w-[48%] -translate-x-1/2 border-2 border-t-0 border-white/55"
        aria-hidden
      />

      <ul>
        {lineup.starters.map((p) => {
          const row = Number(p.grid?.split(':')[0]);
          const pos = gridPosition(p.grid, rowCount, rows.get(row)?.length ?? 1);
          if (!pos) return null;
          return (
            <li
              key={p.playerId}
              className="absolute flex w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5"
              style={{ top: `${pos.top}%`, left: `${pos.left}%` }}
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold shadow-md ring-2 ring-white/80 tabular"
                style={{ background: kit, color: number }}
              >
                {p.number ?? ''}
              </span>
              <Link
                to={playerPath(p.playerId)}
                className="max-w-full truncate rounded bg-white/90 px-1 text-[11px] font-medium leading-tight text-ink hover:bg-white hover:underline"
              >
                {shortName(p.name)}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function LineupView({ home, away }: { home: LineupDTO | null; away: LineupDTO | null }) {
  const [side, setSide] = useState<'home' | 'away'>('home');
  const current = side === 'home' ? home : away;

  return (
    <div>
      <Tabs
        id="escalacao"
        label="Time"
        stretch
        className="mb-4 w-full"
        value={side}
        onChange={setSide}
        items={(['home', 'away'] as const)
          .filter((t) => (t === 'home' ? home : away))
          .map((t) => {
            const l = (t === 'home' ? home : away)!;
            return {
              id: t,
              label: (
                <span className="flex items-center justify-center gap-2">
                  <ClubCrest club={l.team} size={20} />
                  <span className="truncate">{l.team.shortName ?? l.team.name}</span>
                </span>
              ),
            };
          })}
      />

      {current && (
        <TabPanel id="escalacao" value={side}>
          <p className="mb-3 text-center text-[13.5px] text-muted">
            <span className="text-[17px] font-bold text-ink wdth-semi">
              {current.formation ?? '—'}
            </span>
            {current.coachName && <>, técnico {current.coachName}</>}
          </p>
          <Pitch lineup={current} />
          {current.substitutes.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-[15px] font-semibold text-ink">Reservas</h3>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[14px]">
                {current.substitutes.map((p) => (
                  <li key={p.playerId} className="flex gap-2 text-ink/90">
                    <span className="w-6 text-right text-muted tabular">{p.number ?? ''}</span>
                    <Link to={playerPath(p.playerId)} className="truncate hover:underline">
                      {p.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </TabPanel>
      )}
    </div>
  );
}
