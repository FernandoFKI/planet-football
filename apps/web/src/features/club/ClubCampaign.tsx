import { Link } from 'react-router-dom';
import type { ClubCampaignDTO, StandingZone } from '@pf/shared';
import { competitionPath } from '../../app/routes';
import { acronym, Logo } from '../../components/Logo';
import { ChevronRight } from '../../components/icons';

const ZONE_TEXT: Record<StandingZone, { text: string; cls: string }> = {
  LIBERTADORES: { text: 'na zona da Libertadores', cls: 'bg-[#E3EDF7] text-[#24598F]' },
  PRE_LIBERTADORES: { text: 'na zona da pré-Libertadores', cls: 'bg-[#E3EDF7] text-[#24598F]' },
  SUDAMERICANA: { text: 'na zona da Sul-Americana', cls: 'bg-[#DDEFE2] text-[#24704A]' },
  RELEGATION: { text: 'na zona de rebaixamento', cls: 'bg-pin-soft text-pin' },
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="text-[17px] font-semibold text-ink tabular wdth-semi">{value}</dd>
    </div>
  );
}

/** Posição e números do clube na liga mais recente. */
export function ClubCampaign({ campaign }: { campaign: ClubCampaignDTO }) {
  const { row, competition } = campaign;
  const zone = row.zone ? ZONE_TEXT[row.zone] : null;
  const gd = row.goalDifference > 0 ? `+${row.goalDifference}` : String(row.goalDifference);

  return (
    <Link
      to={competitionPath(competition.id)}
      className="group block rounded-2xl border border-line p-4 transition-colors hover:border-ink/25"
    >
      <div className="flex items-center gap-2.5">
        <Logo src={competition.logoUrl} fallback={acronym(competition.name)} size={28} />
        <p className="min-w-0 flex-1 truncate text-[14px] text-muted">
          {competition.name} {campaign.season}
        </p>
        <ChevronRight className="text-faint transition-transform group-hover:translate-x-0.5" />
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-[34px] font-bold leading-none text-ink tabular wdth-semi">
          {row.position}º
        </span>
        <span className="text-[14px] text-muted">de {campaign.totalTeams}</span>
        {zone && (
          <span className={`rounded-md px-1.5 py-0.5 text-[12.5px] font-medium ${zone.cls}`}>
            {zone.text}
          </span>
        )}
      </p>
      <dl className="mt-4 grid grid-cols-4 gap-2">
        <Stat label="Pontos" value={row.points} />
        <Stat label="Jogos" value={row.played} />
        <Stat label="V-E-D" value={`${row.wins}-${row.draws}-${row.losses}`} />
        <Stat label="Saldo" value={gd} />
      </dl>
    </Link>
  );
}
