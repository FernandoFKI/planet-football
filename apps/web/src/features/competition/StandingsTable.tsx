import { Link } from 'react-router-dom';
import type { FormResult, StandingsDTO, StandingZone } from '@pf/shared';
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

export function StandingsTable({ data }: { data: StandingsDTO }) {
  const { ids } = useFavorites();
  usePreloadImages(
    data.rows.map((r) => r.club.logoUrl),
    CREST,
  );
  return (
    <div>
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[21rem] text-[14px]">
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
              <th className="py-2 pl-3 pr-5 font-medium sm:pr-6">Últimos</th>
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
                <td className="py-2 pl-3 pr-5 sm:pr-6">
                  <span className="sr-only">
                    {`Últimos jogos: ${r.form.map((f) => FORM[f].label).join(' ')}`}
                  </span>
                  <span className="flex gap-[2px]" aria-hidden>
                    {r.form.map((f, i) => (
                      <span
                        key={i}
                        className={`flex h-4 w-4 items-center justify-center rounded-[4px] text-[10px] font-bold ${FORM[f].cls}`}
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

      {data.zones.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
          {data.zones.map((z) => (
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
      )}
      <p className="mt-3 text-[12.5px] leading-relaxed text-faint">
        Calculada com {data.matchesCounted} partidas encerradas importadas. Desempate por vitórias,
        saldo e gols marcados; as faixas são indicativas.
      </p>
    </div>
  );
}
