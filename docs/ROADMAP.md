# Planet Football 3D — Roadmap (V4.4)

> Cada fase termina somente quando **todos** os critérios de aceite forem cumpridos e os documentos de `/docs` refletirem o que foi feito.
> Nenhuma fase começa antes da anterior ser aprovada.

---

## Marcos

| Marco             | Fases   | Significado                                                                                                  |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| **A — Funciona**  | 0 a 9   | Toda a arquitetura difícil provada: globo, geografia, partidas, ingestão, reconciliação e ao vivo via replay |
| **B — Portfólio** | 10 a 13 | Estatísticas, escalações, estádio procedural, mobile e deploy. **MVP concluído.**                            |
| Pós-MVP           | 14+     | Expansão                                                                                                     |

---

## Fase 0 — Validação da fonte de dados e hospedagem (feito; parcial)

Executada com `npm run fase0 -w @pf/api`. Respostas salvas em `apps/api/replays/raw/`. Detalhes em `ARCHITECTURE.md` §7.1.

- [x] Temporadas do plano gratuito: **2022 a 2024**
- [x] Brasileirão Série A: **liga 71**, com eventos, escalações e estatísticas
- [x] Partida histórica completa: **1180459** (Vasco 4 x 1 São Paulo, 2024)
- [x] Eventos têm ID próprio? **Não** → fingerprint (D7)
- [x] Estádios têm coordenadas? **Não** → localização pela cidade (D8)
- [x] Formato de status e minuto
- [ ] Termos de uso: exibição pública de dados e logos, atribuição exigida (necessário só na Fase 13)
- [x] Hospedagem: banco no Clever Cloud (DEV gratuito); serviço único em Docker (Render: free para a demo com replay, starter ~US$ 7/mês para jogos reais). API-Football Pro ~US$ 19/mês só para o ao vivo real
- [x] Decisão D6: **MySQL**

---

## Fase 1 — Base do monorepo (feito)

- [x] Estrutura de pastas conforme `ARCHITECTURE.md` §4
- [x] `apps/web` (Vite + React + TS + Tailwind) sobe com página vazia
- [x] `apps/api` (Express + TS) responde `GET /api/health`
- [x] `packages/shared` importável pelos dois apps
- [x] ESLint, Prettier e Vitest configurados; `npm run lint` e `npm test` passam
- [x] `.env.example` nos dois apps

---

## Fase 2 — Protótipo do globo (feito)

- [x] Terra renderiza com textura e atmosfera
- [x] Rotação, zoom com limites e inércia
- [x] Fronteiras de países a partir de `countries-low.topojson`
- [x] Hover destaca país; clique foca a câmera nele com transição suave
- [x] Sem erros no console; fluido em desktop (hover corrigido para não redesenhar o mapa)

**Fora de escopo:** estados, dados de futebol, backend.

---

## Fase 3 — Geografia e navegação (feito; validar no navegador)

- [x] Estados do Brasil desenhados ao focar o país (`br-states-low`)
- [x] Clique em estado foca a câmera nele
- [x] Rotas `/country/:code` e `/region/:id` controlam a câmera (URL e clique levam ao mesmo lugar)
- [x] Botão voltar do navegador funciona entre níveis
- [x] Troca de nível de detalhe dos estados conforme o zoom (países ficam em 1:110m até a Fase 12)

---

## Fase 4 — Banco mínimo e seeds (feito)

- [x] Schema (Drizzle) das seções 2, 3, 4 e 5 de `DATABASE.md`
- [x] Migration aplicada em banco limpo sem erros
- [x] Seeds: países, estados do Brasil, cidades necessárias e dados de exemplo (São Januário, Vasco, São Paulo e a partida 1180459)
- [x] `npm run db:reset` recria tudo do zero

---

## Fase 5 — Backend mínimo (feito)

- [x] Rotas de geografia, estádio e partida de `ARCHITECTURE.md` §14 (sem live)
- [x] Controller → service → repository em todas as rotas
- [x] Entradas validadas com Zod; respostas tipadas em `packages/shared`
- [x] Erros retornam formato padrão `{ error: { code, message } }`
- [x] Testes de integração das rotas com o banco de seed (ignorados se não houver `DATABASE_URL`)

---

## Fase 6 — Primeira fatia vertical (feito; validar no navegador)

