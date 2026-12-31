import { useState } from 'react';
import type { StadiumQuizItemDTO } from '@pf/shared';
import { ClubBadge } from '../../components/ClubCrest';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { formatCapacity } from '../../utils/format';
import { saveResult, useRecords } from './records';
import { StadiumPlan } from './StadiumPlan';
import { Finish, Progress, primaryButton } from './ui';

const ROUNDS = 5;
const SIZE: Record<StadiumQuizItemDTO['stadium']['stadiumType'], string> = {
  SMALL: 'pequeno',
  MEDIUM: 'médio',
  LARGE: 'grande',
  ARENA: 'arena',
};

/** "De quem é o estádio?": a planta desenhada nas cores da casa, a cidade e a capacidade. */
export function StadiumQuiz() {
  const [run, setRun] = useState(0);
  const data = useApi(`minigame:estadio:${run}`, (s) => api.minigameStadiums(ROUNDS, s));
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  if (!data.data) return <Loading />;
  if (data.data.length < 1 || data.data[0].options.length < 2)
    return <Empty>A base ainda tem poucos estádios com clube para este jogo.</Empty>;
  return <Quiz key={run} items={data.data} onAgain={() => setRun((r) => r + 1)} />;
}

function Quiz({ items, onAgain }: { items: StadiumQuizItemDTO[]; onAgain: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [hits, setHits] = useState(0);
  const [record, setRecord] = useState<boolean | null>(null);
  const [over, setOver] = useState(false);
  const records = useRecords();
  const q = items[i];

  const pick = (id: number) => {
    if (picked !== null) return;
    setPicked(id);
    const right = id === q.answerId;
    const total = hits + (right ? 1 : 0);
    setHits(total);
    if (i + 1 === items.length) setRecord(saveResult('estadio', total));
  };

  if (over)
    return (
      <Finish
        title={`${hits} de ${items.length} estádios`}
        record={record}
        best={records.estadio?.best ?? hits}
        onAgain={onAgain}
      />
    );

  const answer = q.options.find((o) => o.id === q.answerId)!;
  const clue = [
    q.stadium.cityName,
    q.stadium.countryName,
    formatCapacity(q.stadium.capacity),
    `porte ${SIZE[q.stadium.stadiumType]}`,
    q.stadium.hasRoof ? 'com cobertura' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div>
      <Progress current={i + 1} total={items.length} score={hits} unit="acertos" />
      <div className="mt-4 rounded-2xl bg-wash p-4">
        <StadiumPlan
          type={q.stadium.stadiumType}
          roof={q.stadium.hasRoof}
          primary={q.colors.primary}
          secondary={q.colors.secondary}
          label={`Planta do estádio nas cores do clube da casa. ${clue}.`}
        />
        <p className="mt-3 text-center text-[14px] text-ink">{clue}</p>
      </div>
      <fieldset className="mt-4 min-w-0">
        <legend className="mb-2 text-[15px] font-semibold text-ink">
          De qual clube é este estádio?
        </legend>
        <ul className="grid gap-2">
          {q.options.map((o) => {
            const state =
              picked === null
                ? 'idle'
                : o.id === q.answerId
                  ? 'right'
                  : o.id === picked
                    ? 'wrong'
                    : 'idle';
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => pick(o.id)}
                  aria-disabled={picked !== null}
                  className={`flex min-h-12 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin ${
                    state === 'right'
                      ? 'border-good bg-good-soft font-semibold text-good'
                      : state === 'wrong'
                        ? 'border-pin bg-pin-soft text-pin'
                        : 'border-line text-ink hover:border-ink/30'
                  }`}
                >
                  <ClubBadge club={o} size={26} />
                  <span className="min-w-0 flex-1 truncate">{o.shortName ?? o.name}</span>
                  {state === 'right' && <span className="text-[13px]">certo</span>}
                  {state === 'wrong' && <span className="text-[13px]">errado</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div aria-live="polite" className="mt-3 min-h-[1.5rem] text-[14.5px] text-ink">
        {picked !== null &&
          `${picked === q.answerId ? 'Acertou!' : 'Errou.'} É o ${q.stadium.name}, do ${answer.shortName ?? answer.name}.`}
      </div>
      {picked !== null && (
        <button
          type="button"
          className={primaryButton}
          autoFocus
          onClick={() => {
            if (i + 1 === items.length) setOver(true);
            else {
              setI(i + 1);
              setPicked(null);
            }
          }}
        >
          {i + 1 < items.length ? 'Próximo estádio' : 'Ver o resultado'}
        </button>
      )}
    </div>
  );
}
