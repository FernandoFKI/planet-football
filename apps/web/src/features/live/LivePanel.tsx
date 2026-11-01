import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LIVE_ROOM } from '@pf/shared';
import { matchPath } from '../../app/routes';
import { MatchList } from '../../components/MatchRow';
import { Panel, SectionTitle } from '../../components/Panel';
import { Segmented } from '../../components/Segmented';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { useLiveVersion } from '../../hooks/useLive';
import { api } from '../../services/api';
import { replayStatus, startReplay, stopReplay } from '../../services/replay';

const SPEEDS = [10, 20, 60];

function ReplayControls({ onChanged }: { onChanged: () => void }) {
  const navigate = useNavigate();
  const [tick, setTick] = useState(0);
  const status = useApi(`replay:${tick}`, (s) => replayStatus(s));
  const [recording, setRecording] = useState<string>('');
  const [speed, setSpeed] = useState(20);
  const [varDemo, setVarDemo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = status.data;
  if (!data?.available || !data.recordings.length) return null;

  if (!data.controls) {
    return (
      <section className="mt-7 rounded-2xl bg-wash p-4">
        <SectionTitle>Replay contínuo</SectionTitle>
        <p className="text-[14px] leading-relaxed text-muted">
          Nesta demonstração, partidas reais já disputadas são reapresentadas sem parar, como se
          fossem ao vivo, pelo mesmo caminho dos dados reais. A próxima começa cerca de um minuto
          depois do apito final.
        </p>
        {data.running && !data.running.finished && (
          <button
            type="button"
            onClick={() => navigate(matchPath(data.running!.matchId))}
            className="mt-3 rounded-lg bg-ink px-4 py-2 text-[14px] font-semibold text-white hover:bg-ink/90"
          >
            Ver a partida
          </button>
        )}
      </section>
    );
  }
  const selected = recording || data.recordings[0].id;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const { matchId } = await startReplay(selected, speed, varDemo);
      onChanged();
      navigate(matchPath(matchId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setStopping(true);
    setError(null);
    try {
      await stopReplay();
      setTick((t) => t + 1);
      onChanged();
    } catch (e) {
      setError(`Não foi possível parar: ${(e as Error).message}`);
    } finally {
      setStopping(false);
    }
  };

  return (
    <section className="mt-7 rounded-2xl bg-wash p-4">
      <SectionTitle>Reviver uma partida</SectionTitle>
      <p className="mb-4 text-[14px] leading-relaxed text-muted">
        Uma partida real reapresentada como se fosse agora, lance a lance, pelo mesmo caminho dos
        dados ao vivo.
      </p>

      {data.running && !data.running.finished ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(matchPath(data.running!.matchId))}
            className="rounded-lg bg-ink px-4 py-2 text-[14px] font-semibold text-white hover:bg-ink/90"
          >
            Ver a partida
          </button>
          <button
            type="button"
            disabled={stopping}
            onClick={stop}
            className="rounded-lg border border-line bg-card px-4 py-2 text-[14px] text-ink hover:border-pin hover:text-pin"
          >
            {stopping ? 'Parando…' : 'Parar'}
          </button>
          {error && (
            <p role="alert" className="w-full text-[14px] text-pin">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {data.recordings.length > 1 && (
            <label className="block text-sm">
              <span className="mb-1 block text-muted">Partida</span>
              <select
                value={selected}
                onChange={(e) => setRecording(e.target.value)}
                className="w-full rounded-lg border border-line bg-card px-3 py-2 text-[14.5px] text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-pin"
              >
                {data.recordings.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} · {new Date(r.date).toLocaleDateString('pt-BR')}
                  </option>
                ))}
              </select>
            </label>
          )}
          {data.recordings.length === 1 && (
            <p className="text-[17px] font-semibold text-ink wdth-semi">
              {data.recordings[0].label}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 text-[14px]">
            <span className="text-muted">Velocidade</span>
            <Segmented
              label="Velocidade do replay"
              tone="plain"
              options={SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
              value={speed}
              onChange={setSpeed}
            />
          </div>
          <p className="text-[13px] text-muted">
            Os 90 minutos passam em cerca de {Math.round(100 / speed)} minutos.
          </p>

          <label className="flex items-start gap-2.5 text-[14px] text-ink">
            <input
              type="checkbox"
              checked={varDemo}
              onChange={(e) => setVarDemo(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#D2452F]"
            />
            <span>
              Incluir um gol anulado pelo VAR
              <span className="block text-[13px] text-muted">
                Lance inventado, para ver a correção acontecer.
              </span>
            </span>
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={start}
            className="w-full rounded-lg bg-pin px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#B93A26] disabled:opacity-50"
          >
            {busy ? 'Começando…' : 'Começar a partida'}
          </button>
          {error && (
            <p role="alert" className="text-[14px] text-pin">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function LivePanel({ onClose }: { onClose: () => void }) {
  const [manual, setManual] = useState(0);
  const version = useLiveVersion(LIVE_ROOM, ['score:update', 'status:update']);
  const live = useApi(`live:${version}:${manual}`, (s) => api.live(s));

  return (
    <Panel kicker="Jogos" title="Ao vivo" onClose={onClose} closeLabel="Voltar para a agenda">
      {live.status === 'error' && <ErrorBox error={live.error} />}
      {live.status === 'loading' && !live.data && <Loading />}
      {live.data?.length === 0 && <Empty>Nenhuma partida rolando neste momento.</Empty>}
      {!!live.data?.length && <MatchList matches={live.data} />}
      <ReplayControls onChanged={() => setManual((n) => n + 1)} />
    </Panel>
  );
}
