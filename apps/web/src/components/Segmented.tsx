import { useRef, type KeyboardEvent } from 'react';

/**
 * Escolha única entre poucas opções (padrão "radiogroup" do WAI-ARIA): setas
 * mudam a opção, e só a opção marcada entra no Tab do teclado.
 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  tone = 'light',
  className = '',
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** `dark`: sobre fundo escuro (modo noite do estádio). */
  tone?: 'light' | 'dark' | 'plain';
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  const box =
    tone === 'dark'
      ? 'border border-white/10 bg-[#223649]/85 shadow-lift backdrop-blur'
      : tone === 'light'
        ? 'bg-card/90 shadow-lift backdrop-blur'
        : 'border border-line bg-card';

  return (
    <div role="radiogroup" aria-label={label} className={`flex rounded-xl p-1 ${box} ${className}`}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:px-3.5 sm:text-[14px] ${
              on
                ? tone === 'dark'
                  ? 'bg-white font-semibold text-[#16232D]'
                  : 'bg-ink font-semibold text-card'
                : tone === 'dark'
                  ? 'text-white/70 hover:text-white'
                  : 'text-muted hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
