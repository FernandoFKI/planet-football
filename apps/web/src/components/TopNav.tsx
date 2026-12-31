import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { MINIGAMES_ON } from '../app/features';
import { minigamesPath, navSection, searchPath } from '../app/routes';
import { SearchIcon } from './icons';

const linkClass = (active: boolean) =>
  `relative flex min-h-11 shrink-0 items-center rounded-md px-2 text-[14.5px] max-[359px]:px-1.5 max-[359px]:text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:min-h-0 sm:px-3 sm:py-2 ${
    active
      ? 'font-semibold text-ink after:absolute after:inset-x-2 after:bottom-1 after:h-[2px] after:rounded-full after:bg-pin sm:after:inset-x-3 sm:after:-bottom-px'
      : 'text-muted hover:text-ink'
  }`;

export function TopNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  // No celular as seções ficam na barra de baixo (BottomNav) e a busca ocupa o topo.
  const input = useRef<HTMLInputElement>(null);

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
      input.current?.blur();
      navigate(searchPath(q.trim()));
    } else setTooShort(true);
  };

  const section = navSection(pathname);
  const tables = section === 'tabelas';
  const games = section === 'jogos';
  const minigames = section === 'minijogos';
  const exploring = !tables && !games && !minigames && pathname !== '/search';

  return (
    <nav
      aria-label="Principal"
      className="pointer-events-auto flex min-w-0 flex-1 items-center gap-0.5 rounded-xl border border-line bg-card/90 px-1 shadow-lift backdrop-blur sm:w-auto sm:flex-none sm:gap-1 sm:py-1 sm:pl-1.5 sm:pr-1.5"
    >
      <div className="hidden items-center gap-1 sm:flex">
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
        {MINIGAMES_ON && (
          <Link
            to={minigamesPath()}
            className={linkClass(minigames)}
            aria-current={minigames ? 'page' : undefined}
          >
            Minijogos
          </Link>
        )}
      </div>
      <form
        onSubmit={submit}
        role="search"
        className="relative flex min-w-0 flex-1 items-center gap-1 py-1 sm:ml-1 sm:flex-none sm:py-0"
      >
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
          ref={input}
          onKeyDown={(e) => {
            // Esc limpa a busca (e não navega: o App ignora Esc dentro de campos)
            if (e.key === 'Escape' && q) setQ('');
          }}
          enterKeyHint="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setTooShort(false);
          }}
          aria-describedby={tooShort ? 'search-hint' : undefined}
          placeholder="Buscar clube, jogador…"
          className="h-10 w-full rounded-lg border border-transparent bg-wash pl-8 pr-3 [&::-webkit-search-cancel-button]:appearance-none text-[16px] text-ink placeholder:text-faint focus:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-pin sm:h-auto sm:w-52 sm:py-1.5 sm:text-[14px]"
        />
        <p
          id="search-hint"
          role="status"
          className={`absolute right-0 top-full mt-2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[12.5px] text-card shadow-lift ${tooShort ? '' : 'sr-only'}`}
        >
          {tooShort ? 'Digite ao menos 2 letras' : ''}
        </p>
      </form>
    </nav>
  );
}
