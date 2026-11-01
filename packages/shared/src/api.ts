/** Formato padrão de erro da API (ARCHITECTURE.md §14). */
export interface ApiError {
  error: { code: string; message: string };
}

export interface HealthResponse {
  status: 'ok';
  service: 'planet-football-api';
  version: string;
  timeUtc: string;
}
