---
description: Passo a passo para publicar a demo no Render
---

Guie o João, um passo por vez, esperando ele confirmar cada um:

1. Repositório no GitHub (sem `apps/api/.env`, sem `replays/raw`, sem `.cache`). Confira com `git status` e `git check-ignore`.
2. Render → New → Blueprint → escolher o repositório (usa `render.yaml`).
3. No painel do serviço, preencher `DATABASE_URL` (Connection URI do Clever Cloud). Nunca peça para ele colar a URI no chat.
4. Da máquina dele, com o `.env` apontando para o mesmo banco: `npm run import:season -w @pf/api -- --season 2024` (escudos são baixados no fim).
5. Abrir `https://<serviço>.onrender.com/api/health` e depois o site. Primeiro acesso após 15 min parado demora ~1 min (plano gratuito).
6. Atualizar o README com o link da demo no topo e regravar o GIF com escudos reais.
