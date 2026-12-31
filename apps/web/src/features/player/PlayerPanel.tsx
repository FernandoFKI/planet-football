import { Link } from 'react-router-dom';
import type { ClubSummaryDTO, PlayerDTO, PlayerMatchDTO, PlayerPosition } from '@pf/shared';
import { clubPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { MatchRow } from '../../components/MatchRow';
import { MediaImage } from '../../components/MediaImage';
import { Panel, SectionTitle } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import type { ApiState } from '../../hooks/useApi';
import { CLUB_FALLBACK, textOn } from '../../utils/color';

export const POSITION_LABEL: Record<PlayerPosition, string> = {
  GK: 'Goleiro',
  DF: 'Defensor',
  MF: 'Meio-campista',
  FW: 'Atacante',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Camisa com o número, nas cores do clube atual. */
function Shirt({ club, number }: { club: ClubSummaryDTO | undefined; number: number | null }) {
  const bg = club?.primaryColor ?? CLUB_FALLBACK;
  const fg = club?.textColor ?? textOn(bg);
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <path
        d="M22 6 L12 10 L3 22 L11 29 L16 24 L16 58 L48 58 L48 24 L53 29 L61 22 L52 10 L42 6 C40 11 36 13 32 13 C28 13 24 11 22 6 Z"
        fill={bg}
        stroke="rgba(22,35,45,.25)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {club?.secondaryColor && (
        <path
          d="M22 6 C24 11 28 13 32 13 C36 13 40 11 42 6"
          fill="none"
          stroke={club.secondaryColor}
          strokeWidth="3"
        />
      )}
      <text
        x="32"
        y="45"
        textAnchor="middle"
        fontSize={number && number > 9 ? 20 : 22}
        fontWeight="700"
        fill={fg}
        style={{ fontStretch: '80%' }}
      >
        {number ?? ''}
      </text>
    </svg>
  );
}

/** Foto do jogador; se não carregar (ou não existir), a camisa com o número. */
export function PlayerPhoto({
  src,
  club,
  number,
}: {
  src: string | null;
  club: ClubSummaryDTO | undefined;
  number: number | null;
}) {
  return (
    <MediaImage
      src={src}
      size={64}
      rounded
      priority
      className="bg-wash ring-1 ring-line"
      fallback={<Shirt club={club} number={number} />}
    />
  );
}

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-xl bg-wash px-3 py-2.5">
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-baseline gap-1.5">
        <span className="text-[22px] font-bold leading-none text-ink tabular wdth-semi">
          {value}
        </span>
        {note && <span className="text-[12px] text-muted">{note}</span>}
      </dd>
    </div>
  );
}

/** "1 gol, 1 assistência" / "Entrou no segundo tempo"... resumo do que o jogador fez na partida. */
export function contribution(
  m: Pick<PlayerMatchDTO, 'goals' | 'assists' | 'yellowCards' | 'redCards' | 'started'>,
) {
  const parts: string[] = [];
  if (m.goals) parts.push(plural(m.goals, 'gol', 'gols'));
  if (m.assists) parts.push(plural(m.assists, 'assistência', 'assistências'));
  if (m.redCards) parts.push('expulso');
  else if (m.yellowCards) parts.push('amarelo');
  if (!m.started) parts.push('saiu do banco');
  return parts.join(', ');
}

export function PlayerPanel({
  state,
  onClose,
}: {
  state: ApiState<PlayerDTO>;
  onClose: () => void;
}) {
  if (state.status === 'error') {
    return (
      <Panel kicker="Jogador" onClose={onClose}>
        <ErrorBox error={state.error} />
      </Panel>
    );
  }
  const p = state.data;
  if (!p) {
    return (
      <Panel kicker="Jogador" onClose={onClose}>
        <Loading />
      </Panel>
    );
  }

  const current = p.clubs[0];
  const t = p.totals;
  const kicker = [p.position ? POSITION_LABEL[p.position] : null, p.nationality?.name]
    .filter(Boolean)
    .join(', ');

  return (
    <Panel kicker={kicker || 'Jogador'} onClose={onClose} closeLabel="Voltar" label={p.name}>
      <div className="flex items-center gap-4">
        <PlayerPhoto src={p.photoUrl} club={current} number={p.number} />
        <div className="min-w-0">
          <h2 className="text-[26px] font-semibold leading-tight text-ink wdth-semi">{p.name}</h2>
          {current && (
            <Link
              to={clubPath(current.id)}
              className="mt-1 inline-flex items-center gap-1.5 text-[14px] text-muted hover:text-ink"
            >
              <ClubCrest club={current} size={18} />
              {current.name}
              {p.number !== null && p.photoUrl && (
                <span className="tabular">, camisa {p.number}</span>
              )}
            </Link>
          )}
        </div>
      </div>

      {p.official.map((o) => (
        <section
          key={`${o.competition.id}-${o.season}`}
          aria-label={`${o.competition.name} ${o.seasonLabel}`}
        >
          <SectionTitle aside={<span translate="no">Fonte: {o.provider}</span>}>
            {o.competition.name} {o.seasonLabel}
          </SectionTitle>
          <dl className="grid grid-cols-3 gap-2.5">
            {o.goals !== null && <Stat label="Gols" value={o.goals} />}
            {o.assists !== null && <Stat label="Assistências" value={o.assists} />}
            {o.appearances !== null && <Stat label="Jogos" value={o.appearances} />}
          </dl>
          <p className="mt-2 text-[12.5px] text-faint">Temporada inteira, números oficiais.</p>
        </section>
      ))}

      <SectionTitle aside="nas partidas importadas">Números</SectionTitle>
      <p className="-mt-1 mb-2.5 text-[12.5px] leading-relaxed text-faint">
        Somados só nas partidas com detalhes importados, não na temporada inteira.
      </p>
      <dl className="grid grid-cols-2 gap-2.5">
        <Stat
          label="Jogos"
          value={t.appearances}
          note={t.starts ? `${t.starts} como titular` : undefined}
        />
        <Stat
          label="Gols"
          value={t.goals}
          note={t.penaltyGoals ? `${t.penaltyGoals} de pênalti` : undefined}
        />
        <Stat label="Assistências" value={t.assists} />
        <Stat
          label="Cartões"
          value={t.yellowCards + t.redCards}
          note={
            t.yellowCards + t.redCards
              ? `${t.yellowCards} amarelo, ${t.redCards} vermelho`
              : undefined
          }
        />
      </dl>
      {t.ownGoals > 0 && (
        <p className="mt-2 text-[13px] text-muted">
          {plural(t.ownGoals, 'gol contra', 'gols contra')}.
        </p>
      )}

      {p.clubs.length > 1 && (
        <>
          <SectionTitle>Clubes</SectionTitle>
          <ul className="flex flex-wrap gap-2">
            {p.clubs.map((c) => (
              <li key={c.id}>
                <Link
                  to={clubPath(c.id)}
                  className="flex items-center gap-2 rounded-lg border border-line py-1.5 pl-1.5 pr-3 text-[14px] font-medium text-ink hover:border-ink/30"
                >
                  <ClubCrest club={c} size={22} />
                  {c.shortName ?? c.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>Partidas</SectionTitle>
      {p.matches.length === 0 && (
        <Empty>Nenhuma partida com escalação ou lance dele entre as importadas.</Empty>
      )}
      <ul className="divide-y divide-line">
        {p.matches.map((m) => {
          const note = contribution(m);
          return (
            <li key={m.match.id}>
              <MatchRow match={m.match} />
              {note && <p className="-mt-1.5 pb-3 text-[13px] text-muted">{note}</p>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
