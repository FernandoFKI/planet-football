# Planet Football 3D — Banco de dados (V4)

> Versão 4.4.
> MySQL 8 ou MariaDB 10.6+, `utf8mb4_unicode_ci`, gerenciado por **Drizzle ORM** (schema em `apps/api/src/db/schema.ts`). Todas as datas `DATETIME(3)` em **UTC**.
> Toda tabela tem `created_at` e `updated_at` (omitidos abaixo para legibilidade).

---

## 1. Convenções

- PK: `id BIGINT UNSIGNED AUTO_INCREMENT`, salvo indicação.
- Entidades vindas de provedor têm `provider VARCHAR(32)` + `external_id VARCHAR(64)`, com `UNIQUE (provider, external_id)`.
- Entidades geográficas vêm de seed próprio e **não** têm `provider`.
- Enums são definidos no schema Drizzle e espelhados em `packages/shared`.
- Nada de colunas JSON para dados que são consultados ou filtrados.

---

## 2. Geografia (seed próprio)

### countries

| Coluna                      | Tipo               | Notas                                                                                                                         |
| --------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| id                          | PK                 |                                                                                                                               |
| iso2                        | CHAR(2) NULL       | ISO 3166-1 alfa-2                                                                                                             |
| code                        | VARCHAR(10) UNIQUE | ISO quando existir; códigos próprios documentados para Inglaterra, Escócia, País de Gales etc. (`GB-ENG`, `GB-SCT`, `GB-WLS`) |
| name                        | VARCHAR(100)       |                                                                                                                               |
| geo_key                     | VARCHAR(64)        | ID da feição no TopoJSON                                                                                                      |
| centroid_lat / centroid_lng | DECIMAL(9,6)       |                                                                                                                               |

### regions

| Coluna                      | Tipo           | Notas                                               |
| --------------------------- | -------------- | --------------------------------------------------- |
| id                          | PK             |                                                     |
| country_id                  | FK → countries |                                                     |
| code                        | VARCHAR(10)    | ex.: `SP`                                           |
| name                        | VARCHAR(100)   |                                                     |
| geo_key                     | VARCHAR(64)    | ISO 3166-2, ex.: `BR-SP` (id da feição no TopoJSON) |
| centroid_lat / centroid_lng | DECIMAL(9,6)   |                                                     |

`UNIQUE (country_id, code)`, `UNIQUE (geo_key)`

### cities

| Coluna          | Tipo              | Notas                                                                                  |
| --------------- | ----------------- | -------------------------------------------------------------------------------------- |
| id              | PK                |                                                                                        |
| region_id       | FK → regions NULL | nulo em países sem divisão usada                                                       |
| country_id      | FK → countries    | mantido para países sem região; deve ser coerente com a região (validado na aplicação) |
| name            | VARCHAR(120)      |                                                                                        |
| normalized_name | VARCHAR(120)      | sem acento, minúsculo — usado no casamento com dados do provedor                       |
| lat / lng       | DECIMAL(9,6)      |                                                                                        |
| timezone        | VARCHAR(64)       | IANA, ex.: `America/Sao_Paulo`                                                         |

`INDEX (country_id, normalized_name)`

---

## 3. Futebol — referência

### stadiums

| Coluna                 | Tipo                                   | Notas                                   |
| ---------------------- | -------------------------------------- | --------------------------------------- |
| id                     | PK                                     |                                         |
| provider / external_id |                                        |                                         |
| city_id                | FK → cities NULL                       | nulo até ser casado                     |
| name                   | VARCHAR(150)                           |                                         |
| capacity               | INT NULL                               |                                         |
| lat / lng              | DECIMAL(9,6) NULL                      |                                         |
| stadium_type           | ENUM(`SMALL`,`MEDIUM`,`LARGE`,`ARENA`) | derivado da capacidade se não informado |
| tiers                  | TINYINT DEFAULT 2                      |                                         |
| has_roof               | BOOLEAN DEFAULT false                  |                                         |
| model_url              | VARCHAR(255) NULL                      | `.glb` especial; nulo usa o procedural  |
| camera_distance        | DECIMAL(6,2) NULL                      |                                         |

País e fuso vêm da cidade (sem duplicação).

