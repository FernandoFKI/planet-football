import type { ClubSummaryDTO, HeadToHeadDTO } from '@pf/shared';
import { ClubCrest } from '../../components/ClubCrest';
import { MatchList } from '../../components/MatchRow';
import { SectionTitle } from '../../components/Panel';
import { Empty } from '../../components/States';
import { useDisplay } from '../../app/display';
import { INK, readableColor } from '../../utils/color';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Retrospecto entre os dois clubes nos jogos importados. */
export function HeadToHead({
  data,
  home,
  away,
}: {
  data: HeadToHeadDTO;
  home: ClubSummaryDTO;
  away: ClubSummaryDTO;
}) {
  const { dark } = useDisplay();
  const homeColor = readableColor(home.primaryColor, home.secondaryColor, INK, dark);
  let awayColor = readableColor(away.primaryColor, away.secondaryColor, '#5E89AC', dark);
  if (awayColor.toLowerCase() === homeColor.toLowerCase()) awayColor = '#8B97A0';

  return (
    <section aria-label="Retrospecto" className="mt-7">
      <SectionTitle aside={data.played ? plural(data.played, 'jogo', 'jogos') : undefined}>
        Retrospecto
      </SectionTitle>
      {data.played === 0 ? (
        <Empty>É o primeiro encontro entre os dois nas partidas importadas.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
            <div className="flex items-center gap-2">
              <ClubCrest club={home} size={26} />
              <span className="text-[30px] font-bold leading-none text-ink tabular wdth-semi">
                {data.homeWins}
              </span>
            </div>
            <p className="pb-0.5 text-center text-[13px] text-muted">
              {plural(data.draws, 'empate', 'empates')}
            </p>
            <div className="flex items-center justify-end gap-2">
              <span className="text-[30px] font-bold leading-none text-ink tabular wdth-semi">
                {data.awayWins}
              </span>
              <ClubCrest club={away} size={26} />
            </div>
          </div>
          <div
            className="mt-3 flex h-2 overflow-hidden rounded-full bg-wash"
            role="img"
            aria-label={`${home.shortName ?? home.name} ${data.homeWins} vitórias, ${data.draws} empates, ${away.shortName ?? away.name} ${data.awayWins} vitórias`}
          >
            <span style={{ flex: data.homeWins, background: homeColor }} />
            <span style={{ flex: data.draws }} className="bg-line" />
            <span style={{ flex: data.awayWins, background: awayColor }} />
          </div>
          <p className="mt-2 text-[13px] text-muted">
            Gols: {data.homeGoals} a {data.awayGoals}
          </p>
          <div className="mt-3">
            <MatchList matches={data.matches} />
          </div>
        </>
      )}
    </section>
  );
}
