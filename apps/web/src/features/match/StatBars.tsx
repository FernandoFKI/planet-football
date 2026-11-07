import type { ClubSummaryDTO, MatchStatDTO } from '@pf/shared';
import { ClubCrest } from '../../components/ClubCrest';
import { useDisplay } from '../../app/display';
import { INK, readableColor } from '../../utils/color';

const LABEL: Record<string, string> = {
  possession: 'Posse de bola',
  xg: 'Gols esperados (xG)',
  shots: 'Finalizações',
  shots_on_target: 'No alvo',
  shots_off_target: 'Para fora',
  shots_blocked: 'Bloqueadas',
  shots_inside_box: 'De dentro da área',
  shots_outside_box: 'De fora da área',
  corners: 'Escanteios',
  offsides: 'Impedimentos',
  fouls: 'Faltas',
  yellow_cards: 'Cartões amarelos',
  red_cards: 'Cartões vermelhos',
  saves: 'Defesas do goleiro',
  passes: 'Passes',
  passes_accurate: 'Passes certos',
  pass_accuracy: 'Precisão dos passes',
};
const PERCENT = new Set(['possession', 'pass_accuracy']);

function fmt(type: string, v: number | null) {
  if (v === null) return '–';
  if (PERCENT.has(type)) return `${v}%`;
  if (type === 'xg') return XG.format(v);
  return String(v);
}

const XG = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function StatBars({
  stats,
  home,
  away,
}: {
  stats: MatchStatDTO[];
  home: ClubSummaryDTO;
  away: ClubSummaryDTO;
}) {
  const { dark } = useDisplay();
  const homeColor = readableColor(home.primaryColor, home.secondaryColor, INK, dark);
  let awayColor = readableColor(away.primaryColor, away.secondaryColor, '#5E89AC', dark);
  if (awayColor === homeColor) awayColor = '#9AA7B0';

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-ink">
        <span className="flex items-center gap-2">
          <ClubCrest club={home} size={20} />
          {home.shortName ?? home.name}
        </span>
        <span className="flex items-center gap-2">
          {away.shortName ?? away.name}
          <ClubCrest club={away} size={20} />
        </span>
      </div>
      <ul className="space-y-3.5">
        {stats.map((s) => {
          const h = s.home ?? 0;
          const a = s.away ?? 0;
          const total = h + a;
          const hp = total ? (h / total) * 100 : 50;
          return (
            <li key={s.statType}>
              <div className="mb-1 flex items-baseline justify-between text-[14px]">
                <span className={`tabular ${h > a ? 'font-bold text-ink' : 'text-muted'}`}>
                  {fmt(s.statType, s.home)}
                </span>
                <span className="text-[13px] text-muted">{LABEL[s.statType] ?? s.statType}</span>
                <span className={`tabular ${a > h ? 'font-bold text-ink' : 'text-muted'}`}>
                  {fmt(s.statType, s.away)}
                </span>
              </div>
              <div className="flex h-[5px] gap-[3px]" aria-hidden>
                <span
                  className="rounded-full"
                  style={{ width: `${hp}%`, background: total ? homeColor : 'rgb(var(--pf-line))' }}
                />
                <span
                  className="flex-1 rounded-full"
                  style={{ background: total ? awayColor : 'rgb(var(--pf-line))' }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