Estádio repetido: o provedor às vezes manda o mesmo estádio com outro ID (ou sem ID, `name:<nome>`). Na ingestão, um estádio novo com nome parecido (sem acentos, maiúsculas e palavras como "estádio"/"arena") a menos de 500 m de um existente (ou, sem coordenadas, na mesma cidade) reaproveita o existente (`ingestion/stadiumMatch.ts`). Para juntar os que já entraram: `npm run stadiums:dedupe -w @pf/api` (simulação; `--apply` grava; fica o de mais partidas).

### clubs

| Coluna                                       | Tipo              | Notas     |
| -------------------------------------------- | ----------------- | --------- |
| id                                           | PK                |           |
| provider / external_id                       |                   |           |
| country_id                                   | FK → countries    |           |
| city_id                                      | FK → cities NULL  |           |
| name                                         | VARCHAR(120)      |           |
| short_name                                   | VARCHAR(40) NULL  |           |
| logo_url                                     | VARCHAR(255) NULL |           |
| primary_color / secondary_color / text_color | CHAR(7) NULL      | `#RRGGBB` |

### club_stadiums

| Coluna                   | Tipo          | Notas |
| ------------------------ | ------------- | ----- |
| id                       | PK            |       |
| club_id                  | FK → clubs    |       |
| stadium_id               | FK → stadiums |       |
| is_primary               | BOOLEAN       |       |
| valid_from / valid_until | DATE NULL     |       |

`INDEX (club_id, is_primary)`

### competitions

| Coluna                 | Tipo                                 | Notas                                                                           |
| ---------------------- | ------------------------------------ | ------------------------------------------------------------------------------- |
| id                     | PK                                   |                                                                                 |
| provider / external_id |                                      |                                                                                 |
| country_id             | FK → countries NULL                  | nulo para competições internacionais                                            |
| name                   | VARCHAR(120)                         |                                                                                 |
| type                   | ENUM(`LEAGUE`,`CUP`,`INTERNATIONAL`) | do provedor; o tipo do site (liga, copa, estadual, continental) vem do catálogo |
| logo_url               | VARCHAR(255) NULL                    |                                                                                 |
| is_monitored           | BOOLEAN DEFAULT false                | entra no polling                                                                |

### seasons

| Coluna                 | Tipo              | Notas                                                                              |
| ---------------------- | ----------------- | ---------------------------------------------------------------------------------- |
| id                     | PK                |                                                                                    |
| competition_id         | FK → competitions |                                                                                    |
| provider / external_id |                   |                                                                                    |
| name                   | VARCHAR(20)       | ex.: `2026`                                                                        |
| start_date / end_date  | DATE NULL         |                                                                                    |
| is_current             | BOOLEAN           |                                                                                    |
| leaders_partial        | BOOLEAN           | lista oficial de líderes sem alguém por dado inconsistente da fonte (o site avisa) |

### players

| Coluna                 | Tipo                           | Notas |
| ---------------------- | ------------------------------ | ----- |
| id                     | PK                             |       |
| provider / external_id |                                |       |
| name                   | VARCHAR(120)                   |       |
| first_name / last_name | VARCHAR(80) NULL               |       |
| nationality_country_id | FK → countries NULL            |       |
| position               | ENUM(`GK`,`DF`,`MF`,`FW`) NULL |       |
| photo_url              | VARCHAR(255) NULL              |       |

Jogadores são criados a partir de **escalações e eventos**, e também pela lista oficial de líderes (`season_leaders`). A API pode repetir o mesmo jogador com IDs diferentes em outras seções da resposta; essas seções não criam jogadores.

### season_leaders

| Coluna      | Tipo                      | Notas                              |
| ----------- | ------------------------- | ---------------------------------- |
| id          | PK                        |                                    |
| season_id   | FK → seasons              | competição + temporada             |
| kind        | ENUM(`SCORERS`,`ASSISTS`) | artilharia ou assistências         |
| position    | TINYINT                   | ordem da lista (1 = líder)         |
| player_id   | FK → players              | ligado pelo ID do provedor         |
| club_id     | FK → clubs NULL           | clube com mais jogos na competição |
| goals       | INT                       |                                    |
| penalties   | INT                       | gols de pênalti                    |
| assists     | INT                       |                                    |
| appearances | INT NULL                  | jogos na temporada                 |
| source      | VARCHAR(32)               | provedor (`api-football`)          |

