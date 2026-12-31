import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Auditoria automática (axe-core, regras WCAG 2.1 A/AA) nas telas principais.
 * O canvas 3D fica de fora: ele é decorativo e tem alternativa em texto/lista.
 */
const pages = [
  '/',
  '/country/BR',
  '/region/BR-RJ',
  '/stadium/1',
  '/stadium/1/3d',
  '/match/1',
  '/match/1?aba=numeros',
  '/match/1?aba=escalacoes',
  '/agenda',
  '/competition/1',
  '/competition/1?aba=artilharia',
  '/club/1',
  '/search?q=vasco',
  '/live',
  '/minijogos',
  '/minijogos/placar-exato',
  '/minijogos/time-do-sorteio',
  '/country/BR?lite=1',
];

for (const path of pages) {
  test(`sem problemas de acessibilidade em ${path}`, async ({ page }) => {
    await page.goto(path);
    // espera o conteúdo principal (painel ou planeta) aparecer
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .exclude('canvas')
      .analyze();
    const problems = result.violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    );
    expect(problems, problems.join('\n')).toEqual([]);
  });
}
