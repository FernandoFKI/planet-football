import { Link } from 'react-router-dom';
import type { FormResult, StandingsDTO, StandingZone, StandingZoneInfo } from '@pf/shared';
import { clubPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { usePreloadImages } from '../../components/MediaImage';
import { useFavorites } from '../favorites/favorites';

const ZONE_COLOR: Record<StandingZone, string> = {
  // cores do tema (variáveis CSS): acompanham claro e escuro. O nome de cada
  // faixa vem da liga (Libertadores, Champions League...); aqui só o nível.
  TOP: 'rgb(var(--pf-info))',
  TOP_QUALIFYING: 'rgb(var(--pf-info) / .5)',
  SECOND: 'rgb(var(--pf-good))',
  THIRD: 'rgb(var(--pf-good) / .5)',
  RELEGATION_PLAYOFF: 'rgb(var(--pf-pin) / .5)',
  RELEGATION: 'rgb(var(--pf-pin))',
};

const CREST = 22;
/** Linhas que aparecem sem rolar: escudo sem loading="lazy". */
const TOP_ROWS = 10;

const FORM: Record<FormResult, { label: string; cls: string }> = {
  W: { label: 'V', cls: 'bg-good-soft text-good' },
  D: { label: 'E', cls: 'bg-wash text-muted' },
  L: { label: 'D', cls: 'bg-pin-soft text-pin' },
};

type TableData = Pick<StandingsDTO, 'rows' | 'zones'> &
  Partial<Pick<StandingsDTO, 'matchesCounted' | 'tiebreakNote' | 'rules'>>;

/**
 * Classificação (liga) ou tabela de um grupo (copa). Com `caption`, a tabela ganha
 * título próprio (grupos) e a legenda e a nota ficam para quem chama.
 */
export function StandingsTable({
  data,
  caption,
  compact = false,
}: {
  data: TableData;
  caption?: string;
  /** Grupos: sem legenda nem nota embaixo (aparecem uma vez para todos). */
  compact?: boolean;
}) {
  const { ids } = useFavorites();
  usePreloadImages(
    data.rows.map((r) => r.club.logoUrl),
    CREST,
  );
  return (
    <div>
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[21rem] text-[14px]">
          {caption && (
            <caption className="px-5 pb-1.5 text-left text-[15px] font-semibold text-ink wdth-semi sm:px-6">
              {caption}
            </caption>
          )}
          <thead>
            <tr className="border-b border-line text-left text-[12.5px] text-muted">
              <th className="py-2 pl-5 pr-1 font-medium sm:pl-6">
                <span className="sr-only">Posição</span>
              </th>
              <th className="py-2 font-medium">Clube</th>
              <th className="px-1.5 py-2 text-right font-semibold text-ink" title="Pontos">
                Pts
              </th>
              <th className="px-1.5 py-2 text-right font-medium" title="Jogos">
                J
              </th>
              <th className="px-1.5 py-2 text-right font-medium" title="Saldo de gols">
                SG
              </th>
              <th className="py-2 pl-3 pr-4 font-medium sm:pr-6">Últimos</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr
                key={r.club.id}
                className={`border-b border-line/70 transition-colors last:border-0 hover:bg-wash ${
                  ids.has(r.club.id) ? 'bg-pin-soft/45 font-semibold' : ''
                }`}
              >
                <td className="relative py-2 pl-5 pr-1 text-right text-muted tabular sm:pl-6">
                  {r.zone && (
                    <span
                      className="absolute inset-y-1.5 left-0 w-[3px] rounded-r"
                      style={{ background: ZONE_COLOR[r.zone] }}
                      aria-hidden
                    />
                  )}
                  {r.position}
                </td>
                <td className="w-full py-2 pl-2">
                  <Link
                    to={clubPath(r.club.id)}
                    className="flex min-w-0 items-center gap-2.5 text-ink hover:underline"
                  >
                    <ClubCrest club={r.club} size={CREST} priority={i < TOP_ROWS} />
                    <span className="block max-w-[8rem] truncate">
                      {r.club.shortName ?? r.club.name}
                    </span>
                  </Link>
                </td>
                <td className="px-1.5 py-2 text-right text-[15px] font-bold text-ink tabular">
                  {r.points}
                </td>
                <td className="px-1.5 py-2 text-right text-muted tabular">{r.played}</td>
                <td className="px-1.5 py-2 text-right text-muted tabular">
                  {r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}
                </td>
                <td className="py-2 pl-3 pr-4 sm:pr-6">
                  <span className="sr-only">
                    {`Últimos jogos: ${r.form.map((f) => FORM[f].label).join(' ')}`}
                  </span>
                  <span className="flex gap-[2px]" aria-hidden>
                    {r.form.map((f, i) => (
                      <span
                        key={i}
                        // no celular só os 3 mais recentes cabem (a lista vai do mais antigo ao mais novo)
                        className={`h-4 w-4 items-center justify-center rounded-[4px] text-[10px] font-bold ${FORM[f].cls} ${i < r.form.length - 3 ? 'hidden sm:flex' : 'flex'}`}
                        aria-hidden
                      >
                        {FORM[f].label}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!compact && <ZoneLegend zones={data.zones} />}
      {!compact && (
        <p className="mt-3 text-[12.5px] leading-relaxed text-faint">
          Calculada com {data.matchesCounted ?? 0} partidas encerradas importadas.{' '}
          {data.tiebreakNote ?? 'Desempate por vitórias, saldo e gols marcados.'}
          {data.zones.some((z) => z.zone === 'RELEGATION_PLAYOFF') &&
            ' Os jogos do playoff de rebaixamento ficam fora da tabela.'}{' '}
          As faixas são indicativas.
        </p>
      )}
      {!compact && data.rules && <RulesNotes notes={data.rules.notes} />}
    </div>
  );
}

/** Avisos das regras da temporada (desempate a confirmar, o que ficou de fora). */
export function RulesNotes({ notes }: { notes: string[] }) {
  if (!notes.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-[12.5px] leading-relaxed text-faint">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}

/**
 * Classificação de uma liga. Com grupos ou conferências por pertença (Paulistão,
 * MLS), mostra a tabela de cada um e depois a geral (que decide o rebaixamento
 * no Paulistão e o Supporters' Shield na MLS).
 */
export function LeagueStandings({ data }: { data: StandingsDTO }) {
  const groups = data.groups ?? [];
  if (!groups.length) return <StandingsTable data={data} />;
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <StandingsTable
          key={g.name}
          caption={g.name}
          compact
          data={{ rows: g.rows, zones: data.groupZones ?? [] }}
        />
      ))}
      <ZoneLegend zones={data.groupZones ?? []} />
      <StandingsTable caption="Classificação geral" data={data} />
    </div>
  );
}

/** Legenda das faixas (cor e nome de cada uma). */
export function ZoneLegend({ zones }: { zones: StandingZoneInfo[] }) {
  if (!zones.length) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
      {zones.map((z) => (
        <li key={z.zone} className="flex items-center gap-1.5">
          <span
            className="h-3 w-[3px] rounded"
            style={{ background: ZONE_COLOR[z.zone] }}
            aria-hidden
          />
          {z.label}
        </li>
      ))}
    </ul>
  );
}