- [x] Globo → Brasil → Rio de Janeiro mostra marcador de São Januário com dados da API
- [x] Clique no marcador abre `/stadium/:id` (painel, ainda sem cena 3D)
- [x] Clique na partida abre `/match/:id` com placar, status e horário no fuso do usuário
- [x] Aba Ao vivo e busca por clube/estádio/estado/país funcionando sobre o seed
- [x] Extra: página de clube (`/club/:id`) e painel de estádios do estado

---

## Fase 7 — Provedores e normalização (feito)

- [x] Interface `FootballProvider` conforme `ARCHITECTURE.md` §6
- [x] `ApiFootballProvider` (somente leitura histórica nesta fase) + Normalizer
- [x] Gravações: `import:season` salva os detalhes das partidas em `replays/raw/cache`, e o replay os usa direto (sem script separado)
- [x] `ReplayProvider` lê gravações com `REPLAY_SPEED`
- [x] Gravação sintética com casos: gol anulado, correção de autor, resposta vazia, partida sem estádio
- [x] Testes do Normalizer com respostas reais da Fase 0
- [x] Nenhum import de `integrations/providers/` fora da pasta de ingestão

---

### Comando de importação (Fase 7)

`npm run import:season -w @pf/api -- --season 2024 [--league 71] [--details 40|all] [--refresh]`
Custo: 1 chamada de times + 1 de partidas (0 se a Fase 0 já salvou) + detalhes. O plano gratuito **não aceita** o parâmetro `ids` (lote de 20), então cada partida com detalhes custa 1 chamada; o provedor detecta a recusa e passa a buscar uma por uma. Rodar de novo continua de onde parou.

## Fase 8 — Ingestão, polling e reconciliação (feito; faixas de polling na Fase 13)

- [ ] Scheduler com faixas `SCHEDULED → UPCOMING → LIVE → COOLDOWN → DONE` → movido para a Fase 13 (só faz sentido com o provedor real ao vivo)
- [x] Validação de snapshot (§9) descarta respostas suspeitas
- [x] Reconciliação: insert, update/`CORRECTED`, `missing_count`, `CANCELLED` após 2 ausências
- [x] Resolução de localização com `location_source` e registro em `unmatched_locations`
- [x] Backoff em erro do provedor sem derrubar o processo
- [x] Testes cobrindo todos os casos da gravação sintética

---

## Fase 9 — Ao vivo (fecha o Marco A) (feito)

- [x] Socket.IO com salas `live` e `match:{id}` e mensagens de §11
- [x] Placar muda na tela sem recarregar
- [x] Animação de GOL disparada por aumento de placar; GOL ANULADO por redução
- [x] Linha do tempo de eventos atualiza e mostra eventos cancelados riscados
- [x] Pontos pulsantes no globo para partidas ao vivo, com tooltip de placar
- [x] Demonstração completa rodando com `ReplayProvider` (10×, 20× ou 60×), com gol anulado pelo VAR opcional

> **Marco A concluído.** (o replay a 120× entregou os 5 gols nos minutos certos e o gol anulado pelo VAR, pelo WebSocket)

---

## Fase 10 — Estatísticas e escalações (feito)

- [x] Aba Estatísticas com barras comparativas (filtro por período: a API só entrega o total)
- [x] Aba Escalações com campo visual (usando `grid`) e reservas
- [x] Atualização ao vivo via `stats:update` e `lineups:update`

---

## Fase 11 — Estádio procedural (feito)

- [x] `GenericStadium` parametrizado (tipo, arquibancadas, cobertura, refletores, cores)
- [x] Miniatura 3D girando no painel do estádio, nas cores do clube da casa
- [x] Estádio em tela cheia com fade e entrada de câmera (`/stadium/:id/3d`), vistas, dia e noite
- [x] Carregamento de `.glb` quando `model_url` existir (com volta ao procedural se falhar)
- [x] Voltar ao globo restaura a posição anterior da câmera (o globo fica montado e parado)

---

## Extra — Classificação e rodadas (feito)

- [x] Tabela calculada das partidas importadas (pontos, vitórias, saldo, gols; forma dos últimos 5)
- [x] Faixas indicativas (Libertadores, Pré-Libertadores, Sul-Americana, rebaixamento)
- [x] Navegação por rodada, com a rodada atual sugerida
- [x] Página de campeonatos (`/competitions`) e link a partir da partida e da busca

---

## Fase 12 — Mobile e desempenho (feito; validar FPS no aparelho)

- [x] Layout responsivo em todas as rotas
- [x] Globo simplificado em mobile (perfil `low`); modo leve em lista sem WebGL, por `?lite=1` ou por escolha
- [x] Placares visíveis sem esperar o carregamento do 3D
- [x] 3D carregado sob demanda (carga inicial de 335 KB → ~112 KB comprimidos)
- [ ] ≥ 30 FPS no globo em celular intermediário (medir no aparelho)

