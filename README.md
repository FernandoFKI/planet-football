# Planet Football 3D

Demo: [planet-football.onrender.com](https://planet-football.onrender.com), com a temporada 2024 do Brasileirão e uma partida sempre "ao vivo" em replay contínuo. No plano gratuito o servidor dorme após 15 minutos sem visitas, e o primeiro acesso depois disso demora cerca de 1 minuto.

Explore o futebol a partir de um planeta Terra 3D: gire o globo, entre no Brasil, escolha um estado, abra um estádio e acompanhe a partida, com placar ao vivo pelo WebSocket.

> Estado: MVP de portfólio publicado (Fases 0 a 13 do [`docs/ROADMAP.md`](docs/ROADMAP.md) e os extras), com a demo no Render e o banco MySQL hospedado fora dele.
>
> Ainda não há prints no repositório: a melhor forma de ver é abrir a demo. Quando entrarem, vão para `docs/media/`.

## O que tem

- Globo 3D (Three.js / React Three Fiber) com cara de globo político de mesa: países em tons pastel (vizinhos nunca da mesma cor), divisas nítidas em qualquer zoom, estados do Brasil, alfinetes de estádios e partidas ao vivo.
- Partidas: placar, faixa visual do jogo, linha do tempo (gols, cartões com motivo, substituições, VAR), estatísticas comparadas e escalação no campinho.
- Estádio 3D procedural nas cores do clube da casa, com tamanho pela capacidade: miniatura no painel e tela cheia com vistas (geral, arquibancada, beira do campo), dia e noite com refletores. Usa um `.glb` próprio quando o estádio tiver.
- Classificação e rodadas calculadas a partir das partidas importadas; campanha do clube e retrospecto do confronto.
- Agenda de jogos por dia, com calendário do mês, no fuso de quem acessa.
- Jogadores: página com foto, gols, assistências, cartões e partidas; elenco de cada clube e artilharia do campeonato.
- Seguir clubes sem criar conta (fica no navegador), com atalho na tela inicial e destaque na tabela.
- Ao vivo: agendador por faixas (30 s em jogo, 10 min antes, 15 min depois, nada quando encerrada) e modo replay, que reapresenta partidas reais como se fossem ao vivo, incluindo gol anulado pelo VAR.
- Tema claro e escuro (o globo de mesa à noite): segue o sistema ou a escolha de quem acessa, com contraste AA nos dois.
- Celular: abre em lista (sem baixar o 3D) com o botão "Ver no globo", barra de seções embaixo e busca no topo; globo mais leve em aparelhos modestos; 3D carregado sob demanda (carga inicial ~112 KB comprimidos).
- Mundo: regiões dos países no globo (Inglaterra nas 9 regiões; Escócia, País de Gales e Irlanda do Norte inteiros; comunidades autônomas, regiões, estados, províncias e departamentos das ligas da Europa e da Libertadores), desempate de cada liga (confronto direto na Espanha e na Itália), playoff de rebaixamento fora da tabela (Alemanha e França), grupos e mata-mata da Libertadores e filtro por campeonato na agenda.
- Minijogos (`/minijogos`): Placar exato, De quem é o estádio? e Time do sorteio, com partidas, estádios e jogadores reais da base e recordes guardados no navegador.

## Arquitetura em uma imagem

```text
API-Football ─┐                      ┌─► MySQL (Drizzle)
Replay ───────┼─► Normalizer ─► Ingestão ─┤
              │   (modelos       (reconciliação  └─► Socket.IO ─► React + R3F
              │    internos)      de eventos)         REST ─────►
FootballProvider (interface única: a API é substituível)
```

- O placar do provedor é a verdade; eventos são a narrativa. A animação de gol depende da mudança de placar.
- Eventos sem ID no provedor são identificados por fingerprint (tipo, time, minuto, acréscimo, ordinal). Um gol só é anulado depois de sumir em dois snapshots válidos seguidos.
- O replay gera respostas no formato da API real e passa pelo mesmo caminho: normalizador, ingestão, banco e WebSocket.

Detalhes em [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) e [`docs/DATABASE.md`](docs/DATABASE.md).

## Stack

| Camada   | Tecnologias                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend | React 18, TypeScript, Vite, Three.js, React Three Fiber, drei, Tailwind, d3-geo, TopoJSON                                                              |
| Backend  | Node.js, Express, Socket.IO, Zod, Drizzle ORM, mysql2                                                                                                  |
| Banco    | MySQL 8 ou MariaDB 10.6+                                                                                                                               |
| Testes   | Vitest (unidade e integração, perto de 390 testes entre site e API) e Playwright (fluxos e acessibilidade com axe-core), no GitHub Actions com MySQL 8 |

## Rodando localmente

Requisitos: Node.js 20+ e um MySQL (local ou hospedado).

```bash
npm install
cp apps/api/.env.example apps/api/.env   # ajuste DATABASE_URL
npm run db:migrate -w @pf/api
npm run db:seed -w @pf/api
npm run dev
```

- Site: http://localhost:5173 (API em http://localhost:3333/api/health)
- Banco local, para recriar do zero: `npm run db:reset -w @pf/api` (num banco hospedado use migrate + seed).

### Importar a temporada do Brasileirão

Com `API_FOOTBALL_KEY` no `.env` (o plano gratuito libera 2022 a 2024):

```bash
npm run import:season -w @pf/api -- --season 2024
```

Traz clubes com escudos, estádios e as 380 partidas. Os detalhes (eventos, estatísticas, escalações) vêm para as 40 partidas mais recentes; no plano gratuito cada uma custa 1 chamada (cota de 100/dia). Rodar de novo continua de onde parou, e as respostas ficam salvas em `apps/api/replays/raw/cache`.

### Ligas da Europa e Libertadores (etapa "Mundo")

Gasta cota da API-Football: rode na sua máquina, com o `.env` apontando para o banco que você quer. Antes, uma vez (sem cota):

```bash
npm run db:migrate -w @pf/api          # tabela season_groups (grupos da Libertadores)
npm run db:seed -w @pf/api             # regiões dos 14 países e Mônaco (idempotente)
npm run geo:cities -w @pf/api          # cidades do GeoNames dos 15 países, com a região de cada uma
npm run geo:assign-regions -w @pf/api -- --dry   # mostra a região das cidades já gravadas (Premier League)
npm run geo:assign-regions -w @pf/api            # grava
```

Depois, uma competição por vez (cada uma continua de onde parou se a cota acabar):

| Competição   | Comando                                                          | Chamadas (máx.)   |
| ------------ | ---------------------------------------------------------------- | ----------------- |
| La Liga      | `npm run import:season -w @pf/api -- --league 140 --season 2024` | 44 + conferências |
| Serie A      | `npm run import:season -w @pf/api -- --league 135 --season 2024` | 44 + conferências |
| Bundesliga   | `npm run import:season -w @pf/api -- --league 78 --season 2024`  | 44 + conferências |
| Ligue 1      | `npm run import:season -w @pf/api -- --league 61 --season 2024`  | 44 + conferências |
| Libertadores | `npm run import:season -w @pf/api -- --league 13 --season 2024`  | 45 + conferências |

Conta: 1 de times + 1 de partidas + 40 de detalhes (1 por partida no plano gratuito) + 2 de artilharia e assistências (+1 dos grupos na Libertadores). "Conferências" são as fichas de jogadores com números duplicados pela fonte (1 a 2 chamadas cada, costumam ser de 0 a 6). O que já estiver em `replays/raw/cache` custa 0. Total: ~221 chamadas, ou seja, **3 dias** de cota gratuita (100/dia). Sugestão: dia 1 La Liga e Serie A; dia 2 Bundesliga e Ligue 1; dia 3 Libertadores e o que tiver sobrado. Para gastar menos, use `--details 20`.

### Mais campeonatos (etapa "Mundo — fase 2")

Série B e C, Copa do Brasil, Paulistão e estaduais, Championship, League One e Two, LaLiga Hypermotion, Ligue 2, Champions League (formato de 2024/25), Saudi Pro League e MLS. As regras de cada uma (faixas, desempate, grupos, mata-mata) estão em `apps/api/src/integrations/catalog/rules.ts` e, as dos estaduais, em `catalog/data/estaduais.json`, com a fonte de cada regra. O que não deu para conferir está marcado "a confirmar" e o site avisa.

Gasta cota da API-Football: rode na sua máquina, com o `.env` apontando para o banco que você quer.

**1. Uma vez, sem cota:** `npm run db:seed -w @pf/api` (regiões dos EUA, Canadá e Arábia Saudita) e, se quiser cidades com coordenada fora do Reino Unido, `npm run geo:cities -w @pf/api` (GeoNames, sem cota; os EUA deixam o `world-cities.json` bem maior: dá para usar `--min-pop 5000`).

**2. IDs das competições (6 a 9 chamadas, uma por país):** só a Champions (2) tem ID conferido em fonte pública; Série B (72) e Copa do Brasil (73) já estavam no projeto, sem conferência. O descobridor consulta `GET /leagues?country=…`, escolhe pelo nome, mostra a cobertura (eventos, escalações, estatísticas) e grava em `catalog/data/league-ids.json`:

```bash
npm run leagues:discover -w @pf/api -- --missing                  # todas sem ID conferido (1 chamada por país)
npm run leagues:discover -w @pf/api -- --country "Brazil" --name "Serie C"
npm run leagues:discover -w @pf/api -- --comp paulistao --id <ID>  # quando houver mais de um candidato
```

Países como a API escreve: `Brazil`, `England`, `Spain`, `France`, `Saudi-Arabia`, `USA` e `World`. Depois, faça commit do `league-ids.json`.

**3. Importar, na ordem recomendada.** Uma por vez, com `import:season`, ou todas com a fila, que divide a cota do dia:

```bash
npm run import:queue -w @pf/api -- --plan          # mostra a ordem, o custo e o que falta (sem chamar a API)
npm run import:queue -w @pf/api -- --budget 95     # importa até 95 chamadas; amanhã, o mesmo comando continua
npm run import:season -w @pf/api -- --comp championship --season 2024 --budget 40
```

`--budget N` para antes da chamada que passaria de N (e também quando a API diz que a cota do dia acabou), sem deixar nada pela metade: o que veio fica no cache e no banco, e rodar de novo continua de onde parou, sem repetir chamada. `--details N` agora é o alvo ("as N encerradas mais recentes com detalhes"), não "mais N a cada vez".

| #     | Competição                                 | Comando (`npm run import:season -w @pf/api -- … --season 2024`) | ID  | Detalhes | Chamadas (máx.)     | Regras de 2024        |
| ----- | ------------------------------------------ | --------------------------------------------------------------- | --- | -------- | ------------------- | --------------------- |
| 1     | Brasileirão Série B                        | `--comp serie-b`                                                | 72  | 40       | 44                  | confirmadas           |
| 2     | Champions League                           | `--comp champions-league`                                       | 2   | 40       | 44                  | confirmadas           |
| 3     | Championship                               | `--comp championship`                                           | —   | 40       | 44                  | confirmadas           |
| 4     | Copa do Brasil                             | `--comp copa-do-brasil`                                         | 73  | 40       | 44                  | confirmadas           |
| 5     | Paulistão                                  | `--comp paulistao`                                              | —   | 20       | 25 (com /standings) | confirmadas           |
| 6     | MLS                                        | `--comp mls`                                                    | —   | 40       | 45 (com /standings) | confirmadas           |
| 7     | LaLiga Hypermotion                         | `--comp laliga-hypermotion`                                     | —   | 30       | 34                  | confirmadas           |
| 8     | Ligue 2                                    | `--comp ligue-2`                                                | —   | 30       | 34                  | confirmadas           |
| 9     | Saudi Pro League                           | `--comp saudi-pro-league`                                       | —   | 30       | 34                  | desempate a confirmar |
| 10    | League One                                 | `--comp league-one`                                             | —   | 20       | 24                  | confirmadas           |
| 11    | League Two                                 | `--comp league-two`                                             | —   | 20       | 24                  | confirmadas           |
| 12    | Brasileirão Série C                        | `--comp serie-c`                                                | —   | 20       | 25 (com /standings) | confirmadas           |
| 13    | Campeonato Carioca                         | `--comp carioca`                                                | —   | 10       | 14                  | confirmadas           |
| 14    | Campeonato Mineiro                         | `--comp mineiro`                                                | —   | 10       | 15 (com /standings) | desempate a confirmar |
| 15    | Gauchão                                    | `--comp gaucho`                                                 | —   | 10       | 14                  | desempate a confirmar |
| 16–19 | Paranaense, Pernambucano, Baiano, Cearense | `--comp paranaense` (etc.)                                      | —   | 10       | 14 cada             | formato a confirmar   |

"—": rode o `leagues:discover` antes. **Conta** (medida com respostas falsas no formato da API, em `test/mundo2.db.test.ts`): 1 de times + 1 de partidas + 1 de `/standings` (só com grupos ou conferências) + 1 por partida com detalhes + 2 de artilharia e assistências. Somam-se 0 a ~6 fichas de jogadores com números duplicados pela fonte e, só na primeira importação da máquina, 1 do teste de lote (o arquivo `replays/raw/cache/.sem-lote` evita repetir). O que já está no cache custa 0.

**Total: ~520 chamadas + 6 a 9 do descobridor (`--missing` também confere os IDs da etapa anterior), ou seja, 6 dias de cota gratuita** usando 95 por dia (`import:queue --budget 95`). Com as 5 da etapa anterior ainda por importar (La Liga, Serie A, Bundesliga, Ligue 1 e Libertadores, `--all` na fila), ~785, 9 dias. **Prioridade:** Série B, Champions e Championship no dia 1 (132 chamadas: 95 no dia 1 e o resto no dia 2); depois Copa do Brasil, Paulistão e MLS; por fim as outras. Se o descobridor mostrar que uma competição não tem lances nem escalações na temporada, importe com `--details 0` (os detalhes gastariam cota sem trazer nada).

Depois de cada importação, o resumo lista as **rodadas desconhecidas** (texto do provedor que o site ainda não traduz). As da Champions, MLS e Série C seguem o padrão das já vistas, mas só a "League Stage" da Champions está documentada pela API: se aparecer alguma, acrescente o padrão em `apps/api/src/domain/rounds.ts`.

### Escudos

Os escudos e logos vêm da CDN pública da API-Football (não gastam cota) e ficam em cache em `apps/api/.cache/media`. A importação já baixa todos no fim. Se algum não aparecer:

```bash
npm run media:check -w @pf/api      # mostra o que cada host da CDN respondeu e o provável motivo
npm run media:prefetch -w @pf/api   # baixa de novo o que faltar
```

Se o servidor não alcançar a CDN (proxy, antivírus), o navegador tenta buscar o escudo direto; sem nenhum dos dois, aparece a sigla do clube nas cores dele.

### Ao vivo pelo replay

Em **Jogos → Reviver uma partida**, escolha uma partida e clique em **Começar a partida**. Velocidade de 10× a 60×, com opção de um gol anulado pelo VAR.

Os botões de começar e parar só aparecem com `REPLAY_CONTROLS=true` no `apps/api/.env` (o `.env.example` já vem assim). Sem a variável, ficam desligados: assim nenhum deploy esquecido deixa um visitante parar o replay de todo mundo.

## Publicando

Um serviço só: a API serve também o site (`WEB_DIST`), então REST, WebSocket e páginas ficam no mesmo endereço.

### Render (demo gratuita com replay contínuo)

1. Suba o repositório no GitHub.
2. No Render: **New → Blueprint** e escolha o repositório (usa o `render.yaml`).
3. No painel, preencha `DATABASE_URL` com a Connection URI do banco (ex.: Clever Cloud).
4. Rode a importação **da sua máquina** apontando para o mesmo banco, para a demo ter dados.

A demo vem com `REPLAY_AUTOPLAY=true` e sem controles para visitantes (`REPLAY_CONTROLS` só liga com `true`): partidas são reapresentadas sem parar e ninguém consegue parar o replay. No plano gratuito o serviço dorme após 15 min sem visitas; o primeiro acesso depois disso demora cerca de 1 minuto.

### Segurança em produção

- **Limite de pedidos por IP** (por minuto): 300 na API em geral, 600 nas imagens, 60 na busca, 30 nos minijogos e 10 para iniciar/parar o replay. Passou disso, a resposta é 429 com "Espere um minuto e tente de novo". `RATE_LIMIT=off` desliga (só para testes locais).
- **`TRUST_PROXY`**: quantos proxies ficam entre a internet e a API. Com o número certo, o limite usa o IP do visitante e um `X-Forwarded-For` forjado não passa. Padrão 1; o `render.yaml` usa 2, porque o Render acrescenta o IP do visitante e mais um endereço dele. Para conferir, veja no log do Render a linha `[rede] pedido com N endereço(s) no X-Forwarded-For`: num acesso normal, `N` é o valor certo.
- **Socket.IO**: até 20 conexões por IP (`SOCKET_MAX_PER_IP`).
- **Cabeçalhos** (helmet): CSP só com o próprio site (mais a CDN de escudos nas imagens), HSTS, `nosniff`, `Referrer-Policy` e proteção contra iframe. Para embutir o site num iframe de outro endereço (ex.: um portfólio), use `FRAME_ANCESTORS=https://seu-site.com`.
- **Imagens**: `/api/media` só baixa da CDN escudos, logos e fotos de ids que existem no banco, até 2 MB, só PNG/JPEG/GIF/WebP, 4 downloads por vez.
- **Modelo 3D próprio** (`model_url`): `.glb` no mesmo endereço do site (ex.: `apps/web/public/models/`), sem compressão Draco ou Meshopt (a CSP bloqueia os decodificadores).

### Docker (qualquer hospedagem)

```bash
docker build -t planet-football .
docker run -p 3333:3333 -e DATABASE_URL="mysql://..." -e REPLAY_AUTOPLAY=true planet-football
```

Ao iniciar, a imagem aplica as migrations, roda o seed (idempotente) e sobe o servidor.

### Jogos reais ao vivo

Exige um plano pago da API-Football (o gratuito não acessa a temporada atual) e hospedagem que não durma:

```
LIVE_PROVIDER=api-football
API_FOOTBALL_KEY=...
API_FOOTBALL_MIN_INTERVAL_MS=300
```

O agendador acompanha as competições importadas. `GET /api/live/status` mostra quantas partidas há em cada faixa.

## Scripts

| Comando                                             | O que faz                                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                       | API e site juntos, com recarga automática                                                                         |
| `npm run build`                                     | Checa tipos da API e gera o build do site                                                                         |
| `npm test`                                          | Todos os testes (os de banco são pulados sem `DATABASE_URL`)                                                      |
| `npm run lint` / `npm run format`                   | ESLint / Prettier                                                                                                 |
| `npm run e2e`                                       | Ponta a ponta com Playwright (precisa do build e do banco com seed; na 1ª vez, `npx playwright install chromium`) |
| `npm start`                                         | Produção: migrations + seed + servidor                                                                            |
| `npm run import:season -w @pf/api -- --season 2024` | Importa uma temporada (`--league` ou `--comp` escolhe a competição; `--budget N` limita as chamadas)              |
| `npm run import:queue -w @pf/api -- --budget 95`    | Importa as competições da fase 2 na ordem recomendada e continua no dia seguinte (`--plan` só mostra)             |
| `npm run leagues:discover -w @pf/api -- --missing`  | Descobre os IDs das competições na API-Football (1 chamada por país) e grava no catálogo                          |
| `npm run geo:regions -w @pf/web -- <arquivo>`       | Gera os TopoJSON das regiões a partir do admin-1 do Natural Earth                                                 |
| `npm run geo:cities -w @pf/api`                     | Cidades do GeoNames, com a região do globo                                                                        |
| `npm run e2e:seed-world -w @pf/api`                 | Dados **de teste** da etapa Mundo (só aceita banco em localhost; depois `E2E_WORLD=1 npm run e2e`)                |

## Testes

```bash
npm run test:unit        # site + API, sem os testes que gravam no banco
npx tsc --noEmit -p apps/web && npx tsc --noEmit -p apps/api
npm run lint && npx prettier --check .
npm run build
```

`npm test` e `npm run e2e` incluem testes que apagam e gravam partidas de teste: rode só com um banco local vazio, nunca com o `.env` apontando para o banco da demo. No CI (`.github/workflows/ci.yml`) eles rodam contra um MySQL 8 descartável.

Em 30/12/2026: `test:unit` com 146 testes do site e 203 da API passando (41 de banco pulados), tipos, lint e Prettier sem erro.

## Variáveis de ambiente

Ficam em `apps/api/.env` (API) e `apps/web/.env` (site), copiados de `apps/api/.env.example` e `apps/web/.env.example`, que explicam cada uma. Os `.env` estão no `.gitignore`. As principais: `DATABASE_URL`, `API_FOOTBALL_KEY` (só para importar), `REPLAY_AUTOPLAY` / `REPLAY_CONTROLS`, `TRUST_PROXY`, `RATE_LIMIT` e `FRAME_ANCESTORS`.

## Estrutura

```text
apps/
  api/        Express + Socket.IO + Drizzle (rotas → controllers → services → repositories)
    src/integrations/   API-Football, replay, catálogo de ligas, geografia
    src/ingestion/      gravação e reconciliação de lances
    src/live/           agendador por faixas e replay
    test/               Vitest (unidade e integração com banco)
  web/        React + Vite + React Three Fiber
    src/scenes/         globo e estádio 3D
    src/features/       painéis (partida, clube, jogador, agenda, minijogos…)
packages/shared/        tipos (DTOs) usados pela API e pelo site
e2e/                    Playwright
docs/                   ARCHITECTURE, DATABASE e ROADMAP
```

## Dados e licenças

- Partidas, clubes e escudos: [API-Football](https://www.api-football.com/). Os dados pertencem ao provedor: confira os termos antes de exibir num site público e **não versione** as respostas da API (`replays/raw/` está no `.gitignore`). Para incluir gravações na demo, coloque os JSON em `apps/api/replays/recordings/`, ciente dessa restrição.
- Fonte: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License), via Fontsource.
- Municípios: [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT).
- Cidades fora do Brasil (coordenadas e fuso): [GeoNames](https://www.geonames.org/) (CC BY 4.0), gerado por `npm run geo:cities -w @pf/api`. O site credita a fonte no painel do estádio.
- Fronteiras: [Natural Earth](https://www.naturalearthdata.com/) (domínio público), via `world-atlas`; nomes em português via `i18n-iso-countries`. Regiões dos países: admin-1 do Natural Earth 1:10m (`ne_10m_admin_1_states_provinces.geojson`, em https://github.com/nvkelso/natural-earth-vector/tree/master/geojson), agrupadas por `apps/web/scripts/build-regions.mjs`.
- Nomes, cores de clubes e coordenadas de estádios dos catálogos em `apps/api/src/integrations/catalog/` são aproximados.

## Status

MVP publicado. O que já foi feito e o que falta (validar FPS no celular, importar as ligas da fase 2, jogos reais ao vivo com plano pago) estão no [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Licença

O código ainda não tem licença definida. Dados, escudos e fontes seguem as licenças da seção acima.

## Autor

João Fernando ([@FernandoFKI](https://github.com/FernandoFKI)).
