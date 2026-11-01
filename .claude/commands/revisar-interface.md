---
description: Revisa a interface com as Web Interface Guidelines e aplica as correções
argument-hint: '[pasta ou arquivo, padrão apps/web/src]'
---

Revise a interface usando a skill web-design-guidelines em `$ARGUMENTS` (se vazio, `apps/web/src`).

Regras do projeto que valem acima das diretrizes genéricas (veja CLAUDE.md):

- Em pt-BR, títulos e botões têm só a primeira letra maiúscula (ignore a regra de Title Case).
- Abas: `components/Tabs.tsx`; escolha única: `components/Segmented.tsx`; imagens: `MediaImage`/`ClubCrest`/`Logo`.

Mostre os achados no formato `arquivo:linha`, agrupados por prioridade (o que afeta mais gente primeiro).
Depois pergunte se deve aplicar. Ao aplicar, rode `/verificar` no final.