---

## Fase 13 — Provedor real e deploy (fecha o Marco B) (feito; código pronto; publicar e testar com jogo real)

- [x] `ApiFootballProvider` com snapshots em lote (com recuo para 1 por chamada no plano gratuito)
- [x] Agendador por faixas (`LiveScheduler` + `sync_state`), testado com relógio controlado
- [x] Controle de rate limit pelos headers da API
- [x] Deploy de demonstração (modo replay) com link público: https://planet-football.onrender.com (Render free + Clever Cloud)
- [ ] Regravar o GIF e as imagens do README com a temporada importada (escudos reais)
- [ ] Modo ao vivo real testado em pelo menos uma rodada do Brasileirão (exige plano pago)
- [x] README com arquitetura resumida, instruções locais e de deploy
- [x] GIF e telas no README (`docs/media/`; gravados localmente, regravar com GPU real e escudos depois de publicar)

> **MVP concluído. Parar e publicar.**

---

## Extra — Redesenho visual (feito)

- [x] Nova linguagem: globo político de mesa, fundo claro, um acento vermelho, Archivo Variable local
- [x] Países com coloração de grafo (vizinhos sempre diferentes), divisas e grade vetoriais nítidas no zoom
- [x] Alfinetes de estádio e etiquetas ao vivo em HTML; câmera desloca o foco para fora do painel
- [x] Painéis, placar, linha do tempo, tabela, escalação e celebração de gol refeitos; textos mais naturais
- [ ] Conferir em GPU real (as capturas foram feitas com renderização por software) e com escudos reais

---

## Extra — Recursos depois do MVP (feito)

- [x] Seguir clubes (no navegador): atalho na tela inicial, busca vazia e destaque na tabela
- [x] Campanha do clube na liga (posição, zona, pontos, V-E-D, saldo)
- [x] Retrospecto do confronto na aba Números (`/api/matches/:id/head-to-head`)
- [x] Integração contínua no GitHub Actions com MySQL 8
- [x] Manifest e ícones para instalar no celular; meta tags de compartilhamento
- [x] Aviso quando a URL não existe (em vez de voltar ao início sem explicar)
- [x] Agenda: jogos por dia com calendário, no fuso do torcedor; menu "Jogos" reúne agenda, ao vivo e replay
- [x] Página do jogador (números, clubes, partidas) com nomes clicáveis na linha do tempo, escalação e busca
- [x] Artilharia e assistências da temporada
- [x] Compartilhar partida (menu do sistema ou copiar link)
- [x] Fotos dos jogadores pelo ID do provedor (com camisa como reserva)
- [x] Elenco do clube por posição, com jogos, gols e assistências
- [x] Faixa do jogo na aba Lances (gols e cartões ao longo dos 90 minutos)
- [x] Auditoria de acessibilidade com axe-core, sem violações nas telas principais
- [x] Testes de ponta a ponta com Playwright (computador e celular) no CI
- [x] Globo parado enquanto estádio, partida ou clube carregam (antes a câmera voltava ao planeta por um instante)

## Extra — Pontos fracos e revisão de interface (feito)

- [x] Escudos confiáveis: vários hosts da CDN, cache de falhas, diagnóstico (`media:check`), pré-download (`media:prefetch` e no fim da importação), segunda tentativa direto pelo navegador, escudos nos alfinetes do globo
- [x] Revisão com as Web Interface Guidelines aplicada: foco visível, abas com setas e estado na URL, busca com retorno, erros com "Tentar de novo", placar ao vivo anunciado, skip link, Esc respeitando campos, toque sem atraso
- [x] Movimento reduzido respeitado em todo lugar, com botões de pausa; resolução adaptativa por FPS
- [x] Código repetido unificado (`Tabs`, `Segmented`, `MediaImage`)
- [x] Estádio com torcida, bancos e telão
- [x] Acessibilidade verificada no CI (axe-core em 14 telas)
- [x] Escudos leves: WebP 32/64/128 gerados no servidor, srcset, prioridade no topo e pré-carregamento das listas
- [x] Artilharia e assistências oficiais da API-Football (`season_leaders`, `import:leaders`), com descarte de registros duplicados do provedor

---

## Mundo — 5 grandes ligas da Europa e Libertadores (temporada 2024)

