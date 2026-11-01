import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { searchPath } from '../app/routes';
import { SearchIcon } from './icons';

const linkClass = (active: boolean) =>
  `relative shrink-0 px-2.5 py-2 text-[14.5px] transition-colors sm:px-3 ${
    active
      ? 'font-semibold text-ink after:absolute after:inset-x-2.5 after:-bottom-px after:h-[2px] after:rounded-full after:bg-pin sm:after:inset-x-3'
      : 'text-muted hover:text-ink'
  }`;

export function TopNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');

  useEffect(() => {
    if (pathname === '/search') setQ(params.get('q') ?? '');
  }, [pathname, params]);

  const [tooShort, setTooShort] = useState(false);
  useEffect(() => {
    if (!tooShort) return;
    const t = window.setTimeout(() => setTooShort(false), 2600);
    return () => window.clearTimeout(t);
  }, [tooShort]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim().length >= 2) {
      setTooShort(false);
      navigate(searchPath(q.trim()));
    } else setTooShort(true);
  };

  const tables = pathname === '/competitions' || pathname.startsWith('/competition/');
  const games = pathname === '/agenda' || pathname === '/live';
  const exploring = !tables && !games && pathname !== '/search';

  return (
    <nav
      aria-label="Principal"
      className="pointer-events-auto flex w-full items-center gap-1 rounded-xl border border-line bg-card/90 py-1 pl-1.5 pr-1.5 shadow-lift backdrop-blur sm:w-auto"
    >
      <Link to="/" className={linkClass(exploring)} aria-current={exploring ? 'page' : undefined}>
        Explorar
      </Link>
      <Link to="/agenda" className={linkClass(games)} aria-current={games ? 'page' : undefined}>
        Jogos
      </Link>
      <Link
        to="/competitions"
        className={linkClass(tables)}
        aria-current={tables ? 'page' : undefined}
      >
        Tabelas
      </Link>
      <form onSubmit={submit} role="search" className="relative ml-1 min-w-0 flex-1 sm:flex-none">
        <label className="sr-only" htmlFor="global-search">
          Buscar clube, jogador, estádio ou lugar
        </label>
        <SearchIcon
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
          width={16}
          height={16}
        />
        <input
          id="global-search"
          type="search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setTooShort(false);
          }}
          aria-describedby={tooShort ? 'search-hint' : undefined}
          placeholder="Clube, jogador…"
          className="w-full rounded-lg border border-transparent bg-wash py-1.5 pl-8 pr-3 text-[14px] text-ink placeholder:text-faint focus:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:w-52"
        />
        <p
          id="search-hint"
          role="status"
          className={`absolute right-0 top-full mt-2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[12.5px] text-white shadow-lift ${tooShort ? '' : 'sr-only'}`}
        >
          {tooShort ? 'Digite ao menos 2 letras' : ''}
        </p>
      </form>
    </nav>
  );
}
