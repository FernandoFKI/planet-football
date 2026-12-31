import { Link } from 'react-router-dom';
import { minigamesPath } from '../../app/routes';
import { ChevronRight } from '../../components/icons';
import { Panel } from '../../components/Panel';
import { Draft } from './Draft';
import { GuessScore } from './GuessScore';
import { useRecords, type GameId } from './records';
import { StadiumQuiz } from './StadiumQuiz';

/** Os jogos: o endereço é /minijogos/<slug>. */
export const GAMES: {
  slug: string;
  id: GameId;
  title: string;
  pitch: string;
  rules: string;
}[] = [
  {
    slug: 'placar-exato',
    id: 'placar',
    title: 'Placar exato',
    pitch: 'Cinco partidas reais da base. Você sabe como terminaram?',
    rules: 'Placar exato vale 3 pontos; acertar quem venceu (ou o empate) vale 1.',
  },
  {
    slug: 'de-quem-e-o-estadio',
    id: 'estadio',
    title: 'De quem é o estádio?',
    pitch: 'A planta do estádio nas cores da casa, a cidade e a capacidade.',
    rules: 'Cinco estádios, quatro clubes para cada um. O nome aparece depois da resposta.',
  },
  {
    slug: 'time-do-sorteio',
    id: 'sorteio',
    title: 'Time do sorteio',
    pitch: 'O sorteio tira o clube, você escolhe o jogador. Monte cinco e dispute o mata-mata.',
    rules:
      'A força de cada jogador vem dos números dele nas partidas importadas e só aparece no fim. A campanha tem quartas, semifinal e final.',
  },
];

function recordText(id: GameId, r: ReturnType<typeof useRecords>[GameId]) {
  if (!r) return 'Ainda não jogou';
  if (id === 'placar') return `Recorde: ${r.best} de 15`;
  if (id === 'estadio') return `Recorde: ${r.best} de 5`;
  return r.titles ? `${r.titles} ${r.titles === 1 ? 'título' : 'títulos'}` : 'Sem título ainda';
}

export function MinigamesPanel({ game, onClose }: { game: string | null; onClose: () => void }) {
  const records = useRecords();
  const current = GAMES.find((g) => g.slug === game) ?? null;

  if (current) {
    return (
      <Panel
        kicker="Minijogos"
        title={current.title}
        onClose={onClose}
        closeLabel="Voltar aos minijogos"
      >
        <p className="-mt-1 mb-5 text-[14px] leading-relaxed text-muted">{current.rules}</p>
        {current.id === 'placar' && <GuessScore />}
        {current.id === 'estadio' && <StadiumQuiz />}
        {current.id === 'sorteio' && <Draft />}
      </Panel>
    );
  }

  return (
    <Panel
      kicker="Minijogos"
      title="Jogue com a base"
      onClose={onClose}
      closeLabel="Voltar ao início"
    >
      <p className="-mt-1 mb-5 text-[14.5px] leading-relaxed text-muted">
        Jogos curtos com partidas, estádios e jogadores de verdade. Os recordes ficam só neste
        navegador.
      </p>
      <ul className="space-y-2.5">
        {GAMES.map((g, i) => (
          <li key={g.slug}>
            <Link
              to={minigamesPath(g.slug)}
              className="group flex items-start gap-3.5 rounded-2xl border border-line px-4 py-3.5 transition-colors hover:border-ink/30 hover:bg-wash"
            >
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wash text-[15px] font-bold text-ink tabular wdth-semi group-hover:bg-card"
                aria-hidden
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16.5px] font-semibold text-ink wdth-semi">
                  {g.title}
                </span>
                <span className="mt-0.5 block text-[14px] leading-snug text-muted">{g.pitch}</span>
                <span className="mt-2 block text-[12.5px] text-faint">
                  {recordText(g.id, records[g.id])}
                </span>
              </span>
              <ChevronRight className="mt-2 text-faint transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