Banco trocado do Clever Cloud (~10 MB no plano gratuito) para o TiDB Cloud (`db:copy`). Detalhes de 40 partidas por competição; plano gratuito da API: 1 chamada por partida, 100 por dia.

- [x] (a) Premier League 2024/25 ponta a ponta: país "England" → GB, catálogos só para clubes brasileiros, faixas e desempate por liga, temporada "2024/25" (45 chamadas; times, partidas e líderes das outras ligas já no cache: +21)
- [x] Artilharia da Premier League corrigida: os 5 jogadores com números duplicados pela fonte conferidos na ficha de cada um, pelo clube de 2024/25 (6 chamadas); aviso de "lista parcial" quando sobrar alguém sem dado confiável
- [x] (b) Coordenadas pelo GeoNames (CC BY 4.0) e alfinetes na Inglaterra; "localização aproximada"; horário local; estádio da temporada (Everton no Goodison Park); reimportação pelo cache com 0 chamadas
- [x] (c) Regiões dos países (Natural Earth admin-1, sob demanda): Inglaterra nas 9 regiões; Escócia, País de Gales e Irlanda do Norte inteiros. Também Espanha (comunidades autônomas), Itália, França metropolitana (regiões), Alemanha (estados) e os 9 países da Libertadores fora o Brasil. TopoJSON por país em `public/geo/<país>-regions-*` (baixado só ao abrir o país), seed `regions.json` (301), cidades do GeoNames com a região do globo, `geo:assign-regions` para as cidades já gravadas, textos "estado/região/província/departamento" por país
- [x] (d) La Liga, Serie A, Bundesliga e Ligue 1: faixas de 2024/25, desempate por confronto direto na Espanha e na Itália (só com os dois jogos feitos; mini-tabela com 3 ou mais), Ligue 1 com saldo e depois confronto direto, Bundesliga com gols fora; playoff de rebaixamento fora da tabela e com faixa própria na Alemanha e na França; filtro por competição na agenda (`?camp=`)
- [x] (e) Libertadores: grupos (nome oficial por `/standings`, 1 chamada; sem ele, "Grupo 1, 2…") e mata-mata (agregado e pênaltis, sem gol fora), abas Grupos e Mata-mata, regiões dos países sul-americanos
- [ ] Importar (c), (d) e (e) no banco real: comandos e orçamento (~221 chamadas, 3 dias de cota) no README, "Ligas da Europa e Libertadores". Testado só com dados de teste em banco local (`test/world.test.ts`, `e2e/mundo.spec.ts`)
- [ ] (f) Opcional: coordenadas exatas pelo Wikidata (com revisão) e regravar o GIF

## Mundo — fase 2: mais ligas, copas, estaduais e continentais (temporada 2024)

Pedido do João: segundas divisões, Champions, Arábia, MLS e o futebol brasileiro além da Série A. Tudo no código e testado com dados de teste em banco local; **nada importado no banco real** (é preciso a chave da API e a cota do João). Comandos, ordem e custo: README, "Mais campeonatos".

| Competição                                 | País  | Formato                                                           | Regras de 2024                                          | ID na API-Football          |
| ------------------------------------------ | ----- | ----------------------------------------------------------------- | ------------------------------------------------------- | --------------------------- |
| Brasileirão Série B                        | BR    | pontos corridos, 4 sobem e 4 caem                                 | confirmadas (REC Série B 2024)                          | 72 (do projeto, a conferir) |
| Brasileirão Série C                        | BR    | turno único; 8 a 2 grupos de 4 (ida e volta); final               | confirmadas (REC Série C 2024)                          | descobrir                   |
| Copa do Brasil                             | BR    | mata-mata; 1ª fase empate = visitante; pênaltis; sem gol fora     | confirmadas (REC Copa do Brasil 2024)                   | 73 (do projeto, a conferir) |
| Paulistão                                  | BR    | 4 grupos que enfrentam os outros grupos; quartas, semis e final   | confirmadas (FPF 2024)                                  | descobrir                   |
| Carioca                                    | BR    | Taça Guanabara; semis com vantagem do mais bem colocado; Taça Rio | confirmadas (FERJ 2024)                                 | descobrir                   |
| Mineiro                                    | BR    | 3 grupos que enfrentam os outros; triangular do rebaixamento      | formato de fonte secundária; desempate a confirmar      | descobrir                   |
| Gauchão                                    | BR    | turno único; quartas em jogo único; semis e final em ida e volta  | faixas confirmadas (FGF 2024); desempate a confirmar    | descobrir                   |
| Paranaense, Pernambucano, Baiano, Cearense | BR    | —                                                                 | formato a confirmar (só catálogo)                       | descobrir                   |
| Championship, League One, League Two       | GB    | pontos corridos; playoff de acesso fora da tabela                 | confirmadas (EFL Handbook 2024/25)                      | descobrir                   |
| LaLiga Hypermotion                         | ES    | 22 clubes; 3º a 6º no playoff                                     | confirmadas (mesmo critério da La Liga)                 | descobrir                   |
| Ligue 2                                    | FR    | 18 clubes; 3º a 5º no playoff; 16º no playoff de rebaixamento     | confirmadas (LFP 2024/25)                               | descobrir                   |
| Saudi Pro League                           | SA    | 18 clubes; 3 caem                                                 | rebaixamento de fonte secundária; desempate a confirmar | descobrir                   |
| MLS                                        | US/CA | conferências Leste e Oeste; wild card; 1ª rodada melhor de 3      | confirmadas (MLS 2024)                                  | descobrir                   |
| Champions League                           | —     | fase de liga com 36; 1–8 oitavas, 9–24 playoff; mata-mata         | confirmadas (UEFA 2024/25, art. 18)                     | 2 (conferido)               |

