import { MediaImage } from './MediaImage';

/** Logo de competição; se a imagem falhar, mostra a sigla num quadradinho. */
export function Logo({
  src,
  fallback,
  size = 28,
}: {
  src: string | null;
  fallback: string;
  size?: number;
}) {
  const box = (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-md bg-wash font-bold text-muted"
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.34) }}
    >
      {fallback}
    </span>
  );
  return <MediaImage src={src} size={size} fallback={box} />;
}

/** "Brasileirão Série A" → "BSA". */
export const acronym = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(w))
    .map((w) => w[0])
    .join('')
    .slice(0, 3) || name.slice(0, 2).toUpperCase();
