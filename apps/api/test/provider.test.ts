import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ApiFootballError,
  type ApiFootballClient,
} from '../src/integrations/providers/api-football/client';
import { ApiFootballProvider } from '../src/integrations/providers/api-football/provider';

const raw = JSON.parse(
  readFileSync(new URL('./fixtures/api-football/fixture-1180459.json', import.meta.url), 'utf8'),
).response[0];

/** Cliente falso que imita o plano gratuito: recusa `ids`, aceita `id`. */
function freePlanClient() {
  const calls: Record<string, string>[] = [];
  const client = {
    get: async (_path: string, params: Record<string, string>) => {
      calls.push(params);
      if (params.ids)
        throw new ApiFootballError('Free plans do not have access to the Ids parameter.');
      if (params.id === '1180459') return [raw];
      return [];
    },
  } as unknown as ApiFootballClient;
  return { client, calls };
}

describe('ApiFootballProvider no plano gratuito', () => {
  it('cai para 1 chamada por partida e não tenta lote de novo', async () => {
    const { client, calls } = freePlanClient();
    const warnings: string[] = [];
    const p = new ApiFootballProvider(client, (w) => warnings.push(w));

    const results = await p.getFixtureSnapshots(['1180459', '999']);
    expect(results[0].ok).toBe(true);
    expect(results[1]).toMatchObject({ ok: false, externalId: '999' });
    expect(calls.map((c) => Object.keys(c)[0])).toEqual(['ids', 'id', 'id']);
    expect(warnings[0]).toMatch(/1 chamada por partida/);

    await p.getFixtureSnapshots(['1180459', '999']);
    expect(calls.filter((c) => c.ids)).toHaveLength(1); // lembrou que lote não é permitido
  });

  it('outros erros continuam subindo', async () => {
    const client = {
      get: async () => {
        throw new ApiFootballError('Your account is suspended');
      },
    } as unknown as ApiFootballClient;
    await expect(new ApiFootballProvider(client).getFixtureSnapshots(['1', '2'])).rejects.toThrow(
      'suspended',
    );
  });
});
