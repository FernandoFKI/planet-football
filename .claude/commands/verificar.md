---
description: Roda todas as checagens do projeto e corrige o que falhar
---

Rode, nesta ordem, e corrija qualquer falha antes de seguir para a próxima:

1. `npx tsc --noEmit -p apps/api` e `npx tsc --noEmit -p apps/web`
2. `npm run lint`
3. `npx prettier --check .` (se falhar, `npm run format` e mostre o que mudou)
4. `npm run test:unit` (pula os testes de banco)
5. Se algum arquivo de `apps/web` mudou nesta sessão: `npm run build`

Não rode `npm test` nem `npm run e2e`: o `.env` aponta para o banco real e esses testes gravam partidas de teste. Só com banco local vazio e se o João pedir.

No fim, diga em poucas linhas o que passou, o que você corrigiu e o que ficou pendente (com o motivo).
Não rode `db:reset`.
