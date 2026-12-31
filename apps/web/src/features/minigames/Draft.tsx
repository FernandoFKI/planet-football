import { useMemo, useState } from 'react';
import type { DraftDTO, SquadPlayerDTO } from '@pf/shared';
import { ClubBadge } from '../../components/ClubCrest';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import {
  draftOptions,
  opponentRating,
  playerRating,
  runCampaign,
  seeded,
  SLOTS,
  STAGES,
  teamRating,
} from './logic';
import { saveResult, useRecords } from './records';
import { Finish, primaryButton, secondaryButton } from './ui';

const POSITION: Record<string, string> = {
  GK: 'goleiro',
  DF: 'defensor',
  MF: 'meio-campo',
  FW: 'atacante',
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * "Time do sorteio" (ideia do "7 a 0", com regras próprias): cinco rodadas; em
 * cada uma o sorteio tira um clube da base e você escolhe um jogador dele para a
 * vaga da rodada. A força de cada um sai dos números reais nas partidas
 * importadas e só aparece no fim. Depois, uma campanha de mata-mata de três jogos.
 */
export function Draft() {
  const [run, setRun] = useState(0);
  const data = useApi(`minigame:sorteio:${run}`, (s) => api.minigameDraft(s));
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  if (!data.data) return <Loading />;
  if (!data.data.rounds.length || data.data.opponents.length < 1)
    return (
      <Empty>
        Este jogo precisa de partidas com escalação na base. Assim que houver, o sorteio libera.
      </Empty>
    );
  return (
    <Game key={run} data={data.data} seed={run + Date.now()} onAgain={() => setRun((r) => r + 1)} />
  );
}

function Game({ data, seed, onAgain }: { data: DraftDTO; seed: number; onAgain: () => void }) {
  const rand = useMemo(() => seeded(seed), [seed]);
  const [round, setRound] = useState(0);
  const [drawn, setDrawn] = useState(false);
  // "sortear outro": passa para o próximo clube da lista sorteada
  const [shift, setShift] = useState(0);
  const [team, setTeam] = useState<{ slot: string; club: string; player: SquadPlayerDTO }[]>([]);
  const [campaign, setCampaign] = useState<ReturnType<typeof runCampaign> | null>(null);
  const [record, setRecord] = useState<boolean | null>(null);
  const records = useRecords();

  const slot = SLOTS[round];
  const r = data.rounds[(round + shift) % data.rounds.length];
  const taken = useMemo(() => new Set(team.map((t) => t.player.player.id)), [team]);
  // opções sorteadas uma vez por rodada
  const options = useMemo(
    () => (drawn && slot ? draftOptions(r.players, slot.position, rand, taken) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drawn, round, shift],
  );

  const ratings = team.map((t) => playerRating(t.player));
  const strength = teamRating(ratings);
  // três adversários (base pequena: repete os que houver)
  const opponents = Array.from(
    { length: STAGES.length },
    (_, i) => data.opponents[i % data.opponents.length],
  );

  if (campaign) {
    const stageText = campaign.champion
      ? 'Campeão!'
      : `Parou na ${STAGES[campaign.reached - 1].toLowerCase()}`;
    return (
      <Finish
        title={stageText}
        record={record}
        best={records.sorteio?.titles ? plural(records.sorteio.titles, 'título', 'títulos') : '—'}
        detail={`Força do seu time: ${strength}.`}
        onAgain={onAgain}
      >
        <ol className="mt-5 space-y-2 text-left">
          {campaign.games.map((g, i) => {
            const opp = opponents[g.opponent];
            return (
              <li key={i} className="rounded-xl border border-line px-3.5 py-2.5">
                <p className="text-[12.5px] text-muted">{g.stage}</p>
                <p className="mt-0.5 flex items-center gap-2 text-[15px] text-ink">
                  <span className="font-semibold">Seu time</span>
                  <span className="tabular font-bold wdth-semi">
                    {g.you} x {g.them}
                  </span>
                  <ClubBadge club={opp.club} size={20} />
                  <span className="min-w-0 truncate">{opp.club.shortName ?? opp.club.name}</span>
                </p>
                {g.penalties && (
                  <p className="text-[13px] text-muted tabular">
                    Pênaltis: {g.penalties[0]} x {g.penalties[1]}
                  </p>
                )}
                <p className={`text-[13px] font-medium ${g.won ? 'text-good' : 'text-pin'}`}>
                  {g.won ? 'Venceu' : 'Eliminado'}
                </p>
              </li>
            );
          })}
        </ol>
      </Finish>
    );
  }

  // time completo: revela a força e chama a campanha
  if (!slot) {
    return (
      <div>
        <h3 className="text-[17px] font-semibold text-ink wdth-semi">Seu time</h3>
        <ul className="mt-3 divide-y divide-line">
          {team.map((t, i) => (
            <li key={t.player.player.id} className="flex items-center gap-3 py-2.5">
              <span className="w-24 shrink-0 text-[13px] text-muted">{t.slot}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-ink">
                  {t.player.player.name}
                </span>
                <span className="block truncate text-[12.5px] text-muted">{t.club}</span>
              </span>
              <span className="rounded-lg bg-wash px-2 py-1 text-[15px] font-bold text-ink tabular wdth-semi">
                {ratings[i]}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[14.5px] text-ink">
          Força do time: <strong className="tabular">{strength}</strong>. Adversários:{' '}
          {opponents
            .map((o) => `${o.club.shortName ?? o.club.name} (${opponentRating(o.pointsPerGame)})`)
            .join(', ')}
          .
        </p>
        <button
          type="button"
          className={primaryButton}
          autoFocus
          onClick={() => {
            const c = runCampaign(
              strength,
              opponents.map((o) => opponentRating(o.pointsPerGame)),
              rand,
            );
            setCampaign(c);
            setRecord(saveResult('sorteio', c.reached + (c.champion ? 1 : 0), c.champion));
          }}
        >
          Jogar a campanha
        </button>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[13px] text-muted">
        Rodada {round + 1} de {SLOTS.length}: vaga de{' '}
        <strong className="text-ink">{slot.label.toLowerCase()}</strong>
      </p>
      {!drawn ? (
        <div className="mt-4 rounded-2xl bg-wash px-4 py-6 text-center">
          <p className="text-[14.5px] text-muted">
            O sorteio escolhe o clube; você escolhe o jogador.
          </p>
          <button
            type="button"
            className={primaryButton}
            onClick={() => setDrawn(true)}
            // da 2ª rodada em diante, o foco volta para o sorteio (teclado e leitor de tela)
            autoFocus={round > 0}
          >
            Sortear o clube
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex items-center gap-3 rounded-2xl bg-wash px-4 py-3" aria-live="polite">
            <ClubBadge club={r.club} size={36} />
            <p className="min-w-0">
              <span className="block text-[12.5px] text-muted">Saiu no sorteio</span>
              <span className="block truncate text-[17px] font-semibold text-ink wdth-semi">
                {r.club.name}
              </span>
            </p>
          </div>
          <fieldset className="mt-3 min-w-0">
            <legend className="mb-2 text-[14.5px] font-medium text-ink">
              Escolha um jogador{r.seasonLabel ? ` (números de ${r.seasonLabel} na base)` : ''}
            </legend>
            <ul className="space-y-2">
              {options.map((p) => (
                <li key={p.player.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setTeam([...team, { slot: slot.label, club: r.club.name, player: p }]);
                      setRound(round + 1);
                      setDrawn(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-left transition-colors hover:border-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink">
                        {p.player.name}
                      </span>
                      <span className="block text-[12.5px] text-muted">
                        {[
                          p.position ? POSITION[p.position] : null,
                          plural(p.appearances, 'jogo', 'jogos'),
                          plural(p.goals, 'gol', 'gols'),
                          plural(p.assists, 'assistência', 'assistências'),
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </fieldset>
          {options.length === 0 && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setShift((x) => x + 1)}
            >
              Sortear outro clube
            </button>
          )}
        </div>
      )}
      {!!team.length && (
        <p className="mt-4 text-[13px] text-muted">
          Já no time: {team.map((t) => t.player.player.name).join(', ')}
        </p>
      )}
    </div>
  );
}
