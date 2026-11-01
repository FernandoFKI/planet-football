import type { HealthResponse } from '@pf/shared';
import { env } from '../config/env';

export function getHealth(): HealthResponse {
  return {
    status: 'ok',
    service: 'planet-football-api',
    version: env.version,
    timeUtc: new Date().toISOString(),
  };
}