Índices: único (`season_id`, `kind`, `player_id`); (`season_id`, `kind`, `position`); (`player_id`).

Vem de `/players/topscorers` e `/players/topassists` (`npm run import:leaders`, também no fim do `import:season`). Cada importação substitui a lista daquela temporada e tipo. Jogadores com mais jogos do que o clube disputou na temporada são descartados com aviso: a API-Football traz registros duplicados (em 2024, 4 jogadores com 48 a 72 jogos num campeonato de 38 rodadas, com gols em dobro). Na Premier League 2024/25 o caso é de quem se transferiu depois da temporada: a linha da liga aparece duplicada, no clube antigo e no novo. Esses jogadores (e os que aparecem com a mesma linha em dois clubes) são conferidos na ficha `/players?id&season` (1 chamada cada, com cache): os números vêm da linha da liga contada uma vez, e o clube é o que tem o jogador nas escalações ou lances da temporada no banco, ou, sem isso, o que não o contratou depois do fim da temporada (`/transfers`, 1 chamada). Quem continuar sem dado confiável fica de fora e `seasons.leaders_partial` liga o aviso "lista parcial" no site.

---

### season_groups

| Coluna    | Tipo         | Notas             |
| --------- | ------------ | ----------------- |
| id        | PK           |                   |
| season_id | FK → seasons | copa + temporada  |
| club_id   | FK → clubs   |                   |
| name      | VARCHAR(40)  | "Grupo A" (pt-BR) |

`UNIQUE (season_id, club_id)`. Vem de `/standings` da API-Football (1 chamada, no `import:season` de copas com fase de grupos e das competições com grupos por pertença). Guarda também as conferências da MLS ("Conferência Leste/Oeste") e os grupos do Paulistão e do Mineiro, em que o clube enfrenta os de outros grupos: nesses, a tabela do grupo usa todos os jogos do clube (`membershipTables`). A tabela do grupo continua calculada das partidas (`domain/cup.ts`); sem esta tabela, os grupos saem de quem jogou com quem, com nomes provisórios.

`matches.round` guarda a rodada em português: "Rodada 12", "Fase de liga, rodada 3" (Champions), "Grupos, rodada 3", "Segunda fase, rodada 2" (Série C), "Oitavas de final", "Playoff de rebaixamento", "Playoff de acesso"… (`domain/rounds.ts`). Só as "Rodada N" (e as sem rodada) entram na classificação de pontos corridos.

## 4. Futebol — partidas

### matches

| Coluna                           | Tipo                                                                               | Notas                                 |
| -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------- |
| id                               | PK                                                                                 |                                       |
| provider / external_id           |                                                                                    |                                       |
| competition_id                   | FK → competitions                                                                  |                                       |
| season_id                        | FK → seasons                                                                       |                                       |
| home_team_id / away_team_id      | FK → clubs                                                                         |                                       |
| stadium_id                       | FK → stadiums **NULL**                                                             |                                       |
| status                           | ENUM(`SCHEDULED`,`LIVE`,`HALFTIME`,`FINISHED`,`POSTPONED`,`CANCELLED`,`SUSPENDED`) |                                       |
| current_period                   | ENUM(`1H`,`HT`,`2H`,`ET`,`PEN`) NULL                                               |                                       |
| minute / extra_minute            | TINYINT NULL                                                                       |                                       |
| home_score / away_score          | TINYINT NULL                                                                       | **fonte: placar do provedor**         |
| home_penalties / away_penalties  | TINYINT NULL                                                                       |                                       |
| scheduled_at_utc                 | DATETIME(3)                                                                        |                                       |
| started_at_utc / finished_at_utc | DATETIME(3) NULL                                                                   |                                       |
| location_source                  | ENUM(`STADIUM`,`CITY`,`CLUB`,`NONE`)                                               |                                       |
| location_lat / location_lng      | DECIMAL(9,6) NULL                                                                  | coordenada já resolvida pelo fallback |
| last_synced_at                   | DATETIME(3) NULL                                                                   |                                       |

