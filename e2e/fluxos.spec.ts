import { expect, test } from '@playwright/test';

/**
 * Fluxos principais contra o banco de seed (Vasco 4 x 1 São Paulo, São Januário,
 * 22/06/2024). Os textos esperados são os da interface em português.
 */

const panel = (page: import('@playwright/test').Page) => page.locator('aside').last();

const isPhone = () => test.info().project.name === 'celular';

test('abre o planeta com o globo 3D (no celular, em lista com "Ver no globo")', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Planet Football' })).toBeAttached();
  if (isPhone()) {
    // celular começa leve: nada de 3D até a pessoa pedir
    await expect(page.locator('canvas')).toHaveCount(0);
    await panel(page).getByRole('button', { name: 'Ver no globo' }).click();
    await expect(page.locator('canvas').first()).toBeVisible();
    // a escolha fica salva no navegador
    await page.reload();
    await expect(page.locator('canvas').first()).toBeVisible();
  } else {
    await expect(page.locator('canvas').first()).toBeVisible();
  }
});

test('globo parado não redesenha; arrastar redesenha (movimento reduzido)', async ({ page }) => {
  test.skip(isPhone(), 'no celular o globo só abre quando a pessoa pede');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // conta as chamadas de desenho do WebGL
  await page.addInitScript(() => {
    const w = window as unknown as { __draws: number };
    w.__draws = 0;
    const proto = WebGL2RenderingContext.prototype as unknown as Record<
      string,
      (...a: unknown[]) => unknown
    >;
    for (const m of ['drawElements', 'drawArrays']) {
      const orig = proto[m];
      proto[m] = function (this: unknown, ...a: unknown[]) {
        w.__draws++;
        return orig.apply(this, a);
      };
    }
  });
  await page.goto('/');
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  const draws = () => page.evaluate(() => (window as unknown as { __draws: number }).__draws);
  // espera o primeiro desenho e o fim do carregamento das texturas
  await expect.poll(draws, { timeout: 15_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(2500);
  const idle = await draws();
  await page.waitForTimeout(1500);
  expect(await draws()).toBe(idle);

  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(draws).toBeGreaterThan(idle);
});

test('celular: barra de seções embaixo leva às áreas do site', async ({ page }) => {
  test.skip(!isPhone(), 'só no celular');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Seções' });
  await nav.getByRole('link', { name: 'Tabelas' }).click();
  await expect(page).toHaveURL(/\/competitions$/);
  await expect(nav.getByRole('link', { name: 'Tabelas' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Minijogos' }).click();
  await expect(page).toHaveURL(/\/minijogos$/);
});

test('estado → estádio → tela cheia → volta com Esc', async ({ page }) => {
  // a tela cheia é 3D: no celular, liga o globo pela URL
  await page.goto(isPhone() ? '/region/BR-RJ?lite=0' : '/region/BR-RJ');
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

test('minijogos: /jogos abre a lista e o Placar exato conta os pontos', async ({ page }) => {
  await page.goto('/jogos');
  await expect(page).toHaveURL(/\/minijogos$/);
  await panel(page)
    .getByRole('link', { name: /Placar exato/ })
    .click();
  await expect(page).toHaveURL(/\/minijogos\/placar-exato$/);
  const p = panel(page);
  // a base de exemplo tem uma partida: Vasco 4 x 1 São Paulo
  await p.getByRole('button', { name: /Mais um: Gols do Vasco/ }).click(); // 2 x 0
  await p.getByRole('button', { name: 'Confirmar palpite' }).click();
  await expect(p.getByText('Foi 4 x 1.')).toBeVisible();
  await expect(p.getByText('Acertou o resultado: 1 ponto.')).toBeVisible();
  await p.getByRole('button', { name: 'Ver o resultado' }).click();
  await expect(p.getByText('1 de 3 pontos')).toBeVisible();
  await expect(p.getByText('Novo recorde neste navegador!')).toBeVisible();
  await page.goto('/minijogos');
  await expect(panel(page).getByText('Recorde: 1 de 15')).toBeVisible();
});

test('minijogos: Time do sorteio monta o time e joga a campanha', async ({ page }) => {
  await page.goto('/minijogos/time-do-sorteio');
  const p = panel(page);
  for (let i = 0; i < 5; i++) {
    await p.getByRole('button', { name: /Sortear o clube|Sortear outro clube/ }).click();
    await p.getByRole('group').getByRole('button').first().click();
  }
  await expect(p.getByRole('heading', { name: 'Seu time' })).toBeVisible();
  await p.getByRole('button', { name: 'Jogar a campanha' }).click();
  await expect(p.getByText(/Campeão!|Parou na/)).toBeVisible();
});

test('CSP do site: cabeçalho presente e nenhuma violação nas telas principais', async ({
  page,
}) => {
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) violations.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error(`Content Security Policy: ${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  const res = await page.goto(isPhone() ? '/?lite=0' : '/');
  expect(res?.headers()['content-security-policy']).toContain("script-src 'self' 'sha256-");
  await expect(page.locator('canvas').first()).toBeVisible();
  for (const path of ['/region/BR-RJ', '/stadium/1/3d', '/match/1', '/minijogos/placar-exato']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  await expect(page.getByRole('heading').first()).toBeVisible();
  expect(violations).toEqual([]);
});
