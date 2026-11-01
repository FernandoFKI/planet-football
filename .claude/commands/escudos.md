---
description: Descobre por que os escudos não aparecem e resolve
---

Os escudos vêm da CDN da API-Football por meio de `/api/media/teams/:id.png` (cache em `apps/api/.cache/media`).
Se não aparecem:

1. Rode `npm run media:check -w @pf/api` e leia a saída.
2. `ENOTFOUND` = o DNS da rede não acha o host. O servidor já tenta pelos DNS públicos (`MEDIA_DNS`, padrão 1.1.1.1/8.8.8.8); se aparecer "pelo DNS 1.1.1.1", está resolvido. Se até isso falhar, a rede bloqueia DNS externo: sugira trocar o DNS do Windows.
3. Se nenhum host responder, teste no navegador `https://media.api-sports.io/football/teams/133.png`.
   - Abre no navegador e falha no Node → proxy/antivírus. Explique ao João como definir `HTTPS_PROXY` + `NODE_USE_ENV_PROXY=1` (Node 22.21+/24+) no PowerShell.
   - Não abre em lugar nenhum → rede bloqueando `*.api-sports.io`.
4. Confira no banco se os clubes têm `logo_url` (o seed só tem 2 clubes; a temporada vem do `import:season`).
5. Se a CDN responde, rode `npm run media:prefetch -w @pf/api` para baixar tudo.
6. O site já tenta a CDN direto pelo navegador quando o cache falha (`components/MediaImage.tsx`); não troque isso por `<img>` solto.

Nunca desenhe ou gere escudos de clubes reais: são marcas registradas.
