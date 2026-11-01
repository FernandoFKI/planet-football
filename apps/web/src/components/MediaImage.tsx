import { useEffect, useState, type ReactNode } from 'react';

const LOCAL_MEDIA = /^\/api\/media\/(teams|leagues|players)\/(\d+)\.png$/;
const RETRY = '?tentativa=2';

/**
 * Endereços a tentar, em ordem: o cache da nossa API, ele de novo (uma conexão
 * derrubada no caminho não deve custar o escudo) e, por fim, a CDN pública do
 * provedor direto pelo navegador (em rede corporativa às vezes o servidor não
 * alcança a CDN e o navegador sim; onde a CDN é bloqueada, cai na sigla).
 */
export function imageSources(src: string | null): string[] {
  if (!src) return [];
  const m = LOCAL_MEDIA.exec(src);
  return m
    ? [src, `${src}${RETRY}`, `https://media.api-sports.io/football/${m[1]}/${m[2]}.png`]
    : [src];
}

/**
 * Imagem pequena (escudo, logo, foto) com tamanho fixo, fundo neutro enquanto
 * carrega, entrada suave e reserva quando nenhum endereço responde.
 */
export function MediaImage({
  src,
  size,
  fallback,
  className = '',
  rounded = false,
}: {
  src: string | null;
  size: number;
  fallback: ReactNode;
  className?: string;
  rounded?: boolean;
}) {
  const sources = imageSources(src);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setIndex(0);
    setLoaded(false);
  }, [src]);

  // Endereço que nem responde nem falha (rede travada): desiste em alguns segundos.
  // Repetir no mesmo servidor travado não adianta: pula a segunda tentativa.
  const skipRetry = !!sources[index + 1]?.endsWith(RETRY);
  useEffect(() => {
    if (loaded || index >= sources.length) return;
    const t = window.setTimeout(() => setIndex((i) => i + (skipRetry ? 2 : 1)), 6000);
    return () => window.clearTimeout(t);
  }, [index, loaded, sources.length, skipRetry]);

  if (index >= sources.length) return <>{fallback}</>;

  return (
    <span
      className={`relative inline-block shrink-0 ${rounded ? 'overflow-hidden rounded-full' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      {!loaded && (
        <span
          aria-hidden
          className={`absolute inset-[12%] bg-wash ${rounded ? 'rounded-full' : 'rounded-md'}`}
        />
      )}
      <img
        key={sources[index]}
        src={sources[index]}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(false);
          setIndex((i) => i + 1);
        }}
        className={`relative h-full w-full transition-opacity duration-200 ${rounded ? 'object-cover' : 'object-contain'} ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </span>
  );
}
