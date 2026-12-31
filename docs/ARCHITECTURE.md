# Planet Football 3D — Arquitetura (V4)

> Versão 4.4 — MVP de portfólio: até a Fase 13 (classificação, celular e desempenho, agendador de jogos reais e deploy).
> Documento vivo. É a fonte de verdade do projeto junto com `DATABASE.md` e `ROADMAP.md`.
> Se o código e este documento divergirem, um dos dois precisa ser corrigido antes de seguir.

---

## 1. Visão do produto

Aplicação web de futebol em que o usuário explora partidas, clubes e estádios através de um planeta Terra 3D interativo, com placares e eventos ao vivo.

A geografia é a **identidade** do produto, não a única forma de navegar. Por baixo, o sistema é um aplicativo de futebol completo.

Entradas da home:

| Entrada      | Função                                            |
| ------------ | ------------------------------------------------- |
| 🌍 Explorar  | Planeta → país → estado → estádio → partida       |
| 🔴 Ao vivo   | Lista imediata de partidas em andamento           |
| 🔎 Buscar    | Clube, jogador, estádio, competição, país, cidade |
| ⭐ Favoritos | Pós-MVP                                           |

---

## 2. Princípios arquiteturais (regras de ouro)

1. **A API é substituível.** Nenhum código fora de `integrations/providers/` conhece o formato de uma API externa.
2. **O Replay é um provedor.** Ele percorre exatamente o mesmo pipeline dos dados reais.
3. **O placar da API é a verdade; os eventos são a narrativa.** Placar e eventos nunca são calculados um a partir do outro.
4. **A partida não pertence ao estádio.** Estádio é uma dimensão geográfica opcional da partida.
5. **Geografia não vem do provedor de futebol.** Vem de uma fonte própria (`GeoSource`).
6. **Nada é apagado por causa de uma resposta ruim.** Reconciliação só roda sobre snapshots válidos.
7. **Todas as datas em UTC** no banco e na API interna. O frontend converte para o fuso do usuário.
8. **O MVP tem fim** (ver `ROADMAP.md`).

---

## 3. Stack

| Camada      | Tecnologia                                                           |
| ----------- | -------------------------------------------------------------------- |
| Frontend    | React, TypeScript, Vite, Three.js, React Three Fiber, drei, Tailwind |
| Backend     | Node.js, TypeScript, Express, Socket.IO (Fase 9), Zod                |
| Banco       | MySQL 8 ou MariaDB 10.6+ (utf8mb4) via **Drizzle ORM** + mysql2      |
| Testes      | Vitest (backend e frontend)                                          |
| Qualidade   | ESLint, Prettier                                                     |
| Repositório | Monorepo com npm workspaces                                          |

---

## 4. Estrutura do monorepo

```text
planet-football/
├── apps/
│   ├── web/                      # frontend
│   │   ├── public/geo/           # TopoJSON (dev); CDN em produção
│   │   └── src/
│   │       ├── app/              # rotas, layout, providers
│   │       ├── features/         # explore, live, search, match
│   │       ├── scenes/           # GlobeScene, StadiumScene
│   │       ├── components/
│   │       ├── hooks/
│   │       ├── services/         # cliente REST e socket
│   │       └── utils/
│   └── api/                      # backend
│       ├── replays/              # gravações para o ReplayProvider
│       ├── test/fixtures/        # respostas reais da API usadas em testes e seeds
│       └── src/
│           ├── config/
│           ├── db/               # schema Drizzle, migrations, seeds, conexão
│           ├── http/             # erros padronizados e validação
│           ├── domain/           # modelos internos (Planet*)
│           ├── integrations/
│           │   ├── providers/    # FootballProvider + implementações
│           │   ├── normalizers/
│           │   └── geo/          # GeoSource
│           ├── ingestion/        # scheduler, poller, reconciliação
│           ├── repositories/
│           ├── services/
│           ├── controllers/
│           ├── routes/
│           ├── realtime/         # Socket.IO
│           └── server.ts
├── packages/
│   └── shared/                   # tipos e constantes compartilhados (DTOs, eventos WS)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   └── ROADMAP.md
└── package.json
```

---

## 5. Visão geral das camadas

```text
 FootballProvider (ApiFootball | Replay | ...)      GeoSource (seed estático)
            │                                               │
            ▼                                               ▼
       Normalizer ──► modelos Planet* ◄──────────── Seed geográfico
            │
            ▼
   Ingestion (scheduler → poller → reconciliação)
            │
            ▼
      Repositories ──► MySQL
            │
            ▼
   Realtime (Socket.IO)  +  REST (Express)
            │
            ▼
        Frontend (React + R3F)
```

---

## 6. FootballProvider

A interface é desenhada por **caso de uso de sincronização**, não por entidade, para respeitar rate limits e aproveitar chamadas em lote.

```ts
interface FootballProvider {
  readonly name: string; // "api-football", "replay", ...

  // Temporada inteira (importação): partidas e times com o estádio principal
  getSeasonFixtures(leagueId: string, season: string): Promise<PlanetMatch[]>;
  getSeasonTeams(leagueId: string, season: string): Promise<PlanetTeam[]>;

  // Calendário: partidas de um dia nas ligas monitoradas
  getFixturesByDate(dateUtc: string, leagueIds: string[]): Promise<PlanetMatch[]>;

  // Placar/status de todas as partidas em andamento (chamada leve, frequente)
  getLiveFixtures(leagueIds: string[]): Promise<PlanetMatch[]>;

  // Pacote completo de até 20 partidas (eventos, estatísticas, escalações)
  getFixtureSnapshots(externalIds: string[]): Promise<SnapshotResult[]>;
}
```

```ts
type SnapshotResult =
  { ok: true; snapshot: MatchSnapshot } | { ok: false; externalId: string; reason: string };
```

Regras:

- Implementações vivem em `integrations/providers/<nome>/`.
- Toda resposta externa passa pelo **Normalizer** e vira modelo interno antes de sair do provedor.
- O provedor ativo é escolhido por configuração (`FOOTBALL_PROVIDER=replay|api-football`).
- Rate limit é responsabilidade do provedor. O cliente da API-Football espaça as chamadas (~6,5 s, limite do plano gratuito), lê `x-ratelimit-requests-remaining` e grava toda resposta em `replays/raw/cache/` para reaproveitar (economiza a cota).
- Implementações atuais: `ApiFootballProvider` (`integrations/providers/api-football/`) e `ReplayProvider` (`integrations/providers/replay/`).

### Modelos internos (`domain/`)

`PlanetCompetition`, `PlanetSeason`, `PlanetTeam`, `PlanetVenue`, `PlanetPlayer`, `PlanetMatch`, `PlanetEvent`, `PlanetStatistic`, `PlanetLineup`.

`MatchSnapshot` agrega: placar, status, período, minuto, eventos, estatísticas, escalações e o momento da captura (`capturedAtUtc`).

---

## 7. GeoSource e geografia

- Países e estados: **Natural Earth** (domínio público), mesma fonte para as duas camadas, garantindo fronteiras coerentes. Países em 1:110m; estados do Brasil gerados a partir do admin-1 em 1:10m. A malha do IBGE fica como opção futura se for preciso mais precisão.
- Convertidos para **TopoJSON** em dois níveis de detalhe. Os estados são gerados pelo script `npm run geo:br-states -w @pf/web` (instruções no próprio script).
- Arquivos em `apps/web/public/geo/` no desenvolvimento e em CDN na produção:

```text
geo/
├── countries-low.topojson     # 1:110m
├── br-states-low.topojson     # ~3 mil pontos
└── br-states-medium.topojson  # ~10 mil pontos
```

- Identificadores: países pelo ISO 3166-1 (alfa-2 na URL), estados pelo **ISO 3166-2** (`BR-SP`), usado também na URL e como `geo_key` no banco.
- O banco guarda apenas `geo_key`, código e centróide.
- Países, estados e cidades vêm de **seed próprio**, não do provedor de futebol.
- Estádios e clubes do provedor são associados a cidade/estado na ingestão. A API-Football entrega a cidade do estádio como `"Cidade, Estado"` (ex.: `"Rio de Janeiro, Rio de Janeiro"`): o normalizer separa as duas partes e casa por nome normalizado. Casos sem correspondência ficam com `city_id` nulo e vão para `unmatched_locations`.

### Renderização (implementada na Fase 3)

