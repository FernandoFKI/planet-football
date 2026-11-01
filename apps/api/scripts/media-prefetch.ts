/**
 * Baixa escudos e logos de tudo o que está no banco para apps/api/.cache/media.
 *
 *   npm run media:prefetch -w @pf/api
 *
 * Útil depois de importar uma temporada ou antes de gravar telas/GIF.
 */
import { closeDb, getDb } from '../src/db/client';
import { prefetchMedia } from '../src/services/mediaPrefetch';

prefetchMedia(getDb())
  .then((r) => {
    if (r.failed.length) {
      console.log(
        '\n  Algumas imagens não vieram. Rode "npm run media:check -w @pf/api" para ver o motivo.',
      );
    }
  })
  .catch((e) => {
    console.error(`✘ ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  })
  .finally(closeDb);
