import type { ComponentType, SVGProps } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { EXPLORE_PATH, navSection, type NavSection } from '../app/routes';
import { MINIGAMES_ON } from '../app/features';
import { GameIcon, GlobeIcon, HomeIcon, MatchesIcon, TableIcon } from './icons';

interface Item {
  id: NavSection;
  to: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const ITEMS: Item[] = [
  { id: 'inicio', to: '/', label: 'Início', Icon: HomeIcon },
  { id: 'jogos', to: '/agenda', label: 'Jogos', Icon: MatchesIcon },
  { id: 'tabelas', to: '/competitions', label: 'Tabelas', Icon: TableIcon },
  { id: 'explorar', to: EXPLORE_PATH, label: 'Explorar', Icon: GlobeIcon },
  ...(MINIGAMES_ON
    ? [{ id: 'minijogos' as const, to: '/minijogos', label: 'Minijogos', Icon: GameIcon }]
    : []),
];

/**
 * Barra de baixo do celular (abaixo de 640 px), no lugar dos links do topo.
 * O polegar alcança, e cada item tem 44 px ou mais de altura.
 */
export function BottomNav() {
  const { pathname } = useLocation();
  const current = navSection(pathname);
  return (
    <nav
      aria-label="Seções"
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-[105] border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      <ul className="mx-auto flex max-w-md">
        {ITEMS.map(({ id, to, label, Icon }) => {
          const active = current === id;
          return (
            <li key={id} className="flex-1">
              <Link
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pin ${
                  active ? 'font-semibold text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {active && (
                  <span
                    className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-pin"
                    aria-hidden
                  />
                )}
                <Icon strokeWidth={active ? 2 : 1.6} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
