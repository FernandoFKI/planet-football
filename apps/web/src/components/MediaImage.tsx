import { useEffect, useState, type ReactNode } from 'react';

const LOCAL_MEDIA = /^\/api\/media\/(teams|leagues|players)\/(\d+)\.png$/;
/**
 * Novas tentativas no nosso servidor, com espera: cobre a API reiniciando por alguns
 * segundos (no npm run dev, a cada arquivo salvo) sem desistir do escudo.
 */
const RETRY_DELAYS_MS = [1500, 4000];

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
  /** CDN do provedor direto pelo navegador. */
  cdn?: boolean;
  /** Espera antes de tentar este endereço (nova tentativa depois de um erro). */
  delayMs?: number;
}

/**
 * A CDN direta falhou uma vez nesta sessão (rede que bloqueia media.api-sports.io)?
 * Então não adianta tentar de novo a cada escudo: fica guardado na aba.
 */
const CDN_KEY = 'pf:cdn-falhou';
let cdnFailed = (() => {
  try {
    return sessionStorage.getItem(CDN_KEY) === '1';
  } catch {
    return false;
  }
})();
function markCdnFailed() {
  cdnFailed = true;
  try {
    sessionStorage.setItem(CDN_KEY, '1');
  } catch {
    // armazenamento bloqueado: vale só até recarregar a página
  }
}

/**
 * Endereços a tentar, em ordem: a versão pequena do cache da nossa API (tamanho
 * da tela, com srcset 1x/2x), ela de novo depois de 1,5 s e de mais 4 s (uma
 * conexão derrubada ou a API reiniciando não devem custar o escudo) e, por fim, a CDN pública do provedor direto pelo
 * navegador (em rede corporativa às vezes o servidor não alcança a CDN e o
 * navegador sim). Se a CDN já falhou nesta sessão, ela sai da lista.
 */
export function imageSources(
  src: string | null,
  size: number,
  dpr = screenDpr(),
  cdn = !cdnFailed,
): ImageSource[] {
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
    ...RETRY_DELAYS_MS.map((delayMs, i) => ({ ...local(`&tentativa=${i + 2}`), delayMs })),
    ...(cdn
      ? [{ src: `https://media.api-sports.io/football/${m[1]}/${m[2]}.png`, cdn: true }]
      : []),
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
 * carrega, entrada suave e reserva (sigla) só quando todos os endereços falharam.
 * Imagem lenta não é falha: só troca de endereço no erro de verdade (onError),
 * nunca por tempo, para não cancelar um download que ainda vai chegar.
 * `priority`: aparece logo de cara (placar, topo da lista), então não espera a rolagem.
 */
export function MediaImage({
  src,
  size,
  fallback,
  className = '',
  rounded = false,
  priority = false,
  overlay,
}: {
  src: string | null;
  size: number;
  fallback: ReactNode;
  className?: string;
  rounded?: boolean;
  priority?: boolean;
  /** Desenhado por cima quando a imagem carrega (ex.: escudo no canto da foto); nunca sobre a reserva. */
  overlay?: ReactNode;
}) {
  const sources = imageSources(src, size);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // Endereço novo: recomeça do primeiro. Durante a renderização, não num efeito:
  // com a imagem já na memória do navegador, o onLoad pode chegar antes do efeito
  // de montagem, que então desfaria o "carregado" e deixaria o escudo invisível.
  const [shownSrc, setShownSrc] = useState(src);
  if (shownSrc !== src) {
    setShownSrc(src);
    setIndex(0);
    setLoaded(false);
  }

  // Nova tentativa: espera um pouco antes de pedir de novo (o espaço neutro continua).
  // "Pronto" é marcado por tentativa, para o pedido não sair antes da espera.
  const delay = sources[index]?.delayMs ?? 0;
  const attempt = `${src}#${index}`;
  const [readyAttempt, setReadyAttempt] = useState<string | null>(null);
  const ready = !delay || readyAttempt === attempt;
  useEffect(() => {
    if (!delay) return;
    const t = window.setTimeout(() => setReadyAttempt(attempt), delay);
    return () => window.clearTimeout(t);
  }, [attempt, delay]);

  if (index >= sources.length) return <>{fallback}</>;
  const current = sources[index];

  return (
    <span
      className={`relative inline-block shrink-0 ${rounded ? 'rounded-full' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      {!loaded && (
        <span
          aria-hidden
          className={`absolute inset-[12%] bg-wash ${rounded ? 'rounded-full' : 'rounded-md'}`}
        />
      )}
      {ready && (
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
            if (current.cdn) markCdnFailed();
            setLoaded(false);
            setIndex((i) => i + 1);
          }}
          className={`relative h-full w-full transition-opacity duration-200 ${rounded ? 'rounded-full object-cover' : 'object-contain'} ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {loaded && overlay}
    </span>
  );
}
