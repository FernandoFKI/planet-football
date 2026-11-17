# Planet Football 3D

**[▶ Abrir a demo: planet-football.onrender.com](https://planet-football.onrender.com)**: temporada 2024 do Brasileirão e uma partida sempre "ao vivo" em replay contínuo. No plano gratuito o servidor dorme após 15 minutos sem visitas, e o primeiro acesso depois disso demora cerca de 1 minuto.

Explore o futebol a partir de um planeta Terra 3D: gire o globo, entre no Brasil, escolha um estado, abra um estádio e acompanhe a partida, com placar ao vivo pelo WebSocket.

![Navegação: planeta, Brasil, Rio de Janeiro, São Januário em 3D de dia e de noite, e a partida](docs/media/navegacao.gif)

> Estado: **MVP de portfólio completo e publicado** (Fases 0 a 13 do [`docs/ROADMAP.md`](docs/ROADMAP.md) e os extras), com a demo no Render e o banco no Clever Cloud.
>
> As imagens foram gravadas com renderização por software (sem placa de vídeo) e com os dados de exemplo do seed; com a temporada importada há escudos reais e muito mais partidas.

## Telas

|                                                                                    |                                                                                             |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![Brasil com os estados coloridos e alfinetes dos estádios](docs/media/brasil.jpg) | ![Estádio procedural em tela cheia, de noite, com refletores](docs/media/estadio-noite.jpg) |
| **Globo político**: vizinhos nunca da mesma cor, divisas nítidas no zoom           | **Estádio em tela cheia**: vistas, dia e noite, nas cores do clube                          |
| ![Partida com placar, faixa do jogo e linha do tempo](docs/media/partida.jpg)      | ![Agenda com calendário do mês e jogos do dia](docs/media/agenda.jpg)                       |
| **Partida**: faixa do jogo, lances, números, retrospecto e escalação               | **Agenda**: calendário com os dias de jogo, no fuso de quem acessa                          |

![Beira do campo com a torcida nas cores do clube](docs/media/estadio-torcida.jpg)

![Três telas no celular: planeta, partida e escalação](docs/media/celular.jpg)

## O que tem

- **Globo 3D** (Three.js / React Three Fiber) com cara de globo político de mesa: países em tons pastel (vizinhos nunca da mesma cor), divisas nítidas em qualquer zoom, estados do Brasil, alfinetes de estádios e partidas ao vivo.
- **Partidas**: placar, faixa visual do jogo, linha do tempo (gols, cartões com motivo, substituições, VAR), estatísticas comparadas e escalação no campinho.
- **Estádio 3D procedural** nas cores do clube da casa, com tamanho pela capacidade: miniatura no painel e **tela cheia** com vistas (geral, arquibancada, beira do campo), dia e noite com refletores. Usa um `.glb` próprio quando o estádio tiver.
- **Classificação e rodadas** calculadas a partir das partidas importadas; **campanha do clube** e **retrospecto do confronto**.
- **Agenda de jogos** por dia, com calendário do mês, no fuso de quem acessa.
- **Jogadores**: página com foto, gols, assistências, cartões e partidas; **elenco** de cada clube e **artilharia** do campeonato.
- **Seguir clubes** sem criar conta (fica no navegador), com atalho na tela inicial e destaque na tabela.
- **Ao vivo**: agendador por faixas (30 s em jogo, 10 min antes, 15 min depois, nada quando encerrada) e **modo replay**, que reapresenta partidas reais como se fossem ao vivo, incluindo gol anulado pelo VAR.
- **Tema claro e escuro** (o globo de mesa à noite): segue o sistema ou a escolha de quem acessa, com contraste AA nos dois.
- **Celular**: globo mais leve em aparelhos modestos, modo leve em lista sem 3D, 3D carregado sob demanda (carga inicial ~112 KB comprimidos).

## Arquitetura em uma imagem

```text
API-Football ─┐                      ┌─► MySQL (Drizzle)
Replay ───────┼─► Normalizer ─► Ingestão ─┤
              │   (modelos       (reconciliação  └─► Socket.IO ─► React + R3F
              │    internos)      de eventos)         REST ─────►
FootballProvider (interface única: a API é substituível)
```

- O **placar do provedor é a verdade**; eventos são a narrativa. A animação de gol depende da mudança de placar.
- Eventos sem ID no provedor são identificados por **fingerprint** (tipo, time, minuto, acréscimo, ordinal). Um gol só é anulado depois de sumir em **dois snapshots válidos seguidos**.
- O replay gera respostas no formato da API real e passa pelo mesmo caminho: normalizador, ingestão, banco e WebSocket.

Detalhes em [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) e [`docs/DATABASE.md`](docs/DATABASE.md).

## Stack

| Camada   | Tecnologias                                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 18, TypeScript, Vite, Three.js, React Three Fiber, drei, Tailwind, d3-geo, TopoJSON                                                                                                                      |
| Backend  | Node.js, Express, Socket.IO, Zod, Drizzle ORM, mysql2                                                                                                                                                          |
| Banco    | MySQL 8 ou MariaDB 10.6+                                                                                                                                                                                       |
| Testes   | Vitest (~140 testes de unidade e integração + 28 de ponta a ponta (fluxos e acessibilidade com axe-core): normalizador, reconciliação, agendador, API contra banco real, telas), no GitHub Actions com MySQL 8 |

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

### Escudos

Os escudos e logos vêm da CDN pública da API-Football (não gastam cota) e ficam em cache em `apps/api/.cache/media`. A importação já baixa todos no fim. Se algum não aparecer:

```bash
npm run media:check -w @pf/api      # mostra o que cada host da CDN respondeu e o provável motivo
npm run media:prefetch -w @pf/api   # baixa de novo o que faltar
```

Se o servidor não alcançar a CDN (proxy, antivírus), o navegador tenta buscar o escudo direto; sem nenhum dos dois, aparece a sigla do clube nas cores dele.

### Ao vivo pelo replay

Em **Jogos → Reviver uma partida**, escolha uma partida e clique em **Começar a partida**. Velocidade de 10× a 60×, com opção de um gol anulado pelo VAR.

## Publicando

Um serviço só: a API serve também o site (`WEB_DIST`), então REST, WebSocket e páginas ficam no mesmo endereço.

### Render (demo gratuita com replay contínuo)

1. Suba o repositório no GitHub.
2. No Render: **New → Blueprint** e escolha o repositório (usa o `render.yaml`).
3. No painel, preencha `DATABASE_URL` com a Connection URI do banco (ex.: Clever Cloud).
4. Rode a importação **da sua máquina** apontando para o mesmo banco, para a demo ter dados.

A demo vem com `REPLAY_AUTOPLAY=true` e `REPLAY_CONTROLS=false`: partidas são reapresentadas sem parar e visitantes não conseguem parar o replay. No plano gratuito o serviço dorme após 15 min sem visitas; o primeiro acesso depois disso demora cerca de 1 minuto.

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
| `npm run import:season -w @pf/api -- --season 2024` | Importa uma temporada                                                                                             |

## Desenvolvendo com o Claude Code

O `CLAUDE.md` na raiz explica o projeto, os comandos e as regras de interface; `.claude/commands/` traz atalhos:

- `/verificar` — tipos, lint, formatação, testes e (se mexeu na tela) ponta a ponta
- `/revisar-interface` — revisão com as Web Interface Guidelines e correções
- `/escudos` — diagnóstico quando os escudos não aparecem
- `/deploy` — passo a passo para publicar no Render

`.claude/settings.json` libera os comandos de checagem e bloqueia a leitura do `.env` e o `db:reset`.

## Dados e licenças

- Partidas, clubes e escudos: [API-Football](https://www.api-football.com/). Os dados pertencem ao provedor: confira os termos antes de exibir num site público e **não versione** as respostas da API (`replays/raw/` está no `.gitignore`). Para incluir gravações na demo, coloque os JSON em `apps/api/replays/recordings/`, ciente dessa restrição.
- Fonte: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License), via Fontsource.
- Municípios: [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT).
- Fronteiras: [Natural Earth](https://www.naturalearthdata.com/) (domínio público), via `world-atlas`; nomes em português via `i18n-iso-countries`.
- Nomes, cores de clubes e coordenadas de estádios dos catálogos em `apps/api/src/integrations/catalog/` são aproximados.