- [x] Catálogo por slug (`leagueCatalog.ts`): país, tipo (liga, copa, estadual, continental), divisão, prioridade; IDs em `data/league-ids.json` com a fonte; reconhece pelo nome do provedor quando falta o ID
- [x] Regras por temporada com fonte e situação (`rules.ts`; estaduais em `data/estaduais.json`, validado com Zod); "a confirmar" usa pontos, vitórias, saldo e gols e a tela avisa
- [x] Desempates novos: soma dos adversários e vitórias fora (Champions, só com a fase encerrada), casa/fora (MLS), confronto direto só entre dois (CBF, também na Série A)
- [x] Formatos novos: fase de liga, grupos por pertença (Paulistão, Mineiro, conferências da MLS), segunda fase da Série C, visitante passa no empate, melhor campanha, série melhor de 3
- [x] `leagues:discover` (1 chamada por país, com cache) e `import:season --comp/--budget`, `import:queue` (ordem, orçamento diário, continua no dia seguinte)
- [x] Globo: regiões dos EUA (51), Canadá (13) e Arábia Saudita (13) pelo Natural Earth; continentais colorem e enquadram os países dos clubes
- [x] Site: campeonatos por país e tipo com busca; seletor da agenda com busca; conferências/grupos na classificação; avisos de regra; nota do mata-mata por competição
- [x] Testes: unitários de cada regra, integração no MySQL 8 (`ONLY_FULL_GROUP_BY`) com o custo da importação medido, e2e `mundo2` (computador e celular, axe)
- [ ] Rodar `leagues:discover --missing` e conferir os IDs (6 a 9 chamadas)
- [ ] Importar no banco real pela fila (~520 chamadas, 6 dias de 95)
- [ ] Conferir os textos das rodadas que a importação apontar como desconhecidas (MLS, Série C, playoffs da EFL)
- [ ] Confirmar no regulamento: desempate da Saudi Pro League, do Mineiro e do Gauchão; vagas da AFC; formato dos outros estaduais
- [ ] `geo:cities` com EUA, Canadá e Arábia Saudita (GeoNames estava bloqueado aqui)
- [ ] Presets de estádio das ligas novas (hoje caem nas famílias pelo porte)

## Extra — Estádios 3D com cara própria (feito; validar no navegador)

Os estádios eram todos a mesma bacia genérica. Agora cada um sai de uma família e, nos conhecidos, da forma aproximada de verdade (detalhes em `ARCHITECTURE.md`, "Estádio procedural").

- [x] Cinco famílias escolhidas pelos dados: arena moderna, clássico de concreto (oval ou ferradura), inglês com 4 tribunas, com pista de atletismo e de interior
- [x] Presets com a forma geral de ~30 estádios do Brasil e da Premier League (Maracanã, Morumbi, Allianz Parque, Neo Química, São Januário, Mineirão, Nilton Santos, Vila Belmiro, Anfield, Old Trafford…), sem marcas nem texturas, só no país de cada um
- [x] Degraus visíveis, cadeiras e torcida instanciadas, cobertura com treliça, torres treliçadas, anel e faixas de refletores, telões e placar
- [x] Túnel, bancos de reservas, área técnica; gramado com faixas de corte e linhas da FIFA em escala real (105 × 68 m)
- [x] Entorno low-poly: esplanada, ruas, estacionamento com carros e árvores
- [x] Dia, fim de tarde e noite
- [x] Cores do clube nas cadeiras, na fachada, nas faixas e no telão
- [x] Desempenho: arquibancadas numa malha só, instancing, texturas de canvas pequenas, miniatura sem cadeiras e parada de verdade no "Pausar", torcida leve no celular, resolução adaptativa na tela cheia; bundle inicial igual (o 3D continua sob demanda)
- [x] Testes de unidade do spec, dos presets, da planta, das marcações, da torcida e das vistas
- [ ] Conferir no navegador de verdade (os prints foram com renderização por software) e medir FPS num celular modesto
- [ ] Opcional: campo `style` no `StadiumDTO`/banco para escolher a família à mão (hoje só preset, país e porte)

