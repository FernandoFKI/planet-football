import { useState } from 'react';
import type { MatchSummaryDTO } from '@pf/shared';
import { ClubBadge } from '../../components/ClubCrest';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { formatKickoff } from '../../utils/format';
import { scoreGuess } from './logic';
import { saveResult, useRecords } from './records';
import { Finish, Progress, primaryButton } from './ui';

const ROUNDS = 5;

/** "Placar exato": cinco partidas reais da base, o placar escondido; vale como bolão. */
export function GuessScore() {
  const [run, setRun] = useState(0);
  const data = useApi(`minigame:placar:${run}`, (s) => api.minigameMatches(ROUNDS, s));
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  if (!data.data) return <Loading />;
  if (!data.data.length)
    return <Empty>Ainda não há partidas encerradas na base para este jogo.</Empty>;
  return <Round key={run} matches={data.data} onAgain={() => setRun((r) => r + 1)} />;
}

function Round({ matches, onAgain }: { matches: MatchSummaryDTO[]; onAgain: () => void }) {
  const [i, setI] = useState(0);
  const [guess, setGuess] = useState<[number, number]>([1, 0]);
  const [revealed, setRevealed] = useState(false);
  const [points, setPoints] = useState<number[]>([]);
  const [record, setRecord] = useState<boolean | null>(null);
  const [over, setOver] = useState(false);
  const records = useRecords();
  const m = matches[i];
  const real: [number, number] = [m?.homeScore ?? 0, m?.awayScore ?? 0];
  const total = points.reduce((a, b) => a + b, 0);

  const confirm = () => {
    const p = scoreGuess(guess, real);
    const next = [...points, p];
    setPoints(next);
    setRevealed(true);
    if (next.length === matches.length)
      setRecord(
        saveResult(
          'placar',
          next.reduce((a, b) => a + b, 0),
        ),
      );
  };
  const advance = () => {
    if (i + 1 === matches.length) return setOver(true);
    setI((x) => x + 1);
    setGuess([1, 0]);
    setRevealed(false);
  };

  if (over)
    return (
      <Finish
        title={`${total} de ${matches.length * 3} pontos`}
        record={record}
        best={records.placar?.best ?? total}
        detail={`Placares exatos: ${points.filter((p) => p === 3).length}. Resultados certos: ${points.filter((p) => p === 1).length}.`}
        onAgain={onAgain}
      />
    );

  const p = points[i];
  return (
    <div>
      <Progress current={i + 1} total={matches.length} score={total} />
      <p className="mt-4 text-[13px] text-muted">
        {[m.competition.name, m.round, formatKickoff(m.scheduledAtUtc).date]
          .filter(Boolean)
          .join(', ')}
        {m.stadium && `, ${m.stadium.name}`}
      </p>
      <fieldset className="mt-3 min-w-0 rounded-2xl border border-line p-4">
        <legend className="px-1 text-[13.5px] font-medium text-ink">Qual foi o placar?</legend>
        <div className="space-y-3">
          {([0, 1] as const).map((side) => {
            const club = side === 0 ? m.home : m.away;
            const name = club.shortName ?? club.name;
            return (
              <div key={side} className="flex items-center gap-3">
                <ClubBadge club={club} size={34} />
                <span className="min-w-0 flex-1 truncate text-[15.5px] font-semibold text-ink">
                  {name}
                  <span className="block text-[12.5px] font-normal text-muted">
                    {side === 0 ? 'mandante' : 'visitante'}
                  </span>
                </span>
                <Stepper
                  label={`Gols do ${name}`}
                  value={guess[side]}
                  disabled={revealed}
                  onChange={(v) => setGuess(side === 0 ? [v, guess[1]] : [guess[0], v])}
                />
              </div>
            );
          })}
        </div>
      </fieldset>

      <div aria-live="polite" className="mt-4 min-h-[3.25rem]">
        {revealed && (
          <p className="rounded-xl bg-wash px-4 py-3 text-[15px] text-ink">
            <span className="font-semibold tabular">
              Foi {real[0]} x {real[1]}.
            </span>{' '}
            {p === 3
              ? 'Placar exato: 3 pontos!'
              : p === 1
                ? 'Acertou o resultado: 1 ponto.'
                : 'Não foi desta vez.'}
          </p>
        )}
      </div>
      {!revealed ? (
        <button type="button" onClick={confirm} className={primaryButton}>
          Confirmar palpite
        </button>
      ) : (
        <button type="button" onClick={advance} className={primaryButton} autoFocus>
          {i + 1 < matches.length ? 'Próxima partida' : 'Ver o resultado'}
        </button>
      )}
    </div>
  );
}

/** Campo de número com − e +: dá para usar com o polegar, o teclado e o leitor de tela. */
function Stepper({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  const set = (v: number) => onChange(Math.max(0, Math.min(15, v)));
  const btn =
    'flex h-11 w-10 items-center justify-center rounded-lg border border-line text-[20px] text-ink hover:border-ink/30 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin';
  return (
    <div className="flex shrink-0 items-center justify-center gap-1">
      <button
        type="button"
        className={btn}
        onClick={() => set(value - 1)}
        disabled={disabled || value === 0}
        aria-label={`Menos um: ${label}`}
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={15}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => set(Number(e.target.value) || 0)}
        className="h-11 w-10 rounded-lg bg-wash text-center text-[20px] font-bold text-ink tabular wdth-semi focus:outline-none focus-visible:ring-2 focus-visible:ring-pin [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        className={btn}
        onClick={() => set(value + 1)}
        disabled={disabled || value === 15}
        aria-label={`Mais um: ${label}`}
      >
        +
      </button>
    </div>
  );
}
