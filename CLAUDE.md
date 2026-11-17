# Planet Football 3D — guia para o Claude Code

Site de futebol com um globo 3D: planeta → país → estado → estádio → partida. Projeto de portfólio do João (GitHub: FernandoFKI). Toda a interface, os commits e as conversas são em **português do Brasil**.

## Comandos

```bash
npm install                          # na raiz (workspaces: @pf/web, @pf/api, @pf/shared)
npm run dev                          # API (3333) + site (5173) com recarga
npm run test:unit                    # PADRÃO: site + API, pulando os testes de banco (SKIP_DB_TESTS=1)
npm test                             # inclui os de banco: só com banco local vazio e se o João pedir
npm run lint && npx prettier --check .
npm run build                        # tipos da API + build do site
npm run e2e                          # Playwright (precisa de banco com seed): só com banco local e se o João pedir
npm run db:migrate -w @pf/api        # aplica migrations (seguro)
npm run db:seed -w @pf/api           # dados de exemplo (idempotente)
npm run db:migrate -w @pf/api -- --target new   # mesma coisa no banco de NEW_DATABASE_URL (troca de hospedagem)
npm run db:copy -w @pf/api           # copia DATABASE_URL (só leitura) → NEW_DATABASE_URL e compara as contagens
npm run import:season -w @pf/api -- --season 2024   # importa da API-Football (gasta cota)
npm run import:leaders -w @pf/api -- --league 71 --season 2024   # artilharia/assistências oficiais (2 chamadas; depois, do cache)
npm run media:check -w @pf/api       # diagnostica por que os escudos não carregam
npm run media:prefetch -w @pf/api    # baixa escudos/logos e gera as versões WebP 32/64/128
```

⚠️ `npm run db:reset -w @pf/api` **apaga o banco inteiro** (inclusive a temporada importada). Nunca rode sem o João pedir. O `apps/api/.env` aponta para o banco real (TiDB Cloud, compatível com MySQL, com TLS; temporada 2024): os testes de integração (`api`, `competition`, `scheduler`, `writer`) esperam só o seed e gravam partidas de teste, então **nunca** rode `npm test` nem `npm run e2e` contra ele. Use `npm run test:unit`; os outros dois só com banco local vazio e quando o João pedir.

## Antes de dizer que terminou

1. `npx tsc --noEmit -p apps/web` e `npx tsc --noEmit -p apps/api`
2. `npm run lint` e `npx prettier --check .`
3. `npm run test:unit`
4. Mudou tela? Rode `npm run build` e confira no navegador. `npm run e2e` (inclui axe-core) só com banco local vazio e se o João pedir.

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

- **Visual "globo político de mesa"**, claro e escuro (o mesmo globo à noite): tinta `ink`, cinzas `muted`/`faint`, **um único acento** (`pin`, vermelho). Use só os tokens do `tailwind.config.js` (`paper card ink muted faint line wash pin pin-soft on-pin ocean good good-soft info info-soft`): eles são variáveis CSS com valor claro e escuro em `src/index.css`. Nunca cor solta (`#…`, `text-white`, `bg-white`) em tela que muda de tema: texto sobre `bg-ink` é `text-card`, sobre `bg-pin` é `text-on-pin`; em `style`, use `rgb(var(--pf-…))`. Cor nova = valor nos dois temas, com texto normal ≥ 4,5:1 sobre `card`, `wash` e `paper`. Cores fixas de verdade (cartão amarelo, gramado, cores dos clubes, modo noite do estádio) podem ficar.
- **Tema**: Sistema (padrão), Claro ou Escuro (`ThemePicker`, `useDisplay().dark`). O `index.html` aplica `data-theme` antes do React; mudou a regra em `utils/theme.ts`, mude o script também (o teste compara os dois). Globo: `scenes/globe/theme.ts` (`GLOBE_LIGHT`/`GLOBE_DARK`).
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

Windows, projeto em `F:\planet-football`, banco no TiDB Cloud (o antigo, no Clever Cloud, fica como backup: não alterar), ou MariaDB local. Comandos de shell devem funcionar no PowerShell (evite `rm -rf`, `&&` encadeado longo em scripts npm; prefira scripts Node/tsx).
