import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Etapa "Mundo — fase 2" com os dados DE TESTE (`npm run e2e:seed-world -w @pf/api`,
 * só em banco local): Champions, MLS, Paulistão, Copa do Brasil e Série C, mais a
 * lista de campeonatos por país e tipo. Roda só com E2E_WORLD=1.
 */
test.skip(!process.env.E2E_WORLD, 'precisa do seed de teste da etapa Mundo (E2E_WORLD=1)');

const panel = (page: Page) => page.locator('aside').last();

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

async function openCompetition(page: Page, name: RegExp) {
  await page.goto('/competitions');
  await panel(page).getByRole('link', { name }).click();
  await expect(page).toHaveURL(/\/competition\/\d+/);
}

test('campeonatos por país e tipo, com busca sem acento', async ({ page }) => {
  await page.goto('/competitions');
  const p = panel(page);
  await expect(p.getByRole('heading', { name: 'Continentais' })).toBeVisible();
  await expect(p.getByRole('heading', { name: 'Brasil' })).toBeVisible();
  await expect(p.getByRole('link', { name: /Paulistão/ })).toBeVisible();
  await p.getByRole('searchbox', { name: 'Buscar campeonato' }).fill('paulistao');
  await expect(p.getByRole('link', { name: /Paulistão/ })).toBeVisible();
  await expect(p.getByRole('link', { name: /Champions League/ })).toHaveCount(0);
  await p.getByRole('searchbox', { name: 'Buscar campeonato' }).fill('');
  await p.getByRole('radio', { name: 'Continentais' }).click();
  await expect(p.getByRole('link', { name: /Champions League/ })).toBeVisible();
  await expect(p.getByRole('link', { name: /Paulistão/ })).toHaveCount(0);
  await axe(page);
});

test('Champions: fase de liga com as faixas e o playoff no mata-mata', async ({ page }) => {
  await openCompetition(page, /Champions League/);
  const p = panel(page);
  await expect(p.getByText('Torneio continental')).toBeVisible();
  await expect(p.getByText(/Clubes de \d+ países/)).toBeVisible();
  await expect(p.getByText('Oitavas de final').first()).toBeVisible();
  await expect(p.getByText('Playoff do mata-mata').first()).toBeVisible();
  await expect(p.getByText(/pontos dos adversários/)).toBeVisible();
  await axe(page);
  await p.getByRole('tab', { name: 'Mata-mata' }).click();
  await expect(p.getByRole('heading', { name: 'Playoff do mata-mata' })).toBeVisible();
  await expect(p.getByText(/sem gol fora/)).toBeVisible();
  await axe(page);
});

test('MLS: conferências e a série melhor de 3', async ({ page }) => {
  await openCompetition(page, /^MLS/);
  const p = panel(page);
  await expect(p.getByText('Conferência Leste')).toBeVisible();
  await expect(p.getByText('Conferência Oeste')).toBeVisible();
  await expect(p.getByText('Classificação geral')).toBeVisible();
  await axe(page);
  await p.getByRole('tab', { name: 'Mata-mata' }).click();
  await expect(p.getByText(/Série melhor de 3/)).toBeVisible();
  await expect(p.getByText(/Jogo 3/)).toBeVisible();
});

test('Copa do Brasil: empate na primeira fase classifica o visitante', async ({ page }) => {
  await openCompetition(page, /Copa do Brasil/);
  const p = panel(page);
  await expect(p.getByRole('tab', { name: 'Mata-mata' })).toHaveAttribute('aria-selected', 'true');
  await expect(p.getByRole('heading', { name: 'Primeira fase' })).toBeVisible();
  await expect(p.getByText('Empate: passa o visitante.')).toBeVisible();
  await axe(page);
});

test('Série C: grupos da segunda fase com a faixa de acesso', async ({ page }) => {
  await openCompetition(page, /Série C/);
  const p = panel(page);
  await p.getByRole('tab', { name: 'Grupos' }).click();
  await expect(p.getByText('Grupo B')).toBeVisible();
  await expect(p.getByText('Acesso à Série B').first()).toBeVisible();
  await axe(page);
});

test('agenda: seletor com busca escolhe o campeonato e Esc fecha sem sair da agenda', async ({
  page,
}) => {
  await page.goto('/agenda?d=2024-03-02');
  const p = panel(page);
  const picker = p.getByRole('button', { name: /Campeonato/ });
  await picker.click();
  await p.getByRole('searchbox', { name: 'Buscar campeonato' }).fill('major');
  await page.keyboard.press('Escape'); // limpa a busca
  await page.keyboard.press('Escape'); // fecha o seletor
  await expect(picker).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/\/agenda/);
  await picker.click();
  await p.getByRole('searchbox', { name: 'Buscar campeonato' }).fill('mls');
  await p.getByRole('button', { name: /^MLS/ }).click();
  await expect(page).toHaveURL(/camp=\d+/);
  await expect(picker).toContainText('MLS');
  await axe(page);
});
