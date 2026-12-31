import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type { CompetitionSummaryDTO } from '@pf/shared';
import { competitionPath } from '../../app/routes';
import { ChevronRight, SearchIcon } from '../../components/icons';
import { acronym, Logo } from '../../components/Logo';
import { Segmented } from '../../components/Segmented';
import {
  groupCompetitions,
  KIND_FILTERS,
  KIND_LABEL,
  presentKinds,
  type KindFilter,
} from './grouping';

/** A partir de quantos campeonatos a busca e o filtro por tipo aparecem. */
const SEARCH_FROM = 6;

function SearchField({
  value,
  onChange,
  label,
  inputRef,
  onKeyDown,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  inputRef?: React.Ref<HTMLInputElement>;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <SearchIcon
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
        aria-hidden
      />
      <input
        ref={inputRef}
        type="search"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation();
            onChange('');
          }
          onKeyDown?.(e);
        }}
        placeholder="Buscar campeonato ou país…"
        className="h-10 w-full rounded-lg border border-line bg-card pl-8 pr-3 text-[16px] text-ink placeholder:text-faint [&::-webkit-search-cancel-button]:appearance-none focus:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:text-[14px]"
      />
    </label>
  );
}

/** Página "Campeonatos": por país e tipo, com busca quando a lista cresce. */
export function CompetitionDirectory({ list }: { list: CompetitionSummaryDTO[] }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('todos');
  const kinds = useMemo(() => presentKinds(list), [list]);
  const sections = useMemo(() => groupCompetitions(list, query, kind), [list, query, kind]);
  const big = list.length >= SEARCH_FROM;

  return (
    <div>
      {big && (
        <div className="mb-4 space-y-2.5">
          <SearchField value={query} onChange={setQuery} label="Buscar campeonato" />
          {kinds.length > 2 && (
            <div>
              <Segmented
                label="Tipo de campeonato"
                tone="plain"
                className="w-fit max-w-full flex-wrap"
                value={kind}
                onChange={setKind}
                options={KIND_FILTERS.filter((f) => kinds.includes(f.value))}
              />
            </div>
          )}
        </div>
      )}
      <p className="sr-only" role="status">
        {`${sections.reduce((n, s) => n + s.items.length, 0)} campeonatos na lista`}
      </p>
      {!sections.length && (
        <p className="py-6 text-center text-[14px] text-muted">
          Nenhum campeonato com esse nome. Tente outro nome ou o país.
        </p>
      )}
      {sections.map((s) => (
        <section key={s.key} aria-labelledby={`camp-${s.key}`} className="mb-4 last:mb-0">
          {(sections.length > 1 || big) && (
            <h3 id={`camp-${s.key}`} className="mb-1 text-[13px] font-semibold text-muted">
              {s.title}
            </h3>
          )}
          <ul className="divide-y divide-line">
            {s.items.map((c) => (
              <li key={c.id}>
                <Link
                  to={competitionPath(c.id)}
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin"
                >
                  <Logo src={c.logoUrl} fallback={acronym(c.name)} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-semibold text-ink wdth-semi">
                      {c.name}
                    </span>
                    <span className="text-[13px] text-muted">
                      {KIND_LABEL[c.kind]}, {c.matchCount}{' '}
                      {c.matchCount === 1 ? 'partida importada' : 'partidas importadas'}
                    </span>
                  </span>
                  <ChevronRight className="text-faint transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * Seletor de campeonato da agenda (`?camp=`): um botão que abre a lista agrupada
 * por país, com busca. Escala para dezenas de campeonatos, no celular também
 * (a lista abre no lugar, sem janela flutuante).
 */
export function CompetitionPicker({
  list,
  value,
  onChange,
}: {
  list: CompetitionSummaryDTO[];
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const sections = useMemo(() => groupCompetitions(list, query), [list, query]);
  const current = list.find((c) => c.id === value) ?? null;

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const close = (focusButton = true) => {
    setOpen(false);
    setQuery('');
    if (focusButton) button.current?.focus();
  };
  const choose = (next: number | null) => {
    onChange(next);
    close();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation(); // Esc fecha o seletor, não volta a página
    close();
  };
  const option = (cid: number | null, label: string, sub?: string) => {
    const on = cid === value;
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => choose(cid)}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin ${on ? 'bg-wash font-semibold text-ink' : 'text-ink'}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">{label}</span>
          {sub && <span className="block text-[12.5px] text-muted">{sub}</span>}
        </span>
        {on && <span className="text-[12.5px] text-pin">escolhido</span>}
      </button>
    );
  };

  return (
    <div className="mb-4" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close(false) : setOpen(true))}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 text-left hover:border-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin"
      >
        <span className="min-w-0">
          <span className="block text-[12.5px] text-muted">Campeonato</span>
          <span className="block truncate text-[15px] font-semibold text-ink">
            {current?.name ?? 'Todos os campeonatos'}
          </span>
        </span>
        <ChevronRight
          className={`shrink-0 text-faint transition-transform ${open ? 'rotate-90' : ''}`}
          aria-hidden
        />
      </button>
      {open && (
        <div id={id} className="mt-2 rounded-xl border border-line bg-card p-2.5">
          {list.length >= SEARCH_FROM && (
            <div className="mb-2">
              <SearchField
                value={query}
                onChange={setQuery}
                label="Buscar campeonato"
                inputRef={input}
              />
            </div>
          )}
          <div className="max-h-[min(22rem,55vh)] overflow-y-auto overscroll-contain">
            {!query && option(null, 'Todos os campeonatos')}
            {!sections.length && (
              <p className="px-2 py-3 text-[14px] text-muted">Nenhum campeonato com esse nome.</p>
            )}
            {sections.map((s) => (
              <div key={s.key} role="group" aria-label={s.title} className="mt-1.5">
                <p className="px-2 pb-0.5 pt-1 text-[12.5px] font-semibold text-muted" aria-hidden>
                  {s.title}
                </p>
                {s.items.map((c) => (
                  <div key={c.id}>{option(c.id, c.name, KIND_LABEL[c.kind])}</div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