## Extra — Celular, minijogos e tela inicial (feito)

- [x] Celular abre no modo leve em lista (sem baixar o 3D), com "Ver no globo" no início, nos países e nas regiões; a escolha fica salva; `?lite=0/1` continua mandando; tablet e computador abrem no globo
- [x] Barra de seções embaixo no celular (Início, Jogos, Tabelas, Explorar, Minijogos) e busca sempre visível no topo
- [x] Minijogos (`/minijogos`, apelido `/jogos`): Placar exato (bolão com partidas reais), De quem é o estádio? (planta desenhada nas cores da casa) e Time do sorteio (ideia do "7 a 0" com regras próprias: o sorteio tira o clube, você escolhe o jogador, mata-mata de 3 jogos); sem escudos nem sons; recordes em `localStorage`
- [x] Tela inicial com legenda do planeta (ao vivo, campeonatos, minijogos); início leve com países que têm estádio
- [x] Cores soltas trocadas por tokens (planeta em CSS, sigla de clube com contraste AA); axe sem violações nas telas novas, nos dois aparelhos

## Extra — Correções da revisão (segurança e operação) (feito)

- [x] Limite de pedidos por IP em todas as rotas da API, com cotas menores para minijogos e busca; `TRUST_PROXY` pelo número de proxies (no Render, 2; conferir pela linha `[rede]` do log)
- [x] Minijogos sorteiam em memória sobre listas de 1 minuto (sem `ORDER BY RAND()` a cada pedido)
- [x] `/api/media` só para ids do banco, com teto de tamanho, tipo conferido e poucos downloads por vez
- [x] `npm audit --omit=dev` zerado (mysql2, engine.io/ws, body-parser pelo `audit fix`; sharp 0.35, zod 4 e react-router 7 com troca de versão maior)
- [x] helmet com CSP própria, sem violações no console; Socket.IO com teto por IP; controles do replay desligados por padrão
- [x] Globo sob demanda quando parado; presets de estádios das 4 ligas europeias e da Libertadores; inglês pela capacidade, com cantos
- [x] CI em `master` e `main`, com `npm audit` e o e2e da etapa Mundo
- [ ] Depois do deploy: conferir a linha `[rede]` no log do Render e o `/api/minigames/stadiums` no TiDB de verdade
- [ ] Testar a imagem Docker (agora sem root) num ambiente com Docker

## Pós-MVP (sem ordem definida)

Contas (favoritos entre aparelhos) · notificações · mais países e competições · modelos `.glb` especiais · histórico e rankings · PWA · cache com Redis · múltiplas instâncias do backend.

---

## Modelo de prompt por fase

Todo prompt para a IA segue esta estrutura:

```text
CONTEXTO
Projeto Planet Football 3D. Leia /docs/ARCHITECTURE.md, /docs/DATABASE.md
e /docs/ROADMAP.md antes de qualquer alteração. Fases concluídas: <lista>.

OBJETIVO
Implementar a Fase <N> — <nome>.

ANTES DE CODAR
Inspecione o código existente relacionado a esta fase e descreva o que vai
alterar. Não reescreva arquivos que não precisam mudar.

PODE ALTERAR
<pastas/arquivos>

NÃO PODE ALTERAR
<pastas/arquivos já aprovados>

REQUISITOS
<itens da fase>

CRITÉRIOS DE ACEITE
<checklist da fase, copiado deste documento>

TESTES
<testes obrigatórios>

REGRAS
- Se algo pedido contradizer os documentos, pare e aponte a inconsistência.
- Preserve todas as funcionalidades de fases anteriores.
- Ao final, atualize /docs para refletir o que foi implementado.

RESULTADO ESPERADO
Lista de arquivos alterados, como testar manualmente e status de cada critério.
```
