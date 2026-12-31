import { useEffect, useMemo, type DependencyList } from 'react';

interface Disposable {
  dispose: () => void;
}

function disposeAll(v: unknown) {
  if (!v || typeof v !== 'object') return;
  if (typeof (v as Disposable).dispose === 'function') {
    (v as Disposable).dispose();
    return;
  }
  for (const item of Array.isArray(v) ? v : Object.values(v)) disposeAll(item);
}

/**
 * useMemo para geometrias e texturas criadas à mão: libera a memória da placa
 * de vídeo quando o valor muda ou o componente sai da tela. (Se for usado de
 * novo depois de liberado, o three.js envia de novo sozinho.)
 */
export function useDisposable<T>(factory: () => T, deps: DependencyList): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps);
  useEffect(() => () => disposeAll(value), [value]);
  return value;
}
