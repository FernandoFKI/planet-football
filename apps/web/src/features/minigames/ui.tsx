/** Peças comuns dos minijogos. */
export const primaryButton =
  'mt-3 w-full rounded-xl bg-ink px-4 py-3 text-[15px] font-semibold text-card transition-colors hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-40';

export const secondaryButton =
  'mt-2 w-full rounded-xl border border-line px-4 py-3 text-[15px] font-medium text-ink transition-colors hover:border-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin';

/** "Rodada 2 de 5" com barrinhas e os pontos até agora. */
export function Progress({
  current,
  total,
  score,
  unit = 'pontos',
}: {
  current: number;
  total: number;
  score?: number;
  unit?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-[13px] text-muted">
          Rodada {current} de {total}
        </p>
        <div className="mt-1.5 flex gap-1" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 w-6 rounded-full ${i < current - 1 ? 'bg-ink' : i === current - 1 ? 'bg-pin' : 'bg-line'}`}
            />
          ))}
        </div>
      </div>
      {score !== undefined && (
        <p className="text-right text-[13px] text-muted">
          <span className="block text-[22px] font-bold leading-none text-ink tabular wdth-semi">
            {score}
          </span>
          {unit}
        </p>
      )}
    </div>
  );
}

/** Tela final: resultado, recorde do navegador e jogar de novo. */
export function Finish({
  title,
  detail,
  record,
  best,
  onAgain,
  children,
}: {
  title: string;
  detail?: string;
  /** Bateu o recorde nesta partida? */
  record: boolean | null;
  best: number | string;
  onAgain: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div role="status" className="text-center">
      <p className="text-[13px] text-muted">Fim de jogo</p>
      <p className="mt-1 text-[30px] font-semibold leading-tight text-ink wdth-semi">{title}</p>
      {detail && <p className="mt-2 text-[14.5px] text-muted">{detail}</p>}
      <p className="mx-auto mt-4 w-fit rounded-full bg-wash px-3.5 py-1.5 text-[13.5px] text-ink">
        {record ? 'Novo recorde neste navegador!' : `Seu recorde: ${best}`}
      </p>
      {children}
      <button type="button" onClick={onAgain} className={primaryButton} autoFocus>
        Jogar de novo
      </button>
    </div>
  );
}
