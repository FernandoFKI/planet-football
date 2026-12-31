import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Etapa "Mundo" com os dados DE TESTE (`npm run e2e:seed-world -w @pf/api`, só em
 * banco local): liga com as regras da Bundesliga em cidades do Reino Unido e copa
 * com as regras da Libertadores. Roda só com E2E_WORLD=1.
 */
test.skip(!process.env.E2E_WORLD, 'precisa do seed de teste da etapa Mundo (E2E_WORLD=1)');

const panel = (page: Page) => page.locator('aside').last();

async function openCompetition(page: Page, name: RegExp) {
  await page.goto('/competitions');
  await panel(page).getByRole('link', { name }).click();
  await expect(page).toHaveURL(/\/competition\/\d+/);
}

async function axe(page: Page) {
  await page.waitForLoadState('networkidle');
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('canvas')
    .analyze();
  const problems = result.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(problems, problems.join('\n')).toEqual([]);
}

test('Reino Unido: Inglaterra em 9 regiões, Escócia, Gales e Irlanda do Norte inteiras', async ({
  page,
}) => {
  await page.goto('/country/GB?lite=1');
  const p = panel(page);
  await expect(p.getByText('Regiões')).toBeVisible();
  for (const name of [
    'Londres',
    'Noroeste da Inglaterra',
    'Escócia',
    'País de Gales',
    'Irlanda do Norte',
  ])
    await expect(p.getByRole('link', { name: new RegExp(name) })).toBeVisible();
  await p.getByRole('link', { name: /Noroeste da Inglaterra/ }).click();
  await expect(page).toHaveURL(/\/region\/GB-NW$/);
  await expect(panel(page).getByRole('link', { name: /Estádio Teste Manchester/ })).toBeVisible();
  await axe(page);
});

test('liga: tabela sem o playoff de rebaixamento, com a faixa dele', async ({ page }) => {
  await openCompetition(page, /Liga de teste/);
  const p = panel(page);
  await expect(p.getByRole('tab', { name: 'Classificação' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(p.getByText('Playoff de rebaixamento').first()).toBeVisible();
  await expect(p.getByText(/fora da tabela/)).toBeVisible();
  await expect(p.getByRole('link', { name: 'Clube Teste Coventry' })).toHaveCount(0);
  await axe(page);
});

test('copa: grupos e mata-mata', async ({ page }) => {
  await openCompetition(page, /Copa Libertadores/);
  const p = panel(page);
  await expect(p.getByRole('tab', { name: 'Grupos' })).toHaveAttribute('aria-selected', 'true');
  await expect(p.getByText('Grupo A')).toBeVisible();
  await expect(p.getByText('Grupo B')).toBeVisible();
  await axe(page);
  await p.getByRole('tab', { name: 'Mata-mata' }).click();
  await expect(page).toHaveURL(/aba=mata-mata/);
  await expect(p.getByRole('heading', { name: 'Semifinal' })).toBeVisible();
  await expect(p.getByRole('heading', { name: 'Final', exact: true })).toBeVisible();
  await expect(p.getByText(/Jogo único/)).toBeVisible();
  await axe(page);
});

test('agenda: filtro por campeonato vai ao dia com jogo dele', async ({ page }) => {
  await page.goto('/agenda?d=2024-08-23');
  const p = panel(page);
  const picker = p.getByRole('button', { name: /Campeonato/ });
  await picker.click();
  await expect(picker).toHaveAttribute('aria-expanded', 'true');
  await p.getByRole('button', { name: /^Copa Libertadores/ }).click();
  await expect(page).toHaveURL(/camp=\d+/);
  await expect(p.getByRole('button', { name: /Campeonato/ })).toContainText('Copa Libertadores');
  // a lista do dia só tem partidas da copa
  await expect(p.getByRole('link', { name: 'Copa Libertadores' }).first()).toBeVisible();
  await expect(p.getByRole('link', { name: /Liga de teste/ })).toHaveCount(0);
  await axe(page);
});

test('minijogo De quem é o estádio? com estádios da base', async ({ page }) => {
  await page.goto('/minijogos/de-quem-e-o-estadio');
  const p = panel(page);
  await expect(p.getByRole('img', { name: /Planta do estádio/ })).toBeVisible();
  await p.getByRole('group').getByRole('button').first().click();
  // o sorteio pode trazer o São Januário do seed além dos estádios de teste
  await expect(p.getByText(/^(Acertou!|Errou\.) É o .+, do .+\.$/)).toBeVisible();
  await axe(page);
});

test('minijogos sem problemas de acessibilidade', async ({ page }) => {
  for (const path of ['/minijogos', '/minijogos/placar-exato', '/minijogos/time-do-sorteio']) {
    await page.goto(path);
    await expect(panel(page)).toBeVisible();
    await axe(page);
  }
});
