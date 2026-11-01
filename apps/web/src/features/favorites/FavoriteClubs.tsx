import { Link } from 'react-router-dom';
import type { ClubSummaryDTO } from '@pf/shared';
import { clubPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { StarIcon } from '../../components/icons';
import { useFavorites } from './favorites';

/** Botão "Seguir / Seguindo" do painel do clube. */
export function FollowButton({ club }: { club: ClubSummaryDTO }) {
  const { isFavorite, toggle } = useFavorites();
  const on = isFavorite(club.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => toggle(club)}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[14px] font-medium transition-colors ${
        on
          ? 'border-pin/30 bg-pin-soft text-pin'
          : 'border-line bg-card text-ink hover:border-ink/30'
      }`}
    >
      <StarIcon width={16} height={16} filled={on} />
      {on ? 'Seguindo' : 'Seguir'}
    </button>
  );
}

/** Atalhos para os clubes seguidos, no canto do globo (tela inicial). */
export function FavoritesShortcut() {
  const { list } = useFavorites();
  if (!list.length) return null;
  return (
    <nav
      aria-label="Seus clubes"
      className="pointer-events-auto inline-block rounded-2xl border border-white/60 bg-card/85 px-4 py-3 shadow-lift backdrop-blur"
    >
      <p className="mb-2 text-[12.5px] text-muted">Seus clubes</p>
      <ul className="flex flex-wrap gap-1.5">
        {list.slice(0, 6).map((c) => (
          <li key={c.id}>
            <Link
              to={clubPath(c.id)}
              className="flex items-center gap-1.5 rounded-lg py-1 pl-1 pr-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-wash"
            >
              <ClubCrest club={c} size={22} />
              {c.shortName ?? c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Lista para a busca vazia. */
export function FavoritesList() {
  const { list } = useFavorites();
  if (!list.length) return null;
  return (
    <ul className="divide-y divide-line">
      {list.map((c) => (
        <li key={c.id}>
          <Link
            to={clubPath(c.id)}
            className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 text-[15px] text-ink transition-colors hover:bg-wash"
          >
            <ClubCrest club={c} size={28} />
            {c.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
