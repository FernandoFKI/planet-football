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

## Fase 0 — Validação da fonte de dados e hospedagem ✅ (parcial)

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

## Fase 1 — Base do monorepo ✅

- [x] Estrutura de pastas conforme `ARCHITECTURE.md` §4
- [x] `apps/web` (Vite + React + TS + Tailwind) sobe com página vazia
- [x] `apps/api` (Express + TS) responde `GET /api/health`
- [x] `packages/shared` importável pelos dois apps
- [x] ESLint, Prettier e Vitest configurados; `npm run lint` e `npm test` passam
- [x] `.env.example` nos dois apps

---

## Fase 2 — Protótipo do globo ✅

- [x] Terra renderiza com textura e atmosfera
- [x] Rotação, zoom com limites e inércia
- [x] Fronteiras de países a partir de `countries-low.topojson`
- [x] Hover destaca país; clique foca a câmera nele com transição suave
- [x] Sem erros no console; fluido em desktop (hover corrigido para não redesenhar o mapa)

**Fora de escopo:** estados, dados de futebol, backend.

---

## Fase 3 — Geografia e navegação ✅ (validar no navegador)

- [x] Estados do Brasil desenhados ao focar o país (`br-states-low`)
- [x] Clique em estado foca a câmera nele
- [x] Rotas `/country/:code` e `/region/:id` controlam a câmera (URL e clique levam ao mesmo lugar)
- [x] Botão voltar do navegador funciona entre níveis
- [x] Troca de nível de detalhe dos estados conforme o zoom (países ficam em 1:110m até a Fase 12)

---

## Fase 4 — Banco mínimo e seeds ✅

- [x] Schema (Drizzle) das seções 2, 3, 4 e 5 de `DATABASE.md`
- [x] Migration aplicada em banco limpo sem erros
- [x] Seeds: países, estados do Brasil, cidades necessárias e dados de exemplo (São Januário, Vasco, São Paulo e a partida 1180459)
- [x] `npm run db:reset` recria tudo do zero

---

## Fase 5 — Backend mínimo ✅

- [x] Rotas de geografia, estádio e partida de `ARCHITECTURE.md` §14 (sem live)
- [x] Controller → service → repository em todas as rotas
- [x] Entradas validadas com Zod; respostas tipadas em `packages/shared`
- [x] Erros retornam formato padrão `{ error: { code, message } }`
- [x] Testes de integração das rotas com o banco de seed (ignorados se não houver `DATABASE_URL`)

---

## Fase 6 — Primeira fatia vertical ✅ (validar no navegador)

- [x] Globo → Brasil → Rio de Janeiro mostra marcador de São Januário com dados da API
- [x] Clique no marcador abre `/stadium/:id` (painel, ainda sem cena 3D)
- [x] Clique na partida abre `/match/:id` com placar, status e horário no fuso do usuário
- [x] Aba Ao vivo e busca por clube/estádio/estado/país funcionando sobre o seed
- [x] Extra: página de clube (`/club/:id`) e painel de estádios do estado

---

## Fase 7 — Provedores e normalização ✅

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

## Fase 8 — Ingestão, polling e reconciliação ✅ (faixas de polling na Fase 13)

- [ ] Scheduler com faixas `SCHEDULED → UPCOMING → LIVE → COOLDOWN → DONE` → movido para a Fase 13 (só faz sentido com o provedor real ao vivo)
- [x] Validação de snapshot (§9) descarta respostas suspeitas
- [x] Reconciliação: insert, update/`CORRECTED`, `missing_count`, `CANCELLED` após 2 ausências
- [x] Resolução de localização com `location_source` e registro em `unmatched_locations`
- [x] Backoff em erro do provedor sem derrubar o processo
- [x] Testes cobrindo todos os casos da gravação sintética

---

## Fase 9 — Ao vivo (fecha o Marco A) ✅

- [x] Socket.IO com salas `live` e `match:{id}` e mensagens de §11
- [x] Placar muda na tela sem recarregar
- [x] Animação de GOL disparada por aumento de placar; GOL ANULADO por redução
- [x] Linha do tempo de eventos atualiza e mostra eventos cancelados riscados
- [x] Pontos pulsantes no globo para partidas ao vivo, com tooltip de placar
- [x] Demonstração completa rodando com `ReplayProvider` (10×, 20× ou 60×), com gol anulado pelo VAR opcional

> ✅ **Marco A concluído.** (o replay a 120× entregou os 5 gols nos minutos certos e o gol anulado pelo VAR, pelo WebSocket)

---

## Fase 10 — Estatísticas e escalações ✅

- [x] Aba Estatísticas com barras comparativas (filtro por período: a API só entrega o total)
- [x] Aba Escalações com campo visual (usando `grid`) e reservas
- [x] Atualização ao vivo via `stats:update` e `lineups:update`

---

## Fase 11 — Estádio procedural ✅

- [x] `GenericStadium` parametrizado (tipo, arquibancadas, cobertura, refletores, cores)
- [x] Miniatura 3D girando no painel do estádio, nas cores do clube da casa
- [x] Estádio em tela cheia com fade e entrada de câmera (`/stadium/:id/3d`), vistas, dia e noite
- [x] Carregamento de `.glb` quando `model_url` existir (com volta ao procedural se falhar)
- [x] Voltar ao globo restaura a posição anterior da câmera (o globo fica montado e parado)

