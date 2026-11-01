import type { ReplayStatusDTO } from '@pf/shared';

export async function replayStatus(signal?: AbortSignal): Promise<ReplayStatusDTO> {
  const res = await fetch('/api/replay', { signal });
  if (!res.ok) return { available: false, controls: false, running: null, recordings: [] };
  return res.json();
}

export async function startReplay(recordingId: string, speed: number, varDemo: boolean) {
  const res = await fetch('/api/replay/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ recordingId, speed, varDemo }),
  });
  if (!res.ok) throw new Error('Não foi possível iniciar o replay.');
  return (await res.json()) as { matchId: number };
}

export async function stopReplay() {
  await fetch('/api/replay/stop', { method: 'POST' });
}
