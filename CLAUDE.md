# Planet Football 3D — guia para o Claude Code

Site de futebol com um globo 3D: planeta → país → estado → estádio → partida. Projeto de portfólio do João (GitHub: FernandoFKI). Toda a interface, os commits e as conversas são em **português do Brasil**.

## Comandos

```bash
npm install                          # na raiz (workspaces: @pf/web, @pf/api, @pf/shared)
npm run dev                          # API (3333) + site (5173) com recarga
npm test                             # unidade + integração (os de banco pulam sem DATABASE_URL)
npm run lint && npx prettier --check .
npm run build                        # tipos da API + build do site
npm run e2e                          # Playwright: fluxos + acessibilidade (precisa de build e banco com seed)
npm run db:migrate -w @pf/api        # aplica migrations (seguro)
npm run db:seed -w @pf/api           # dados de exemplo (idempotente)
npm run import:season -w @pf/api -- --season 2024   # importa da API-Football (gasta cota)
npm run media:check -w @pf/api       # diagnostica por que os escudos não carregam
npm run media:prefetch -w @pf/api    # baixa escudos/logos para o cache local
```

⚠️ `npm run db:reset -w @pf/api` **apaga o banco inteiro** (inclusive a temporada importada). Nunca rode sem o João pedir. Para testes de integração no banco dele, prefira não rodar `npm test` contra o banco com dados reais sem avisar: os testes de escrita criam partidas de teste.

## Antes de dizer que terminou

1. `npx tsc --noEmit -p apps/web` e `npx tsc --noEmit -p apps/api`
2. `npm run lint` e `npx prettier --check .`
3. `npm test`
4. Mudou tela? Rode `npm run build && npm run e2e` (inclui axe-core) e confira no navegador.

## Mapa do código

- `packages/shared/src/dto.ts` — contratos da API (DTOs). Mudou resposta da API? Mude aqui primeiro.
- `apps/api/src/` — Express + Drizzle (MySQL/MariaDB) + Socket.IO
  - `routes/index.ts` → `controllers/` (validação Zod) → `services/` (regras) → `repositories/` (SQL)
  - `integrations/providers/api-football/` — cliente, normalizador (API → modelos internos)
  - `ingestion/` — gravação e reconciliação de lances (gol anulado só após 2 snapshots sem ele)
  - `live/` — agendador por faixas e replay
  - `services/media.service.ts` — cache de escudos/logos/fotos (`/api/media/:kind/:id.png`)
  - funções puras com teste: `calendar.ts`, `headToHead.ts`, `playerStats.ts`, `squad.ts`
- `apps/web/src/`
  - `app/App.tsx` — a URL decide câmera e painel; `app/routes.ts` — todas as rotas
  - `scenes/globe/` — globo (R3F), `scenes/stadium/` — estádio procedural, torcida, tela cheia
  - `features/<área>/` — painéis (partida, clube, jogador, agenda, competição…)
  - `components/` — peças reutilizáveis: `Panel`, `Tabs` (abas acessíveis + `useQueryState`), `Segmented`, `MediaImage`, `ClubCrest`, `Logo`, `States`
- `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/ROADMAP.md` — decisões e estado. Atualize ao terminar uma etapa.

## Regras de interface (siga sempre)

- **Visual "globo político de mesa"**: fundo claro, tinta `ink`, cinzas `muted`/`faint`, **um único acento** (`pin`, vermelho). Use os tokens do `tailwind.config.js`, nunca cores soltas novas sem motivo.
- Fonte Archivo (eixo de largura: `wdth-semi` em títulos/placar). Números em colunas: `tabular`.
- Texto em pt-BR natural: só a primeira letra maiúscula, vírgula em vez de "·", sem rótulos em caixa-alta espaçada, reticências "…" em placeholders e carregamentos.
- Escudo/logo/foto sempre por `ClubCrest`/`Logo`/`MediaImage` (tentam o cache da API, depois a CDN, depois a sigla nas cores do clube). Nunca `<img>` solto.
- Abas sempre com `Tabs` + `TabPanel`; estado que vale compartilhar vai para a URL com `useQueryState` (ex.: `?aba=numeros`).
- Foco visível: nunca `outline-none` sem `focus-visible:ring-2 focus-visible:ring-pin`.
- Movimento: respeite `display.reducedMotion`; animação contínua precisa de botão de pausa.
- Mensagens de erro dizem o próximo passo ("Tentar de novo"); nunca mostram comandos de terminal ao usuário final.
- Datas e números com `Intl` (`utils/format.ts`); dia da agenda no fuso do navegador (`tzOffsetFor`).
- Painel novo: use `Panel` com `title` ou `label` (nome para leitor de tela).

## Dados e segredos

- `apps/api/.env` tem a chave da API-Football e a senha do banco: **nunca** leia em voz alta, copie, commite ou cole em logs.
- Respostas da API-Football (`apps/api/replays/raw/`) e o cache de mídia (`apps/api/.cache/`) são dados licenciados: não versionar.
- Não inventar dados como se fossem reais (partidas, placares, jogadores). Dados de teste ficam só em testes.
- Plano gratuito da API: temporadas 2022–2024, 100 chamadas/dia, sem o parâmetro `ids` (o cliente já trata).

## Ambiente do João

Windows, projeto em `F:\planet-football`, banco MySQL no Clever Cloud (ou MariaDB local). Comandos de shell devem funcionar no PowerShell (evite `rm -rf`, `&&` encadeado longo em scripts npm; prefira scripts Node/tsx).
