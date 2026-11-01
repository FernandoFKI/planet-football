import { expect, test } from '@playwright/test';

/**
 * Fluxos principais contra o banco de seed (Vasco 4 x 1 São Paulo, São Januário,
 * 22/06/2024). Os textos esperados são os da interface em português.
 */

const panel = (page: import('@playwright/test').Page) => page.locator('aside').last();

test('abre o planeta com o globo 3D', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Planet Football' })).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('estado → estádio → tela cheia → volta com Esc', async ({ page }) => {
  await page.goto('/region/BR-RJ');
  await panel(page)
    .getByRole('link', { name: /São Januário/ })
    .click();
  await expect(page).toHaveURL(/\/stadium\/1$/);
  await expect(panel(page).getByText('21.880')).toBeVisible();

  await panel(page).getByRole('link', { name: 'Tela cheia' }).click();
  await expect(page).toHaveURL(/\/stadium\/1\/3d$/);
  await page.getByRole('radio', { name: 'Noite' }).click();
  await expect(page.getByRole('radio', { name: 'Noite' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/stadium\/1$/);
});

test('partida: placar, faixa do jogo, retrospecto e jogador', async ({ page }) => {
  await page.goto('/match/1');
  const p = panel(page);
  await expect(p.getByText('Encerrado').first()).toBeVisible();
  await expect(p.getByLabel('Resumo visual dos gols e cartões')).toBeVisible();

  await p.getByRole('tab', { name: 'Números' }).click();
  await expect(p.getByText('Retrospecto')).toBeVisible();

  await p.getByRole('tab', { name: 'Lances' }).click();
  await p.getByRole('link', { name: 'André Silva' }).click();
  await expect(page).toHaveURL(/\/player\/\d+$/);
  await expect(panel(page).getByRole('heading', { name: 'André Silva' })).toBeVisible();
});

test('busca um clube, segue e o atalho aparece no início', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox');
  await search.fill('vasco');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=vasco/);
  await panel(page).getByRole('link', { name: 'Vasco da Gama' }).first().click();
  await expect(page).toHaveURL(/\/club\/1$/);

  await panel(page).getByRole('button', { name: 'Seguir' }).click();
  await expect(panel(page).getByRole('button', { name: 'Seguindo' })).toBeVisible();

  await page.goto('/');
  await expect(
    page.getByRole('navigation', { name: 'Seus clubes' }).getByText('Vasco'),
  ).toBeVisible();
});

test('agenda abre no dia com jogo mais próximo', async ({ page }) => {
  await page.goto('/agenda');
  await expect(page).toHaveURL(/\/agenda\?d=2024-06-22$/);
  await expect(panel(page).getByText('Sábado, 22 de junho de 2024')).toBeVisible();
  await expect(panel(page).getByText('Vasco').first()).toBeVisible();
});

test('artilharia do campeonato', async ({ page }) => {
  await page.goto('/competition/1');
  await panel(page).getByRole('tab', { name: 'Artilharia' }).click();
  await expect(panel(page).getByRole('heading', { name: 'Artilharia' })).toBeVisible();
  await expect(panel(page).getByRole('link', { name: 'André Silva' })).toBeVisible();
});

test('endereço inexistente avisa e volta ao planeta', async ({ page }) => {
  await page.goto('/isso-nao-existe');
  await expect(
    page.getByRole('status').filter({ hasText: 'Essa página não existe' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
