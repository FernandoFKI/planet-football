import { useEffect, useState } from 'react';
import { CloseIcon } from './icons';

/** Aviso curto no topo da tela, que some sozinho. */
export function Notice({ message, onDone }: { message: string; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t1 = window.setTimeout(() => setLeaving(true), 4200);
    const t2 = window.setTimeout(onDone, 4500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onDone]);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-28 z-[120] flex justify-center px-4 sm:top-6">
      <p
        role="status"
        className={`pointer-events-auto flex items-center gap-3 rounded-xl border border-line bg-card py-2.5 pl-4 pr-2 text-[14px] text-ink shadow-lift ${
          leaving ? 'animate-fade-out' : 'animate-slide-down'
        }`}
      >
        {message}
        <button
          type="button"
          onClick={onDone}
          className="rounded-md p-1 text-muted hover:text-ink"
          aria-label="Fechar aviso"
        >
          <CloseIcon width={16} height={16} />
        </button>
      </p>
    </div>
  );
}
