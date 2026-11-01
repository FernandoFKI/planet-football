import { useEffect, useState, type ReactNode } from 'react';

const LOCAL_MEDIA = /^\/api\/media\/(teams|leagues|players)\/(\d+)\.png$/;
const RETRY = 'tentativa=2';

/** Lados (px) das versões WebP que a API gera (`?s=`); igual a MEDIA_SIZES do servidor. */
export const MEDIA_SIZES = [32, 64, 128] as const;

/** Menor versão do servidor que cobre `px` pixels reais da tela (no máximo 128). */
export function variantSize(px: number): number {
  return MEDIA_SIZES.find((s) => s >= Math.round(px)) ?? 128;
}

const screenDpr = () => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);

export interface ImageSource {
  src: string;
  srcSet?: string;
  /** Segunda tentativa no mesmo servidor. */
  retry?: boolean;
}

/**
 * Endereços a tentar, em ordem: a versão pequena do cache da nossa API (tamanho
 * da tela, com srcset 1x/2x), ela de novo (uma conexão derrubada no caminho não
 * deve custar o escudo) e, por fim, a CDN pública do provedor direto pelo
 * navegador (em rede corporativa às vezes o servidor não alcança a CDN e o
 * navegador sim; onde a CDN é bloqueada, cai na sigla).
 */
export function imageSources(src: string | null, size: number, dpr = screenDpr()): ImageSource[] {
  if (!src) return [];
  const m = LOCAL_MEDIA.exec(src);
  if (!m) return [{ src }];
  const at = (px: number, extra = '') => `${src}?s=${variantSize(px)}${extra}`;
  const local = (extra = '') => ({
    // o mesmo arquivo que o srcset escolhe nesta tela (o pré-carregamento usa este)
    src: at(dpr > 1 ? size * 2 : size, extra),
    srcSet: `${at(size, extra)} 1x, ${at(size * 2, extra)} 2x`,
  });
  return [
    local(),
    { ...local(`&${RETRY}`), retry: true },
    { src: `https://media.api-sports.io/football/${m[1]}/${m[2]}.png` },
  ];
}

/**
 * Baixa de uma vez as imagens de uma lista que acabou de chegar (classificação,
 * rodada, artilharia): ficam no cache do navegador e aparecem juntas, em vez de
 * uma a uma conforme a rolagem libera as que usam loading="lazy".
 */
export function usePreloadImages(srcs: (string | null | undefined)[], size: number) {
  const key = srcs.join('|');
  useEffect(() => {
    const urls = new Set(
      key
        .split('|')
        .map((s) => imageSources(s || null, size)[0]?.src)
        .filter((u): u is string => !!u && u.startsWith('/api/media/')),
    );
    for (const url of urls) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    }
  }, [key, size]);
}

/**
 * Imagem pequena (escudo, logo, foto) com tamanho fixo, fundo neutro enquanto
 * carrega, entrada suave e reserva quando nenhum endereço responde.
 * `priority`: aparece logo de cara (placar, topo da lista), então não espera a rolagem.
 */
export function MediaImage({
  src,
  size,
  fallback,
  className = '',
  rounded = false,
  priority = false,
}: {
  src: string | null;
  size: number;
  fallback: ReactNode;
  className?: string;
  rounded?: boolean;
  priority?: boolean;
}) {
  const sources = imageSources(src, size);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setIndex(0);
    setLoaded(false);
  }, [src]);

  // Endereço que nem responde nem falha (rede travada): desiste em alguns segundos.
  // Repetir no mesmo servidor travado não adianta: pula a segunda tentativa.
  const skipRetry = !!sources[index + 1]?.retry;
  useEffect(() => {
    if (loaded || index >= sources.length) return;
    const t = window.setTimeout(() => setIndex((i) => i + (skipRetry ? 2 : 1)), 6000);
    return () => window.clearTimeout(t);
  }, [index, loaded, sources.length, skipRetry]);

  if (index >= sources.length) return <>{fallback}</>;
  const current = sources[index];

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
        key={current.src}
        src={current.src}
        srcSet={current.srcSet}
        alt=""
        width={size}
        height={size}
        loading={priority ? 'eager' : 'lazy'}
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