- O mapa base (oceano, países) é uma textura desenhada **uma única vez**.
- Destaques de hover/seleção e a camada de estados são **remendos**: pedaços de esfera do tamanho da caixa do país/estado, levemente acima da superfície, com textura própria. Trocar o hover custa só o canvas do item, não o mapa inteiro.
- O nível de detalhe dos estados troca pela distância da câmera (médio abaixo de 1,7; volta ao baixo acima de 1,85).

### Regiões dos outros países (etapa "Mundo" c)

- `apps/web/scripts/build-regions.mjs` (`npm run geo:regions -w @pf/web -- ne_10m_admin_1_states_provinces.geojson`) junta as unidades do admin-1 do Natural Earth em regiões e grava `public/geo/<país>-regions-low|medium.topojson`. Reino Unido: Inglaterra nas 9 regiões (códigos próprios `GB-NE`, `GB-NW`, `GB-YH`, `GB-EM`, `GB-WM`, `GB-EE`, `GB-LO`, `GB-SE`, `GB-SW`, no formato ISO 3166-2) e Escócia, País de Gales e Irlanda do Norte inteiros (`GB-SCT`, `GB-WLS`, `GB-NIR`). Espanha: 17 comunidades autônomas + Ceuta e Melilla; Itália: 20 regiões; França: 13 regiões metropolitanas (sem o ultramar); Alemanha: 16 estados; Argentina, Uruguai, Chile, Colômbia, Peru, Equador, Paraguai, Bolívia e Venezuela: a divisão de 1º nível. Fase 2: Estados Unidos (50 estados e DC), Canadá (10 províncias e 3 territórios, simplificado mais por causa das ilhas do Ártico) e Arábia Saudita (13 províncias) (com correções de nomes e dos códigos repetidos na fonte, ex.: Bogotá `CO-DC`). Regiões pequenas não são simplificadas (sumiriam). O script confere o número de regiões de cada país.
- Sem o arquivo de regiões (não gerado ou fora do ar), o país abre inteiro, sem divisões (só um aviso no console).
- O globo baixa o arquivo só ao abrir o país (`regionSources.ts` diz quem tem regiões e como se chamam: estado, região, comunidade autônoma, província, departamento).
- `npm run db:geo-seed -w @pf/api` gera `seed/data/regions.json` dos mesmos arquivos (BR + 17 países, 378 regiões). Mônaco (Ligue 1) entra no seed de países mesmo sem contorno no mapa 1:110m.
- Cidades fora do Brasil: `geo:cities` grava a região de cada cidade do GeoNames pelo contorno do globo (ponto fora do contorno simplificado: a região a até ~5 km ou a de centro mais próximo). A ingestão liga a cidade à região; `geo:assign-regions` preenche as cidades gravadas antes (Premier League).
- Modo leve: a lista de regiões vem da API (`/countries/:code/regions`); o início lista os países com estádio (`/countries/with-stadiums`).

### Municípios e catálogos (Fase 7)

