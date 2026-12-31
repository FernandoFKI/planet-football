import type { ClubSummaryDTO } from '@pf/shared';
import { CLUB_FALLBACK, textOn } from '../utils/color';
import { initials } from '../utils/format';
import { MediaImage } from './MediaImage';

/** Escudo do clube; sem logo (ou se nenhum endereço responder), um botão nas cores do clube. */
export function ClubCrest({
  club,
  size = 28,
  priority = false,
}: {
  club: ClubSummaryDTO;
  size?: number;
  /** Visível logo de cara (placar, topo da lista): não espera a rolagem. */
  priority?: boolean;
}) {
  return (
    <MediaImage
      src={club.logoUrl}
      size={size}
      priority={priority}
      fallback={<CrestFallback club={club} size={size} />}
    />
  );
}

/** Sigla nas cores do clube, sem imagem (minijogos: nenhum escudo protegido). */
export function ClubBadge({ club, size = 28 }: { club: ClubSummaryDTO; size?: number }) {
  return <CrestFallback club={club} size={size} />;
}

function CrestFallback({ club, size }: { club: ClubSummaryDTO; size: number }) {
  const bg = club.primaryColor ?? CLUB_FALLBACK;
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold wdth-condensed"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: bg,
        color: club.textColor ?? textOn(bg),
        boxShadow: `inset 0 0 0 ${Math.max(1.5, size / 16)}px ${club.secondaryColor ?? 'rgba(0,0,0,.08)'}, 0 0 0 1px rgba(22,35,45,.08)`,
      }}
    >
      {initials(club.name)}
    </span>
  );
}