---

## Extra — Classificação e rodadas ✅

- [x] Tabela calculada das partidas importadas (pontos, vitórias, saldo, gols; forma dos últimos 5)
- [x] Faixas indicativas (Libertadores, Pré-Libertadores, Sul-Americana, rebaixamento)
- [x] Navegação por rodada, com a rodada atual sugerida
- [x] Página de campeonatos (`/competitions`) e link a partir da partida e da busca

---

## Fase 12 — Mobile e desempenho ✅ (validar FPS no aparelho)

- [x] Layout responsivo em todas as rotas
- [x] Globo simplificado em mobile (perfil `low`); modo leve em lista sem WebGL, por `?lite=1` ou por escolha
- [x] Placares visíveis sem esperar o carregamento do 3D
- [x] 3D carregado sob demanda (carga inicial de 335 KB → ~112 KB comprimidos)
- [ ] ≥ 30 FPS no globo em celular intermediário (medir no aparelho)

---

## Fase 13 — Provedor real e deploy (fecha o Marco B) ✅ (código pronto; publicar e testar com jogo real)

- [x] `ApiFootballProvider` com snapshots em lote (com recuo para 1 por chamada no plano gratuito)
- [x] Agendador por faixas (`LiveScheduler` + `sync_state`), testado com relógio controlado
- [x] Controle de rate limit pelos headers da API
- [x] Deploy de demonstração (modo replay) com link público: https://planet-football.onrender.com (Render free + Clever Cloud)
- [ ] Regravar o GIF e as imagens do README com a temporada importada (escudos reais)
- [ ] Modo ao vivo real testado em pelo menos uma rodada do Brasileirão (exige plano pago)
- [x] README com arquitetura resumida, instruções locais e de deploy
- [x] GIF e telas no README (`docs/media/`; gravados localmente, regravar com GPU real e escudos depois de publicar)

> ✅ **MVP concluído. Parar e publicar.**

---

## Extra — Redesenho visual ✅

- [x] Nova linguagem: globo político de mesa, fundo claro, um acento vermelho, Archivo Variable local
- [x] Países com coloração de grafo (vizinhos sempre diferentes), divisas e grade vetoriais nítidas no zoom
- [x] Alfinetes de estádio e etiquetas ao vivo em HTML; câmera desloca o foco para fora do painel
- [x] Painéis, placar, linha do tempo, tabela, escalação e celebração de gol refeitos; textos mais naturais
- [ ] Conferir em GPU real (as capturas foram feitas com renderização por software) e com escudos reais

---

## Extra — Recursos depois do MVP ✅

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

## Extra — Pontos fracos e revisão de interface ✅

- [x] Escudos confiáveis: vários hosts da CDN, cache de falhas, diagnóstico (`media:check`), pré-download (`media:prefetch` e no fim da importação), segunda tentativa direto pelo navegador, escudos nos alfinetes do globo
- [x] Revisão com as Web Interface Guidelines aplicada: foco visível, abas com setas e estado na URL, busca com retorno, erros com "Tentar de novo", placar ao vivo anunciado, skip link, Esc respeitando campos, toque sem atraso
- [x] Movimento reduzido respeitado em todo lugar, com botões de pausa; resolução adaptativa por FPS
- [x] Código repetido unificado (`Tabs`, `Segmented`, `MediaImage`)
- [x] Estádio com torcida, bancos e telão
- [x] Acessibilidade verificada no CI (axe-core em 14 telas)
- [x] `CLAUDE.md` e comandos para o Claude Code
- [x] Escudos leves: WebP 32/64/128 gerados no servidor, srcset, prioridade no topo e pré-carregamento das listas
- [x] Artilharia e assistências oficiais da API-Football (`season_leaders`, `import:leaders`), com descarte de registros duplicados do provedor

---

## Mundo — 5 grandes ligas da Europa e Libertadores (temporada 2024)

Banco trocado do Clever Cloud (~10 MB no plano gratuito) para o TiDB Cloud (`db:copy`). Detalhes de 40 partidas por competição; plano gratuito da API: 1 chamada por partida, 100 por dia.

- [x] (a) Premier League 2024/25 ponta a ponta: país "England" → GB, catálogos só para clubes brasileiros, faixas e desempate por liga, temporada "2024/25" (45 chamadas; times, partidas e líderes das outras ligas já no cache: +21)
- [ ] (b) Coordenadas pelo GeoNames (CC BY 4.0) e alfinetes na Europa; "localização aproximada"; horário local; estádio da temporada (Everton no Goodison Park)
- [ ] (c) Regiões dos países (Natural Earth admin-1, sob demanda); Inglaterra nas 9 regiões, Escócia, País de Gales e Irlanda do Norte inteiros
- [ ] (d) La Liga, Serie A, Bundesliga e Ligue 1 (desempate por confronto direto na Espanha e na Itália; playoff de rebaixamento fora da tabela na Alemanha e na França); filtro por competição na agenda
- [ ] (e) Libertadores: grupos e mata-mata, regiões dos países sul-americanos
- [ ] (f) Opcional: coordenadas exatas pelo Wikidata (com revisão) e regravar o GIF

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