Índices: `(status, scheduled_at_utc)`, `(stadium_id, scheduled_at_utc)`, `(competition_id, season_id)`, `(home_team_id)`, `(away_team_id)`.

### match_events

| Coluna                       | Tipo                                                                                                        | Notas                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| id                           | PK                                                                                                          |                                             |
| match_id                     | FK → matches                                                                                                |                                             |
| external_id                  | VARCHAR(64) NULL                                                                                            | quando o provedor fornece                   |
| fingerprint                  | VARCHAR(80)                                                                                                 | `tipo                                       | time | minuto | acréscimo | ordinal` |
| type                         | ENUM(`GOAL`,`OWN_GOAL`,`PENALTY_GOAL`,`MISSED_PENALTY`,`YELLOW`,`SECOND_YELLOW`,`RED`,`SUBSTITUTION`,`VAR`) |                                             |
| detail                       | VARCHAR(120) NULL                                                                                           | texto original normalizado                  |
| team_id                      | FK → clubs NULL                                                                                             |                                             |
| player_id / assist_player_id | FK → players NULL                                                                                           |                                             |
| minute / extra_minute        | TINYINT                                                                                                     |                                             |
| status                       | ENUM(`VALID`,`CORRECTED`,`CANCELLED`)                                                                       |                                             |
| missing_count                | TINYINT DEFAULT 0                                                                                           | ausências consecutivas em snapshots válidos |
| first_seen_at / last_seen_at | DATETIME(3)                                                                                                 |                                             |
| cancelled_at                 | DATETIME(3) NULL                                                                                            |                                             |

`UNIQUE (match_id, fingerprint)`, `UNIQUE (match_id, external_id)`, `INDEX (match_id, status, minute)`

### match_statistics

| Coluna        | Tipo                       | Notas                        |
| ------------- | -------------------------- | ---------------------------- |
| match_id      | FK → matches               | PK composta                  |
| team_id       | FK → clubs                 | PK composta                  |
| period        | ENUM(`ALL`,`1H`,`2H`,`ET`) | PK composta                  |
| stat_type     | VARCHAR(40)                | PK composta; catálogo abaixo |
| value_numeric | DECIMAL(10,2) NULL         |                              |
| value_text    | VARCHAR(40) NULL           | só quando não for numérico   |

PK: `(match_id, team_id, period, stat_type)`

`NULL` em `value_numeric` significa "não informado", nunca zero.

Catálogo (`packages/shared`) e origem na API-Football:

| stat_type           | API-Football                     |
| ------------------- | -------------------------------- |
| `shots_on_target`   | Shots on Goal                    |
| `shots_off_target`  | Shots off Goal                   |
| `shots`             | Total Shots                      |
| `shots_blocked`     | Blocked Shots                    |
| `shots_inside_box`  | Shots insidebox                  |
| `shots_outside_box` | Shots outsidebox                 |
| `fouls`             | Fouls                            |
| `corners`           | Corner Kicks                     |
| `offsides`          | Offsides                         |
| `possession`        | Ball Possession (`"41%"` → 41)   |
| `yellow_cards`      | Yellow Cards                     |
| `red_cards`         | Red Cards                        |
| `saves`             | Goalkeeper Saves                 |
| `passes`            | Total passes                     |
| `passes_accurate`   | Passes accurate                  |
| `pass_accuracy`     | Passes % (`"81%"` → 81)          |
| `xg`                | expected_goals (`"1.28"` → 1.28) |

### lineups

| Coluna                               | Tipo              | Notas                                            |
| ------------------------------------ | ----------------- | ------------------------------------------------ |
| id                                   | PK                |                                                  |
| match_id                             | FK → matches      |                                                  |
| team_id                              | FK → clubs        |                                                  |
| formation                            | VARCHAR(12) NULL  | ex.: `4-3-3`                                     |
| coach_name                           | VARCHAR(120) NULL |                                                  |
| kit_primary_color / kit_number_color | CHAR(7) NULL      | uniforme usado na partida (`team.colors.player`) |

`UNIQUE (match_id, team_id)`

### lineup_players

