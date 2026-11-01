import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
}

/**
 * Abas acessíveis (padrão WAI-ARIA): setas, Home e End trocam de aba; só a aba
 * ativa entra no Tab do teclado; cada aba aponta para o painel que controla.
 * Visual de controle segmentado, usado em todo o site.
 */
export function Tabs<T extends string>({
  id,
  label,
  items,
  value,
  onChange,
  stretch = false,
  className = '',
}: {
  /** Prefixo único dos ids (aba e painel). */
  id: string;
  label: string;
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Ocupa a largura toda, abas do mesmo tamanho. */
  stretch?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : e.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(items[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`rounded-xl bg-wash p-1 ${stretch ? 'grid' : 'inline-flex'} ${className}`}
      style={
        stretch ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined
      }
    >
      {items.map((t, i) => {
        const selected = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={tabId(id, t.id)}
            aria-selected={selected}
            aria-controls={panelId(id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`truncate rounded-lg px-3 py-1.5 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin ${
              selected ? 'bg-card font-semibold text-ink shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  id,
  value,
  children,
  className = '',
}: {
  id: string;
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="tabpanel"
      id={panelId(id)}
      aria-labelledby={tabId(id, value)}
      tabIndex={0}
      className={`rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin/40 ${className}`}
    >
      {children}
    </div>
  );
}

const tabId = (prefix: string, value: string) => `${prefix}-aba-${value}`;
const panelId = (prefix: string) => `${prefix}-painel`;

/**
 * Valor guardado na URL (`?chave=valor`), para o link levar à mesma aba.
 * Troca com `replace`: mudar de aba não enche o histórico do navegador.
 * O valor padrão não aparece na URL.
 */
export function useQueryState<T extends string>(
  key: string,
  fallback: T,
  allowed?: readonly T[],
): [T, (value: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key) as T | null;
  const value = raw && (!allowed || allowed.includes(raw)) ? raw : fallback;
  const set = (next: T) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === fallback) p.delete(key);
        else p.set(key, next);
        return p;
      },
      { replace: true },
    );
  return [value, set];
}