- **Municípios**: base aberta [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT), 5.570 cidades com coordenadas, em `integrations/geo/data/br-municipalities.json` (gerado por `scripts/build-municipalities.ts`). O seed grava só as capitais; as demais cidades entram no banco **sob demanda**, quando um estádio ou clube aponta para elas. O fuso da base é aproximado (offset correto, nome IANA genérico).
- **Cidades fora do Brasil** (etapa "Mundo" b): [GeoNames](https://www.geonames.org/) `cities1000` (CC BY 4.0), filtrado pelos países com liga importada (`npm run geo:cities -w @pf/api -- --countries GB`), em `integrations/geo/data/world-cities.json` com coordenada, fuso IANA e população. Nome repetido no país: vale o mais populoso. Nome em português só para as cidades com um consagrado (London → Londres). Lugares menores que a base (Falmer, do estádio do Brighton) têm um apelido para a cidade vizinha. Sem estado por enquanto (`region_id` nulo: as regiões dos outros países são a etapa c). O painel do estádio diz "localização aproximada" quando o ponto é o centro da cidade e credita o GeoNames.
- **Horário local**: o estádio da partida traz o fuso da cidade (`timeZone`); o painel da partida mostra "15:00 em Londres" quando o fuso de quem vê é outro.
- **Estádio da temporada**: o `/teams` do provedor traz o estádio de hoje (o Everton aparece no Hill Dickinson). Depois das partidas, o `import:season` faz de cada clube o estádio principal aquele em que ele mais mandou jogos na temporada (Goodison Park em 2024/25), se não houver temporada mais nova dele no banco. O clube lista o principal primeiro.
- **Catálogo de clubes** (`integrations/catalog/clubs.ts`): nome com acento, nome curto e cores, pelo nome normalizado do provedor ("Sao Paulo" → "São Paulo").
- **Catálogo de estádios** (`integrations/catalog/stadiums.ts`): coordenadas aproximadas dos principais estádios. Sem ele, todos os estádios de uma cidade cairiam no mesmo ponto; para os que faltam, o globo afasta visualmente marcadores sobrepostos.

### Níveis de zoom

| Nível      | Cena                                                        | Mostra                                |
| ---------- | ----------------------------------------------------------- | ------------------------------------- |
| 1. Planeta | GlobeScene                                                  | Países, atmosfera, pontos ao vivo     |
| 2. País    | GlobeScene (câmera aproximada)                              | Estados, pontos ao vivo, clubes       |
| 3. Estado  | GlobeScene (câmera aproximada)                              | Marcadores de estádios, partidas      |
| 4. Estádio | Painel com **miniatura 3D** do estádio procedural (Fase 11) | Estádio procedural, partidas do local |

Cidade é informação, não etapa obrigatória de navegação.

### Localização de uma partida (fallback)

```text
coordenada do estádio → coordenada da cidade → coordenada do clube mandante → sem marcador
```

Resolvida na ingestão e gravada em `matches.location_source` (`STADIUM | CITY | CLUB | NONE`).

---

## 7.1 Formato da API-Football (resultado da Fase 0)

Regras do `ApiFootballNormalizer`, levantadas com a partida 1180459 (Vasco 4 x 1 São Paulo, Série A 2024):

**Partida**

- `fixture.date` já vem em UTC; `fixture.periods.first/second` são timestamps de início de cada tempo.
- `fixture.status` = `{ long, short, elapsed, extra }`. Mapeamento de `short`:

| API                                 | Planet                      |
| ----------------------------------- | --------------------------- |
| `TBD`, `NS`                         | `SCHEDULED`                 |
| `1H`, `2H`, `ET`, `BT`, `P`, `LIVE` | `LIVE` (+ `current_period`) |
| `HT`                                | `HALFTIME`                  |
| `FT`, `AET`, `PEN`                  | `FINISHED`                  |
| `PST`                               | `POSTPONED`                 |
| `CANC`, `ABD`, `AWD`, `WO`          | `CANCELLED`                 |
| `SUSP`, `INT`                       | `SUSPENDED`                 |

Códigos desconhecidos são registrados em log e mantêm o status anterior.

- Placar: `goals.home/away` é a fonte da verdade; `score.halftime`, `score.penalty` complementam.

**Eventos** (sem ID próprio: identidade por fingerprint, §9)

| `type` / `detail`             | Planet           | Observação                                                                  |
| ----------------------------- | ---------------- | --------------------------------------------------------------------------- |
| `Goal` / `Normal Goal`        | `GOAL`           | `assist` = assistência                                                      |
| `Goal` / `Own Goal`           | `OWN_GOAL`       | `team` é o time **beneficiado**; o jogador é do adversário                  |
| `Goal` / `Penalty`            | `PENALTY_GOAL`   |                                                                             |
| `Goal` / `Missed Penalty`     | `MISSED_PENALTY` |                                                                             |
| `Card` / `Yellow Card`        | `YELLOW`         | `comments` traz o motivo (ex.: `Foul`)                                      |
| `Card` / `Red Card`           | `RED`            |                                                                             |
| `Card` / `Second Yellow card` | `SECOND_YELLOW`  | grafia a confirmar quando aparecer                                          |
| `subst` / `Substitution N`    | `SUBSTITUTION`   | `player` = **sai**, `assist` = **entra** (confirmado pelos minutos jogados) |
| `Var` / qualquer              | `VAR`            | `detail` descreve a decisão                                                 |

- Minuto = `time.elapsed` + `time.extra` (acréscimos, ex.: 45+3, 90+3).

**Estatísticas**

- Nomes em inglês mapeados para o catálogo de `DATABASE.md` (§4).
- Valores mistos: inteiro, `null`, `"41%"`, `"1.28"`. Porcentagens viram número; `null` continua `null` (desconhecido, não zero).
- Só vêm totais da partida (`period = ALL`); estatística por tempo fica para quando um provedor oferecer.
- `goals_prevented` é ignorado (veio idêntico para os dois times, dado não confiável).

**Escalações**

- `formation`, `coach`, `startXI`, `substitutes`; `grid` = `"linha:coluna"`; `pos` = `G`, `D`, `M`, `F` ou `null`.
- `team.colors.player.primary` (hex sem `#`) = cor do **uniforme usado na partida**; serve de cor padrão do clube enquanto não houver cadastro próprio.

**Jogadores**

- O mesmo jogador pode vir com **IDs diferentes** entre seções (ex.: Mateus Carvalho = 280739 na escalação e 375565 na seção `players`) e com nomes em formatos diferentes (`A. Franco` / `Alan Franco`). Regra: escalação e eventos são a fonte; a seção `players` (notas e estatísticas individuais) fica para o pós-MVP e nunca cria jogador.

**Estádio**

- `venues` não traz coordenadas, só nome, endereço, cidade e capacidade. A posição vem do fallback de localização (§7).

**Plano gratuito**

- Só temporadas de 2022 a 2024, 100 requisições/dia. Suficiente para desenvolvimento e replays; ao vivo exige plano pago (Fase 13).
- Logos e fotos são servidos por `media.api-sports.io`: conferir nos termos de uso se podem ser exibidos num site público antes do deploy.

---

## 8. Ingestion e polling

O scheduler classifica cada partida monitorada numa **faixa de polling** (`sync_state.poll_tier`):

| Faixa       | Condição               | Ação                                     | Intervalo padrão            |
| ----------- | ---------------------- | ---------------------------------------- | --------------------------- |
| `SCHEDULED` | Início > 2h            | Atualiza calendário                      | 1× por dia                  |
| `UPCOMING`  | Início ≤ 2h            | Snapshot (escalações saem perto do jogo) | 10 min                      |
| `LIVE`      | Em andamento           | `getLiveFixtures` + snapshots em lote    | 15 s / 30 s                 |
| `COOLDOWN`  | Encerrada há < 1h      | Snapshot final                           | 1× após 15 min e 1× após 1h |
| `DONE`      | Encerrada e confirmada | Nenhuma                                  | —                           |

Todos os intervalos são configuração, ajustados ao rate limit do provedor ativo.

Estimativa de orçamento (API-Football Pro, a validar na Fase 0): durante jogos, ~240 chamadas/h de lista ao vivo + ~120/h de snapshots em lote ≈ 360/h. Seis horas de jogos por dia ≈ 2.200 chamadas, abaixo de 7.500/dia.

**Implementação (Fase 13):**

- `live/pollPolicy.ts`: regras puras de faixa (`classifyTier`) e próxima consulta (`nextPollAt`), com espera crescente em erro (até 5 min). Partida que passou do horário sem começar é consultada como ao vivo por até 3 h (atraso no início); depois disso, desiste.
- `live/scheduler.ts` (`LiveScheduler`): a cada 15 s verifica quem está na hora (`sync_state.next_poll_at`). Uma vez por dia atualiza o calendário (`getFixturesByDate`, hoje e amanhã) das competições com `is_monitored`. As partidas vencidas são buscadas em lote (`getFixtureSnapshots`), e snapshots idênticos ao anterior (`last_snapshot_hash`) não são reprocessados.
- O processamento (gravar, comparar e avisar pelo WebSocket) é o mesmo do replay: `LiveService.processSnapshot`.
- Liga com `LIVE_PROVIDER=api-football` + `API_FOOTBALL_KEY` (o plano gratuito não acessa a temporada atual). `GET /api/live/status` mostra quantas partidas há em cada faixa.
- O replay continua com o laço simples de 2 s (`LiveService.tick`).

Ciclo de uma partida ao vivo:

```text
getLiveFixtures ──► placar/status mudou? ──► atualiza matches ──► emite score:update
       │
       └─ a cada 30 s ─► getFixtureSnapshots(ids) ──► valida ──► reconcilia eventos,
                                                                estatísticas e escalações
                                                                ──► emite events:update / stats:update
```

---

## 9. Reconciliação de eventos

### Identidade

- Se o provedor fornece ID estável de evento: chave = `external_id`.
- Senão: **fingerprint** = `tipo + time + minuto + acréscimo + ordinal` (ordinal = enésimo evento idêntico no mesmo minuto).
- O **jogador não entra na chave**: correção de autor vira `UPDATE` com status `CORRECTED`.

### Validade do snapshot

A reconciliação só roda se o snapshot for válido:

- requisição bem-sucedida e envelope sem erros;
- partida presente na resposta;
- status coerente com o anterior (não volta de `LIVE` para `SCHEDULED`);
- a lista de eventos não caiu para zero quando havia eventos antes (tratada como suspeita e descartada).

### Algoritmo

```text
para cada evento do snapshot:
    existe pela chave? → atualiza campos (CORRECTED se algo mudou), missing_count = 0
    não existe?        → INSERT (VALID)

para cada evento VALID/CORRECTED do banco ausente no snapshot:
    missing_count += 1
    se missing_count >= 2 → status = CANCELLED, cancelled_at = agora, emite event:cancelled
```

Eventos nunca são apagados.

---

## 10. Placar e animações

- `home_score`/`away_score` vêm **sempre** do campo de placar do provedor.
- A animação de gol é disparada pela **mudança de placar**, não pelo evento.
- Placar aumentou → `GOL` (o card mostra autor e minuto quando o evento correspondente chegar).
- Placar diminuiu → `GOL ANULADO`.
- Eventos atualizam a linha do tempo de forma independente.

---

## 11. Realtime (Socket.IO)

Salas:

| Sala         | Quem entra                                  |
| ------------ | ------------------------------------------- |
| `live`       | Home, aba Ao vivo, globo (pontos pulsantes) |
| `match:{id}` | Página da partida                           |

Mensagens (tipadas em `packages/shared`):

| Evento            | Sala                 | Payload resumido                           |
| ----------------- | -------------------- | ------------------------------------------ |
| `score:update`    | `live`, `match:{id}` | id, placar, status, minuto, `direction: up | down` |
| `status:update`   | `live`, `match:{id}` | id, status, período                        |
| `events:update`   | `match:{id}`         | lista de eventos alterados                 |
| `event:cancelled` | `match:{id}`         | id do evento                               |
| `stats:update`    | `match:{id}`         | estatísticas alteradas                     |
| `lineups:update`  | `match:{id}`         | escalações                                 |

Ao entrar numa sala, o cliente busca o estado atual via REST e depois aplica as mensagens.

---

## 12. ReplayProvider

- Implementa `FootballProvider` e gera respostas **no formato da API-Football**, que passam pelo mesmo normalizador, pela mesma ingestão e pelo mesmo Socket.IO dos dados reais.
- **Gravações**: a partida embutida (`test/fixtures/api-football/fixture-1180459.json`) e qualquer partida encerrada que a importação salvou com detalhes em `replays/raw/cache/fixtures_ids-*.json`.
- **Relógio virtual** (`replay/timeline.ts`): acréscimos deduzidos dos eventos (ex.: 45+3), intervalo comprimido para 4 minutos de jogo. A cada instante: eventos já acontecidos, placar contado a partir dos gols (o gol contra vale para o time do campo `team`), estatísticas de contagem crescendo proporcionalmente.
- **Velocidade**: 10×, 20× ou 60× (até 120× pela API).
- **Modo VAR**: insere um gol do visitante aos 52' que some aos 55'. A reconciliação o cancela após duas ausências e o placar volta, disparando a animação de GOL ANULADO.
- Partidas de replay usam `external_id = "replay-<id>"` e reaproveitam clubes, estádios e competição reais. São apagadas ao iniciar outro replay, ao parar e ao subir o servidor.
- Controle: `GET /api/replay`, `POST /api/replay/start` (`recordingId`, `speed`, `varDemo`), `POST /api/replay/stop`. Desliga com `REPLAY_ENABLED=false`.

---

## 13. Frontend

### Rotas

```text
/                      Globo + atalhos (Ao vivo, Buscar)
/agenda?d=AAAA-MM-DD   Jogos do dia, com calendário do mês (sem data: dia com jogo mais perto de hoje)
/live                  Ao vivo e replay (aberto pela agenda)
/search?q=
/country/:code         Globo focado no país (ISO alfa-2, ex.: /country/BR)
/region/:id            Globo focado no estado (id = ISO 3166-2, ex.: /region/BR-SP)
/stadium/:id           Estádio (painel com miniatura 3D) + partidas
/stadium/:id/3d        Estádio em tela cheia (o globo fica montado e parado por baixo)
/match/:id             Partida: placar ao vivo + abas Resumo | Estatísticas | Escalações
/club/:id              Clube, estádio e últimas partidas
/player/:id            Jogador: números, clubes e partidas
```

As rotas controlam a câmera; navegar pela URL deve levar à mesma posição que navegar clicando. Estádio, partida e clube aproximam a câmera do ponto do estádio.

O globo fica sempre montado; as páginas aparecem como **painel lateral** sobre ele (folha inferior no celular). Com um painel aberto, a câmera usa `setViewOffset` para centralizar o ponto em foco na área livre (à esquerda do painel no computador, no terço de cima no celular).

### Linguagem visual: globo político de mesa

A referência é o globo escolar de papel, não o "planeta de ficção científica": nada de fundo preto, estrelas, brilho ou neon.

- **Cores** (`tailwind.config.js` → variáveis CSS em `src/index.css`, canais RGB para o Tailwind aplicar opacidade): papel claro com gradiente radial suave, tinta `#16232D`, cinzas `muted` (`#53606B`) e `faint` (`#5C6974`), `line/wash`, oceano `#5E89AC` e **um único acento**, o vermelho de alfinete `pin` (ao vivo, marcadores, botão principal). Tokens extras só para faixas da tabela e vitória: `good`/`good-soft` e `info`/`info-soft`; `on-pin` é o texto sobre fundo pin.
- **Tema escuro** ("globo de mesa à noite"): fundo azul-noite com luz de abajur (`--pf-desk`), papel escuro (`card` `#16222E`), tinta clara (`#E7EDF2`) e o mesmo vermelho como único acento, um pouco mais claro (`#F0705A`) para ler como texto no escuro. `color-scheme: dark` deixa selects e barras de rolagem nativos escuros.
  - Escolha: Sistema (padrão, `prefers-color-scheme`), Claro ou Escuro, no `ThemePicker` (`Segmented`) da tela inicial e do modo leve; guardada em `localStorage` (`pf:tema`, com try/catch). Estado em `DisplayProvider` (`theme`, `setTheme`, `dark`), regras em `utils/theme.ts`.
  - Sem piscar: um script de 10 linhas no `<head>` do `index.html` aplica `data-theme` no `<html>` e o `meta theme-color` antes do React. O teste `utils/theme.test.ts` roda esse script e confere que ele decide igual a `utils/theme.ts`.
  - Cores de clube em barras e na celebração de gol: `readableColor(..., dark)` evita branco no claro e preto/azul-marinho no escuro.
- **Contraste AA** (texto normal ≥ 4,5:1), conferido nos dois temas:

  | Par                                        | Claro                 | Escuro                |
  | ------------------------------------------ | --------------------- | --------------------- |
  | ink sobre card / wash / paper              | 16,0 / 14,7 / 13,6    | 13,7 / 12,2 / 15,2    |
  | muted sobre card / wash / paper            | 6,5 / 5,9 / 5,5       | 7,8 / 7,0 / 8,7       |
  | faint sobre card / wash / paper            | 5,6 / 5,2 / 4,8       | 6,1 / 5,5 / 6,8       |
  | pin sobre card / wash / pin-soft / paper   | 5,4 / 5,0 / 4,7 / 4,6 | 5,5 / 4,9 / 5,1 / 6,1 |
  | card sobre ink (botão escuro)              | 16,0                  | 13,7                  |
  | on-pin sobre pin                           | 5,4                   | 6,1                   |
  | good sobre good-soft, info sobre info-soft | 5,0 / 6,1             | 6,9 / 6,9             |

  Para isso o tema claro mudou de leve: `faint` `#687580` → `#5C6974` e `pin` `#D2452F` → `#BF3B26` (antes, `faint` sobre `paper` dava 4,0 e `pin` sobre `pin-soft` 3,8). O axe (WCAG 2.1 AA) passa sem problemas nas telas principais nos dois temas.

- **Tipografia**: Archivo Variable (pacote `@fontsource-variable/archivo`, servido pelo próprio site), usando o eixo de largura (`wdth-semi`, `wdth-condensed`) em títulos e placar; números com `tabular-nums`. Sem rótulos em caixa-alta espaçada.
- **Textos** em português natural, com vírgula ("Rio de Janeiro, 78.838 lugares", "assistência de X"), sem separadores "·".
- **Ícones** desenhados à mão em SVG (`components/icons.tsx`), sem emoji.

### Renderização do globo

- **Cores dos países**: coloração de grafo gulosa sobre `topojson.neighbors` com 6 tons pastel (`features/explore/coloring.ts`); vizinhos nunca têm a mesma cor. Estados do Brasil usam a mesma técnica com tons mais saturados.
- **Textura base** só com preenchimentos. Divisas, costa e meridianos são **linhas vetoriais** (`GlobeLines`, drei `Line`), nítidas em qualquer zoom; a grade usa uma polilinha contínua por meridiano/paralelo (com segmentos soltos e transparência ela ficava tracejada).
- **Camadas por raio** (para não brigar no depth buffer): estados 1,0015 → hover 1,0025 → selecionado 1,0032 → grade 1,0036 → divisas 1,004 → contorno 1,0045.
- País em foco: sai da textura base (evita halo borrado) e ganha um patch de alta resolução; os demais ficam esmaecidos. A costa de baixa resolução do mundo some quando há contorno detalhado dos estados.
- `Canvas flat` (sem tone mapping ACES, que escurecia os pastéis), fundo transparente, luz ambiente forte e uma direcional fraca.
- **Globo à noite** (`scenes/globe/theme.ts`): `GLOBE_DARK` tem oceano `#1D3A57`, os mesmos seis tons pastel misturados ~45% com o azul-noite e divisas, litoral e grade claros. `Earth` recebe a paleta e redesenha a textura base quando o tema muda.
- **Alfinetes** (`MapPins.tsx`): elementos HTML ancorados na esfera (drei `Html`), escondidos quando ficam do lado de trás; estádio = alfinete em gota, ao vivo = etiqueta branca com ponto vermelho pulsando e placar.
- **Clique nos alfinetes**: área de clique de 32×36 px (o desenho é menor); os eventos param na raiz do Html (React `stopPropagation`), para o mapa embaixo não ser selecionado junto. A cada quadro, alfinetes que se sobrepõem na tela ficam lado a lado (`separatePins`), em qualquer zoom.
- **Clique × arrasto no globo** (`Earth.tsx`): país/estado só é selecionado se o ponteiro foi apertado no próprio canvas e andou menos de 6 px até soltar (`isPress`); girar o globo e soltar em cima de um estado não navega.

### Estádio procedural

Tudo em `scenes/stadium/`, unidade 1 = 10 m, origem no centro do campo (x ao longo do campo, z na largura; tribuna principal em z negativo).

- **Spec** (`stadiumSpec.ts`): escolhe a **família** do estádio e devolve um spec só de números. Ordem: preset de estádio conhecido → estilo explícito (`style`, opcional; hoje não vem da API) → país e porte. Famílias:
  - `arena`: arena moderna, cobertura contínua, fachada de painéis, anel de refletores na cobertura e telões pendurados;
  - `classic`: concreto, bacia oval (superelipse) ou ferradura (`openEnd`), pilares na fachada, torres ou postes no alto do anel;
  - `english`: 4 tribunas retas separadas, coladas no campo, cada uma com telhado em balanço e treliça, fachada de tijolo (inglês grande e coberto vira arena). Sem preset, fileiras e anéis crescem com a capacidade (1 anel até ~25 mil, 2 até ~70 mil, 3 acima); a partir de 40 mil, os cantos fecham com um leque que repete os anéis da tribuna vizinha mais baixa;
  - `athletics`: bacia em volta da pista oficial de 400 m (8 raias);
  - `small`: interior, tribuna social coberta (balanço ou duas águas), gerais descobertas e postes baixos.
- **Presets** (`presets.ts`): forma geral aproximada de ~55 estádios do seed e das temporadas (Brasil, Premier League, La Liga, Serie A, Bundesliga, Ligue 1 e Libertadores): planta, cobertura, anéis e degraus, cor predominante da estrutura. Casam pelo nome normalizado **e pelo país** (um "Independencia" de outro país não pega o preset). Só geometria simplificada: sem logos, nomes de patrocinador, texturas ou desenhos protegidos; as cadeiras usam sempre as cores do clube da casa.
- **Planta** (`layout.ts`, funções puras e testadas): contornos, anéis empilhados (o de cima recua sobre o de baixo, com camarotes no meio), coberturas, fachadas, pilares, torres, faixas de luz, até 4 `spotLight`s, telões, olho da vista "arquibancada", pista e entorno (esplanada, 2 ruas, estacionamento com carros, árvores), tudo com semente pelo nome: o mesmo estádio sai sempre igual.
- **Malhas** (`geometry.ts`): cada anel é um perfil de degraus "varrido" ao longo do contorno, e todas as arquibancadas viram **uma malha** com cores de vértice (degrau na cor da cadeira, espelho em concreto, mureta, fundo na cor da fachada). Coberturas também numa malha; treliças, colunas, pilares, cadeiras, torcedores, árvores e carros com `InstancedMesh`.
- **Gramado** (`Pitch.tsx`, `pitchMarkings.ts`): 105 × 68 m, linhas da Regra 1 da IFAB (12 cm, grande área 16,5 × 40,32 m, pequena 5,5 × 18,32 m, pênalti a 11 m, meia-lua e círculo de 9,15 m, escanteios de 1 m) e a área técnica tracejada; faixas de corte (faixas, xadrez ou faixas largas). Traves de 7,32 × 2,44 m, bandeirinhas, bancos cobertos, mesa do quarto árbitro e túnel.
- **Texturas** (`textures.ts`): todas desenhadas em canvas, de 16 a 256 px (grama, painéis, concreto, tijolo, piso, asfalto, vagas, telão, lâmpadas, brilho, membrana e telha). Nada é baixado.
- **Hora do dia** (`timeOfDay.ts`, `Sky.tsx`): dia, fim de tarde (sol baixo, refletores a 55%) e noite (estrelas, refletores acesos com brilho aditivo). Céu por cores de vértice numa cúpula, com neblina.
- Geometrias e texturas criadas à mão são liberadas ao sair da tela (`useDisposable`).

**Níveis de detalhe**:

- Miniatura do painel (`StadiumPreview`): só estrutura, gramado, refletores e entorno reduzido; sem cadeiras, torcida nem carros (~5 a 35 mil triângulos, ~20 a 36 chamadas de desenho). Parada (Pausar ou movimento reduzido), ela só desenha quando a pessoa arrasta (`frameloop="demand"`).
- Tela cheia (`/stadium/:id/3d`, `StadiumViewer`, carregado sob demanda): cadeiras e torcida instanciadas (~78% de lotação, camisas que contrastam com a cadeira do anel, semente fixa), traves, bancos, túnel e carros. No perfil `low`, a torcida fica leve: lugares a cada 11,5 cm, sem cabeças e cadeira de uma caixa só (Maracanã: ~480 mil → ~200 mil triângulos), sempre ~75 chamadas de desenho.
- Resolução adaptativa também na tela cheia (`PerformanceMonitor`, como no globo; faixa de 26 a 45 fps no perfil `low`).

**Tela cheia**: fade de entrada e câmera que se afasta até a visão geral; o globo continua montado com `frameloop="never"`. Três vistas (`cameraViews.ts`): visão geral, arquibancada (sentado no anel de cima da tribuna oposta, com os lugares em volta livres) e beira do campo. Se `model_url` existir, carrega o `.glb` (do mesmo endereço do site e sem compressão Draco/Meshopt, que a CSP bloqueia); se falhar, um `ErrorBoundary` volta para o procedural. O rodapé diz "Modelo do estádio" só quando o `.glb` carregou, "Forma aproximada do estádio" com preset e "Modelo ilustrativo de <família>" no resto (inclusive carregando ou com o `.glb` quebrado).

### Componentes de interface compartilhados

- `Tabs` + `TabPanel`: abas no padrão WAI-ARIA (setas, Home/End, tabindex itinerante, `aria-controls`). Usadas na partida, na competição e na escalação.
- `useQueryState`: estado que vale compartilhar vai para a URL, trocado com `replace` (não enche o histórico). Partida: `?aba=lances|numeros|escalacoes`; competição: `?aba=tabela|rodadas|artilharia&temporada=&rodada=`.
- `Segmented`: escolha única (radiogroup com setas). Dia/noite e vistas do estádio, velocidade do replay.
- `MediaImage`: imagem de tamanho fixo com fundo neutro enquanto carrega, entrada suave e cadeia de endereços: cache da API → CDN do provedor direto pelo navegador → reserva (sigla nas cores do clube, camisa com número). Desiste de um endereço travado após 6 s. `ClubCrest`, `Logo` e a foto do jogador usam ele.
- `useApi`: guarda as últimas 200 respostas por chave; voltar a uma tela mostra os dados na hora e atualiza em segundo plano. O botão "Tentar de novo" das mensagens de erro refaz só as buscas que falharam.

### Movimento e desempenho

- `prefers-reduced-motion`: sem voo de câmera, planeta e miniatura do estádio parados; mesmo sem a preferência, há botões "Pausar o giro" e "Pausar".
- Globo sob demanda (`scenes/globe/frameloop.ts`): desenha sem parar só com o giro automático (tela inicial, sem foco, sem movimento reduzido). Parado, `frameloop="demand"`: desenha ao arrastar (o `OrbitControls` invalida), no voo da câmera (`CameraRig` pede cada quadro), no hover, quando a textura muda e quando os dados chegam. O e2e confere que, com movimento reduzido, nada é desenhado com o globo parado.
- Resolução adaptativa no globo (`PerformanceMonitor` do drei): se o FPS cai abaixo de ~40, a densidade de pixels desce 25% por vez até o mínimo do perfil; se sobra fôlego, volta. Só roda enquanto o globo desenha sem parar (sob demanda o FPS medido seria quase 0).
- O globo para de desenhar com o estádio em tela cheia, e fica parado enquanto estádio, partida ou clube carregam.

### Minijogos

`/minijogos` (apelido `/jogos`) e `/minijogos/<jogo>`, em `features/minigames/`. Só leem a base (`GET /api/minigames/matches?n=`, `/stadiums?n=` e `/draft`, sorteados em memória sobre listas guardadas por 1 minuto, sem `ORDER BY RAND()` a cada pedido; elencos do sorteio num LRU de 64 clubes), sem chamar a API de futebol, sem escudos (sigla nas cores do clube, `ClubBadge`) e sem sons.

- **Placar exato**: cinco partidas encerradas; palpite com − e + (ou digitando); 3 pontos pelo placar, 1 pelo resultado.
- **De quem é o estádio?**: planta do estádio em SVG (porte, anéis e cobertura do `stadium_type`, arquibancadas nas cores do clube da casa) com cidade e capacidade; quatro clubes para escolher.
- **Time do sorteio** (inspirado no "7 a 0", com regras próprias): cinco rodadas (goleiro, defesa, meio, ataque, coringa); o sorteio tira um clube com escalações na base e a pessoa escolhe um dos jogadores dele; a força (40–95) sai dos jogos, gols e assistências na base e só aparece no fim; campanha de quartas, semifinal e final contra clubes da base (força pelos pontos por jogo), com gols por Poisson e pênaltis no empate. A campanha é simulada e a tela não a apresenta como resultado real.
- Regras puras com teste em `logic.ts`; recordes em `localStorage` (`pf:minijogos`, `records.ts`, com try/catch e sincronizados entre abas). Respostas anunciadas por `aria-live`, foco vai para o próximo passo.

### Clubes seguidos

`features/favorites`: lista no `localStorage` (até 12 clubes, com o resumo do clube para não depender do servidor), lida com `useSyncExternalStore` e sincronizada entre abas pelo evento `storage`. Aparece no botão "Seguir" do clube, num atalho no canto da tela inicial, na busca vazia e como linha destacada na classificação. Sem conta: é preferência do navegador.

### Tempo real no frontend

- `services/socket.ts`: uma conexão só, salas com contagem de referência e reentrada automática ao reconectar.
- `useLiveVersion(sala, eventos)`: cada aviso sobe uma versão que faz parte da chave do `useApi`, então os dados são buscados de novo pela REST (o socket só sinaliza; a REST é a fonte).
- `GoalCelebration`: escuta a sala `live`; placar subiu → cartão "Gol do X!" descendo do topo, com faixa na cor do clube; placar desceu → "Gol anulado". Respeita `prefers-reduced-motion`.
- Globo: partidas ao vivo aparecem como etiqueta com ponto vermelho pulsando e o placar.

### Mobile e desempenho (Fase 12)

- **Perfil do aparelho** (`utils/device.ts`): celular (toque ou tela ≤ 640 px), ≤ 4 núcleos ou ≤ 4 GB → perfil `low`: textura do globo 2048 px (em vez de 4096), estados a 24 px/grau (em vez de 48), esfera com metade dos segmentos, sem sombras no estádio, sem antialiasing, densidade de pixels até 1,5.
- **Modo leve**: sem WebGL, com `?lite=1`, pelo link "Ver sem o 3D" ou **no celular sem escolha anterior** (`liteByDefault` em `utils/device.ts`: celular = tela ≤ 640 px ou toque com lado menor < 600 px; tablet abre no globo), o app não carrega o 3D nem o mapa (topojson e d3) e navega por listas: início com países que têm estádio, regiões do país, estádios da região. O botão "Ver no globo" (início, país e região) liga o 3D na mesma página; a escolha fica salva no navegador (tolerando armazenamento bloqueado) e `?lite=0/1` sempre manda. No modo leve a folha ocupa a tela entre a busca e a barra de baixo.
- **Navegação no celular**: `BottomNav` (Início, Jogos, Tabelas, Explorar, Minijogos, 64 px de altura) e a busca sempre visível no topo; no computador, os links ficam na barra do topo.
- **Divisão do pacote**: o globo e o estádio 3D são carregados sob demanda (`React.lazy`). Carga inicial ≈ 95 KB comprimidos de JS e CSS, mais a fonte (React, rotas, painéis); o 3D (Three.js + react-three-fiber ≈ 230 KB) só baixa quando o planeta aparece. Enquanto baixa, um planeta desenhado em CSS ocupa o lugar.
- Placares e painéis aparecem sem esperar o 3D.
- Menu do topo ocupa a largura toda no celular; painéis viram folha inferior.

---

## 14. API REST

```text
GET /api/countries
GET /api/countries/:code/regions
GET /api/regions/:id/stadiums
GET /api/stadiums/:id
GET /api/stadiums/:id/matches?from=&to=
GET /api/clubs/:id
GET /api/competitions/:id/matches?season=
GET /api/matches/live
GET /api/matches?date=
GET /api/matches/:id
GET /api/matches/:id/events
GET /api/matches/:id/statistics
GET /api/matches/:id/lineups
GET /api/search?q=
GET /api/health
```

Entradas (params e query) validadas com Zod; respostas tipadas pelos DTOs de `packages/shared`.

Fases 7–10 adicionaram:

```text
GET  /api/matches/:id/events       linha do tempo (com status VALID/CORRECTED/CANCELLED e lado)
GET  /api/matches/:id/statistics   estatísticas por time, já em pares mandante/visitante
GET  /api/matches/:id/lineups      escalações com grid, uniforme e reservas
GET  /api/media/:kind/:id.png      escudos e logos em cache local (kind = teams | leagues)
GET  /api/replay                   + POST /start e /stop (modo replay)
```

O cache de mídia baixa a imagem do provedor uma vez e a guarda em `apps/api/.cache/media`; só aceita os padrões conhecidos (não é um proxy aberto). As URLs do provedor são reescritas para `/api/media/...` nas respostas.

Depois do MVP:

```text
GET  /api/matches/:id/head-to-head  retrospecto entre os dois clubes (vitórias por clube, não por mando) e últimos encontros
GET  /api/clubs/:id                 ganhou `campaign`: posição e números na liga mais recente (null em copas)
GET  /api/matches?date=&offset=     partidas do dia no fuso de quem consulta (offset em minutos, Brasília = -180)
GET  /api/matches/days?from=&to=&offset=   partidas por dia (calendário; até 62 dias)
GET  /api/matches/nearest-day?date=&offset= dia com jogo mais perto da data
GET  /api/players/:id               jogador: totais, clubes e partidas (das escalações e lances importados)
GET  /api/competitions/:id/leaders?season=  artilharia e assistências
GET  /api/clubs/:id/squad           elenco da temporada mais recente (jogos, gols, assistências por jogador)
```

Cache de mídia (`services/media.service.ts`): baixa de `media.api-sports.io` (os antigos `media-1..3` não existem mais; URLs gravadas com eles ainda são reconhecidas) com cabeçalhos de navegador; aceita a imagem pelos primeiros bytes (PNG, JPEG, GIF, WebP, SVG) e serve com o tipo certo; lembra falhas por 10 min; se o DNS da rede disser que o host não existe (bloqueio de operadora/roteador, visto na prática com `media.api-sports.io`), resolve o nome pelos DNS públicos de `MEDIA_DNS` (padrão 1.1.1.1 e 8.8.8.8) e baixa por HTTPS normal; registra no terminal o motivo das primeiras falhas. `npm run media:check` diagnostica, `npm run media:prefetch` (e o fim da importação) baixa tudo. Em desenvolvimento, o proxy `/api` do Vite usa um agente sem keep-alive: com o agente padrão do Node (keep-alive desde o Node 19), o http-proxy às vezes reaproveitava uma conexão já fechada, e cerca de 1 em 10 imagens travava ou levava `ECONNRESET`; o escudo então caía na CDN, que é bloqueada em algumas redes. No site, `MediaImage` só troca de endereço em erro de verdade (`onError`), nunca por tempo: imagem lenta continua baixando com o espaço neutro. Ordem: o cache da API, ele de novo depois de 1,5 s e de mais 4 s (cobre a API reiniciando, como no `npm run dev` a cada arquivo salvo), a CDN direta e, só quando tudo falhou, a sigla nas cores do clube. Se a CDN direta falha uma vez, a aba lembra (`sessionStorage`) e não tenta mais. Medido (Classificação, 20 escudos): com a API fora por 1 a 4 s, antes 20 siglas, agora 20 escudos; sem falhas, cada escudo leva de 30 a 140 ms, em dev e em produção, sem fila atrás do JS. A rota lê o cache de forma assíncrona; o sharp só roda quando a versão ainda não existe.

Versões pequenas: `/api/media/:kind/:id.png?s=32|64|128` devolve WebP quadrado gerado com sharp a partir do original e gravado em `.cache/media/<kind>/<id>@<s>.webp` (outros tamanhos dão 400; sem `?s`, o PNG original). Mesmo `Cache-Control: immutable` e ETag (304 na revalidação). O `media:prefetch` já gera as três. No site, `MediaImage` pede o tamanho da tela com `srcset` 1x/2x; escudos do topo (placar, cabeçalhos, primeiras linhas) usam `priority` (sem `loading="lazy"`), e as listas (classificação, rodadas, artilharia) pré-carregam os escudos com `usePreloadImages`. Na Classificação: 606 KB → 28 KB (tela 1x) ou 56 KB (2x). Na Artilharia, cada linha mostra a foto do jogador (`/api/media/players/<id do provedor>.png`, mesmas versões WebP) com o escudo pequeno no canto; sem foto, só o escudo. O `media:prefetch` (e o `import:leaders`) baixa as fotos só dos jogadores das listas de líderes.

Líderes da temporada (`/api/competitions/:id/leaders`): usa a lista oficial de `season_leaders` quando existe (`source: "official"`, a tela cita "Fonte: API-Football"); sem ela, conta pelos lances (`source: "events"`) e avisa em quantas partidas com detalhes. A página do jogador mostra os números oficiais da temporada, quando ele está na lista, separados dos somados nas partidas importadas.

Foto do jogador: `/api/media/players/:id.png`, pelo ID do provedor (padrão público da API-Football, sem gastar chamada). Sem foto, o site mostra uma camisa com o número nas cores do clube.

**Dia do torcedor.** O dia é contado no fuso de quem consulta, não em UTC: um jogo às 21h30 de Brasília (00h30 UTC) é do dia 22, não do 23. O frontend manda o deslocamento do navegador para aquela data; o servidor converte o dia local em intervalo UTC (`services/calendar.ts`).

**Números do jogador** (`services/playerStats.ts`): jogo conta se foi titular ou entrou numa substituição (a API manda quem entra no campo `assist`); gol contra fica separado; segundo amarelo conta como amarelo e vermelho; lances anulados ficam de fora. A posição vem do cadastro ou, sem ele, da posição mais frequente nas escalações. A artilharia soma por jogador; quem trocou de clube aparece pelo clube onde mais marcou.

Etapa "Mundo" e extras:

```text
GET  /api/competitions/:id/stages?season=   grupos e mata-mata (copas)
GET  /api/countries/with-stadiums           países com estádio (início do modo leve)
GET  /api/matches?date=&offset=&competition=   (e /days, /nearest-day): filtro por competição
GET  /api/minigames/matches?n=  /stadiums?n=  /draft   minijogos (sorteio na base)
```

Implementadas na Fase 5, além das acima: `GET /api/countries/:code/stadiums` (alfinetes do globo) e `GET /api/clubs/:id` com as últimas partidas. Eventos, estatísticas e escalações entram com a ingestão (Fases 8 e 10).

Regras:

- IDs internos nas URLs (`/api/matches/1`), nunca o `external_id` do provedor.
- Estados identificados pelo ISO 3166-2 (`/api/regions/BR-RJ/stadiums`).
- `GET /api/matches?date=AAAA-MM-DD` usa o **dia em UTC**.
- Busca ignora acentos e maiúsculas (collation `utf8mb4_unicode_ci`).

---

## 14.1 Classificação (Fase 12+)

`domain/standings.ts` calcula a tabela a partir das partidas encerradas (sem chamada à API): pontos, vitórias, saldo, gols marcados e, por fim, ordem alfabética. Confronto direto e cartões ficam de fora. As faixas vêm de `integrations/catalog/competitions.ts` e são indicativas (pela posição; campeões de copas mudam as vagas de verdade):

- O nível é genérico (`TOP`, `TOP_QUALIFYING`, `SECOND`, `THIRD`, `RELEGATION`) e decide a cor; o nome e a frase vêm de cada liga ("Libertadores", "Champions League", "na zona da Europa League").
- Chave `provedor:id` e, quando uma temporada foge da regra, `provedor:id:temporada` (ex.: Premier League 2024/25 com 5 vagas na Champions).
- **Temporada**: o nome é o do provedor ("2024"); o site mostra "2024/25" quando a primeira e a última partida (`seasons.start_date`/`end_date`, gravadas pelo `import:season`) caem em anos diferentes (`seasonLabel` em `@pf/shared`).

**Desempate por liga** (`rules.ts`, regulamentos de 2024/25): Brasileirão vitórias, saldo, gols, confronto direto só entre dois (REC art. 15 §2); Premier League saldo, gols, confronto direto; La Liga e Serie A confronto direto, saldo, gols; Bundesliga saldo, gols, confronto direto, gols fora; Ligue 1 saldo, confronto direto (pontos e saldo, depois gols), gols, gols fora; grupos da Libertadores saldo, gols, gols fora. `computeTable` aplica cada critério só a quem continua empatado. Confronto direto = mini-tabela dos jogos entre os empatados, e só vale quando todos esses jogos já aconteceram (`pendingPairs`). Fair play, sorteio e o jogo extra da Serie A ficam de fora (depois, ordem alfabética). A tela mostra a frase do desempate da liga (`tiebreakNote`).

**Fases** (`domain/rounds.ts`): o normalizador traduz a rodada ("Regular Season - 12" → "Rodada 12", "Group Stage - 3" → "Grupos, rodada 3", "Round of 16" → "Oitavas de final", "Relegation Round" → "Playoff de rebaixamento"). Só pontos corridos entram na classificação: o playoff de rebaixamento da Bundesliga e da Ligue 1 fica fora, e o 16º ganha a faixa `RELEGATION_PLAYOFF`. As rodadas são ordenadas por fase.

**Copas** (`domain/cup.ts`, `GET /api/competitions/:id/stages`): grupos = clubes que jogaram entre si na fase de grupos, com o nome oficial de `season_groups` (sem ele, "Grupo 1, 2…" pela data do primeiro jogo); mata-mata = jogos das mesmas duas equipes na mesma fase, decidido pelo agregado e, empatado, pelos pênaltis do último jogo (a Conmebol não usa gol fora desde 2022). `CompetitionDTO.stages` decide as abas (Classificação, ou Grupos e Mata-mata). A campanha do clube usa a liga mais recente dele, não a copa.

**Agenda por competição**: `?competition=<id>` em `/api/matches`, `/matches/days` e `/matches/nearest-day`; no site, `?camp=<id>` e um seletor (some com um campeonato só). Trocar de campeonato leva ao dia com jogo dele mais perto do aberto.

**Ligas de fora do Brasil** (etapa a do plano "mundo"): o provedor manda o país dos clubes em inglês, e as nações do Reino Unido ("England") viram `GB` (`iso2ForProviderCountry`). As partidas não trazem país: vale o do mandante. Os catálogos editoriais de clubes e estádios só valem para clubes brasileiros, para "Nacional" ou "Independencia" de outro país não pegarem nome, cor ou coordenada errados.

### Catálogo e regras por temporada (etapa "Mundo — fase 2")

- **Catálogo** (`integrations/catalog/leagueCatalog.ts`): cada competição tem slug, nome do site, país, tipo (`LEAGUE`, `CUP`, `STATE`, `CONTINENTAL`), divisão, prioridade e detalhes padrão da importação. O ID da API-Football fica em `catalog/data/league-ids.json`, com a fonte e `verified`; quem não tem ID é reconhecido pelo nome e pelo país do provedor (`aliases`/`exclude`, ex.: "Paulista - A1" sim, "Paulista - A2" e "Copa Paulista" não). Com ID gravado, só vale o ID (evita "Serie A" da Itália virar o Brasileirão). A competição é gravada com o nome do site quando o do provedor é praticamente o mesmo.
- **Regras** (`catalog/rules.ts` e, dos estaduais, `catalog/data/estaduais.json`): por temporada (`seasons["2024"]`) ou `default`; faixas, desempate, grupos (`played` = quem jogou entre si; `membership` = grupo do provedor com todos os jogos do clube), mata-mata (`onDraw` por fase: pênaltis, visitante ou melhor campanha; `bestOf`), fases que contam na tabela geral (`tableStages`), fontes e avisos. Cada regra tem `zonesStatus`/`tiebreakStatus`: `confirmado`, `fonte secundária` ou `a confirmar` (critério padrão: pontos, vitórias, saldo, gols). A API manda `rules` (confirmado, avisos, fontes) e o site mostra os avisos embaixo da tabela.
- **`competitions.ts`** é a porta única: `resolveCompetition(ref, season)` devolve a entrada e a regra.
- **Champions 2024/25** (art. 18 da UEFA): saldo, gols, gols fora, vitórias, vitórias fora e, só com a fase de liga encerrada, pontos, saldo e gols somados dos adversários. Rodadas "League Stage - N" viram "Fase de liga, rodada N" e contam na tabela; "Knockout Round Play-offs" é o "Playoff do mata-mata".
- **MLS**: conferências pelo `/standings` (traduzidas para "Conferência Leste/Oeste"; a lista geral, se vier junto, é descartada); a classificação mostra cada conferência e a geral; a 1ª rodada dos playoffs é melhor de 3.
- **Série C**: "2nd Phase - N" vira "Segunda fase, rodada N" (fase de grupos, ordenada depois das 19 rodadas).
- **Continentais no globo**: `CompetitionDTO.countries` traz os países dos clubes da temporada; o globo pinta só esses e a câmera enquadra o grupo (`groupFocus`).

### Importação com orçamento

- `ingestion/seasonImport.ts` (`importSeason`) é o corpo do `import:season` e da fila. `ApiFootballClient` aceita `maxCalls` e para (`BudgetExceededError`) antes da chamada que passaria do orçamento ou quando a API diz que a cota do dia acabou (cabeçalho ou 429). Os detalhes já baixados são gravados; rodar de novo continua sem repetir chamadas. `estimateCalls` dá o custo, conferido no teste de integração com respostas falsas.
- `import:queue` (`ingestion/importQueue.ts`) importa o catálogo na ordem de prioridade, pula o que estiver completo (`importProgress`, sem chamar a API) e divide um orçamento só.
- `leagues:discover` (`catalog/discover.ts`): `GET /leagues?country=…`, 1 chamada por país com cache; escolhe o candidato de nome mais justo, mostra a cobertura e grava no `league-ids.json`.

```text
GET /api/competitions                       competições com partidas (país, tipo, divisão)
GET /api/competitions/:id                   dados + temporadas, tipo, países (continentais), regras
GET /api/competitions/:id/standings?season= classificação
GET /api/competitions/:id/rounds?season=    rodadas + rodada atual
GET /api/competitions/:id/matches?season=&round=
```

## 15. Ambientes e hospedagem

| Ambiente          | Provedor                                                            | Infra                                                                                 |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Desenvolvimento   | `replay` (e `api-football` gratuito para importar)                  | Local: Vite em 5173 com proxy para a API em 3333                                      |
| Demo de portfólio | `replay` contínuo (`REPLAY_AUTOPLAY=true`, `REPLAY_CONTROLS=false`) | Um serviço só (Docker): a API serve o build do frontend; plano gratuito pode hibernar |
| Ao vivo real      | `api-football` pago (`LIVE_PROVIDER=api-football`)                  | Mesmo serviço, sem hibernar (plano pago) + MySQL persistente                          |

- **Um endereço só em produção**: com `WEB_DIST`, a API serve `apps/web/dist` (arquivos em `/assets` com cache de 1 ano, resto com fallback para o `index.html` do React Router). WebSocket e REST no mesmo domínio, sem CORS.
- Compressão gzip em todas as respostas.
- `npm run start:prod -w @pf/api`: aplica migrations, roda o seed (idempotente) e sobe o servidor. A importação da temporada é feita à parte (pode rodar da sua máquina apontando para o banco de produção).
- `Dockerfile` (multi-stage, só dependências de produção na imagem final) e `render.yaml` (blueprint do Render) na raiz.
- Desligamento limpo em `SIGTERM`.
- **Banco com TLS**: ligado sozinho quando o servidor é do TiDB Cloud (`*.tidbcloud.com`, que exige TLS), ou com `DATABASE_SSL=true`. Usa as CAs que o Node já conhece e confere o certificado (`sslFor` em `db/client.ts`).
- **Trocar de banco** (ex.: Clever Cloud → TiDB, por espaço: o plano gratuito do Clever Cloud tem ~10 MB): o banco novo fica em `NEW_DATABASE_URL`; `--target new` (ou `DB_TARGET=new`) faz um comando usar o banco novo sem mexer no `.env` (`npm run db:migrate -w @pf/api -- --target new`). `npm run db:copy -w @pf/api` copia todos os dados (origem só leitura, ordem das chaves, ids mantidos) e compara as contagens. Depois, troca-se a `DATABASE_URL` no `.env` e no Render.

---

## 16. Erros, logs e segurança

- Logs estruturados (JSON) com nível; toda chamada externa registra provedor, endpoint, duração e saldo de rate limit.
- Erros do provedor nunca derrubam o processo; incrementam `sync_state.consecutive_errors` com backoff.
- Segredos apenas em `.env` (nunca versionado); `.env.example` versionado.
- CORS restrito ao domínio do frontend.
- Controles do replay (iniciar/parar) só com `REPLAY_CONTROLS=true`; sem a variável, ficam desligados.
- Limite de pedidos por IP (`http/rateLimit.ts`, express-rate-limit, memória do processo): 300/min na API, 600 nas imagens, 60 na busca, 30 nos minijogos e 10 nos POST do replay; 429 no formato de erro da API. O IP vem do `trust proxy` pelo número de proxies (`TRUST_PROXY`; `true` é recusado), então um `X-Forwarded-For` forjado não fura o limite. Em produção, o log mostra quantos endereços chegam no cabeçalho, para acertar o valor na hospedagem.
- Socket.IO: até 8 salas por conexão, mensagens de até 16 KB e até 20 conexões por IP (`SOCKET_MAX_PER_IP`), com o IP pela mesma regra de proxies.
- Cabeçalhos (`http/security.ts`, helmet): CSP com `script-src 'self'` mais o hash do script de tema do `index.html` (calculado do build ao subir), `img-src 'self' data: blob:` e a CDN de escudos, `connect-src 'self'`, `worker-src blob:`, `object-src 'none'` e `frame-ancestors 'self'` (mais `FRAME_ANCESTORS`); HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options`. `style-src` aceita `'unsafe-inline'` (atributos `style` do React e do drei), sem script.
- Proxy de imagens (`/api/media`): só ids que existem no banco (`repositories/media.repository.ts`, resposta guardada 10 min), falhas num LRU com prazo, 4 downloads por vez e 64 na fila, corpo de até 2 MB lido em partes, `content-type` conferido e só PNG/JPEG/GIF/WebP (SVG recusado: viria do nosso endereço); a imagem sai com `Content-Security-Policy: default-src 'none'; sandbox`.
- A busca escapa `%`, `_` e `\` do `LIKE`; datas inexistentes (`2024-13-45`) dão 400.
- A imagem Docker roda como `node`, não como root.

---

## 17. Testes

Obrigatórios no MVP:

- Normalizer: fixtures JSON reais → modelos internos.
- Reconciliação: inserção, correção de autor, gol anulado, resposta vazia, evento que some uma vez e volta.
- Scheduler: transição entre faixas de polling.
- Placar: detecção de `direction: up|down`.

Também cobertos: classificação, retrospecto, campanha, favoritos, vistas do estádio, rotas e telas (render estático). A integração contínua (`.github/workflows/ci.yml`) roda formatação, lint, tipos, build, migrations + seed num MySQL 8 descartável e todos os testes a cada push e pull request.

**Etapa Mundo com banco local**: `test/world.test.ts` grava a liga e a copa de teste de `test/fixtures/worldFixtures.ts` (clubes "Clube Teste …" em cidades reais) pela ingestão e confere regiões, playoff fora da tabela, grupos, mata-mata e filtro da agenda; apaga tudo no fim. `e2e/mundo.spec.ts` (com `E2E_WORLD=1`, depois de `npm run e2e:seed-world -w @pf/api`, que recusa banco fora de localhost) cobre as mesmas telas com axe. `PW_CHROME_PATH` usa um Chrome já instalado.

**Ponta a ponta** (`e2e/`, Playwright): a API sobe servindo o build do site, como em produção, e o navegador percorre os fluxos principais no computador e num celular emulado (estado → estádio → tela cheia → Esc, partida → jogador, busca → seguir → atalho, agenda, artilharia, endereço inexistente). Roda no CI depois dos testes de unidade; em falha, os rastros ficam como artefato.

**Acessibilidade**: as telas principais passam no axe-core sem violações (contraste AA, um `h1` por página, sem controles aninhados, rótulos em tabelas e gráficos).

---

## 18. Decisões registradas

| #   | Decisão                                                         | Status                                                                                                                                                 |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | API-Football como primeiro provedor real                        | **Confirmada na Fase 0** (Série A = liga 71)                                                                                                           |
| D2  | Desenvolvimento com ReplayProvider sobre temporadas históricas  | **Confirmada**: plano gratuito libera 2022–2024                                                                                                        |
| D3  | Geografia por seed próprio, Natural Earth para países e estados | Aceita (revisada: IBGE virou opção futura)                                                                                                             |
| D4  | Estádio como cena separada, não zoom contínuo                   | Aceita                                                                                                                                                 |
| D5  | Placar do provedor como fonte da verdade                        | Aceita                                                                                                                                                 |
| D6  | MySQL vs. Postgres                                              | **MySQL** (compatível com MariaDB)                                                                                                                     |
| D7  | Identidade de eventos por fingerprint                           | **Confirmada**: a API não fornece ID de evento                                                                                                         |
| D8  | Localização de estádio pela cidade do seed                      | **Confirmada**: a API não fornece coordenadas                                                                                                          |
| D9  | URL como fonte da verdade da câmera; estados por ISO 3166-2     | Aceita (Fase 3)                                                                                                                                        |
| D10 | **Drizzle ORM** em vez de Prisma                                | Aceita (Fase 4): TypeScript puro, sem binários baixados na instalação, consultas próximas do SQL; migrations em SQL versionadas em `src/db/migrations` |
| D12 | Escudos servidos pela própria API (cache em disco)              | Aceita (Fase 7): não depende do site do provedor no navegador e economiza banda                                                                        |
| D13 | Base aberta de municípios + cidades criadas sob demanda         | Aceita (Fase 7): resolve qualquer cidade brasileira sem inflar o banco                                                                                 |
| D14 | Catálogos editoriais de clubes e estádios                       | Aceita (Fase 7): nomes com acento, cores e coordenadas que o provedor não fornece                                                                      |
| D15 | Replay gera respostas no formato do provedor real               | Aceita (Fase 9): testa normalizador, ingestão, reconciliação e WebSocket de verdade                                                                    |
| D16 | Classificação calculada localmente                              | Aceita: zero chamadas à API, funciona com qualquer temporada importada                                                                                 |
| D17 | Agendador por faixas com `sync_state`                           | Aceita (Fase 13): custo de API proporcional aos jogos em andamento                                                                                     |
| D18 | API serve o frontend em produção                                | Aceita (Fase 13): um serviço, um domínio, WebSocket sem CORS                                                                                           |
| D19 | Replay contínuo na demo pública                                 | Aceita (Fase 13): sempre há um jogo "ao vivo" para quem visita                                                                                         |
| D11 | `.npmrc` com `legacy-peer-deps`                                 | Aceita: o drizzle-orm declara peers opcionais (expo, react-native) que conflitam com o React do frontend                                               |