| Coluna       | Tipo            | Notas                        |
| ------------ | --------------- | ---------------------------- |
| id           | PK              |                              |
| lineup_id    | FK → lineups    |                              |
| player_id    | FK → players    |                              |
| shirt_number | TINYINT NULL    |                              |
| position     | VARCHAR(8) NULL |                              |
| grid         | VARCHAR(8) NULL | posição no campo, ex.: `2:3` |
| is_starter   | BOOLEAN         |                              |

`UNIQUE (lineup_id, player_id)`

---

## 5. Sincronização

### sync_state

| Coluna             | Tipo                                                  | Notas                               |
| ------------------ | ----------------------------------------------------- | ----------------------------------- |
| match_id           | PK, FK → matches                                      |                                     |
| poll_tier          | ENUM(`SCHEDULED`,`UPCOMING`,`LIVE`,`COOLDOWN`,`DONE`) |                                     |
| next_poll_at       | DATETIME(3)                                           |                                     |
| last_success_at    | DATETIME(3) NULL                                      |                                     |
| last_snapshot_hash | CHAR(64) NULL                                         | evita reprocessar snapshot idêntico |
| consecutive_errors | TINYINT DEFAULT 0                                     |                                     |
| last_error         | VARCHAR(255) NULL                                     |                                     |

`INDEX (poll_tier, next_poll_at)`

### unmatched_locations

Relatório de estádios/clubes do provedor que não casaram com uma cidade do seed.

| Coluna      | Tipo                   |
| ----------- | ---------------------- |
| id          | PK                     |
| entity_type | ENUM(`STADIUM`,`CLUB`) |
| entity_id   | BIGINT                 |
| raw_city    | VARCHAR(120)           |
| raw_country | VARCHAR(100)           |
| resolved    | BOOLEAN DEFAULT false  |

---

## 6. Pós-MVP

Criadas apenas após o MVP:

```text
users (id, email UNIQUE, password_hash, display_name)
favorite_clubs        (user_id, club_id)         PK composta
favorite_players      (user_id, player_id)       PK composta
favorite_stadiums     (user_id, stadium_id)      PK composta
favorite_competitions (user_id, competition_id)  PK composta
```

---

## 7. Seeds

| Seed                                                                                                                     | Fonte                                                                                                     | Fase       |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ---------- |
| countries                                                                                                                | Natural Earth                                                                                             | 4          |
| regions (BR e 14 países das ligas da Europa e da Libertadores: `regions.json`)                                           | Natural Earth admin-1 (mesmos códigos do TopoJSON; Inglaterra em 9 regiões com códigos próprios `GB-NW`…) | 4, Mundo c |
| cities (27 capitais; as demais entram sob demanda na ingestão)                                                           | `integrations/geo/data/br-municipalities.json` (base aberta, MIT)                                         | 7          |
| dados de exemplo: a partida 1180459 completa (eventos, estatísticas, escalações), gravada pelo mesmo caminho da ingestão | `test/fixtures/api-football/fixture-1180459.json`                                                         | 7          |

Países e estados são gerados dos mesmos TopoJSON do frontend (`npm run db:geo-seed -w @pf/api`), então banco e globo usam os mesmos códigos.

## 8. Atualização (upsert)

Toda escrita da ingestão usa `INSERT … ON DUPLICATE KEY UPDATE` pelos ajudantes de `src/db/upsert.ts` (`fromValues`, `keepIfNull`). Eles recebem a tabela e só aceitam **nomes de propriedade** (`homeScore`), porque o Drizzle ignora em silêncio chaves que não reconhece. Um bug assim deixava o placar parado no banco até a Fase 13; o teste de regressão está em `test/writer.test.ts`.

## 9. Comandos

| Comando (`-w @pf/api`)                   | O que faz                                                 |
| ---------------------------------------- | --------------------------------------------------------- |
| `npm run db:migrate`                     | Cria o banco se não existir e aplica as migrations        |
| `npm run db:seed`                        | Insere/atualiza os seeds (pode rodar várias vezes)        |
| `npm run db:reset`                       | Apaga o banco, recria e popula do zero                    |
| `npm run db:generate`                    | Gera uma migration nova a partir de mudanças no schema    |
| `npm run import:season -- --season 2024` | Importa a temporada da API-Football (ver ROADMAP, Fase 7) |
