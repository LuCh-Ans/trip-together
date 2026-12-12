import {expect, type Page} from '@playwright/test';

export function credentials() {
  const email = process.env.SMOKE_TEST_EMAIL?.trim();
  const password = process.env.SMOKE_TEST_PASSWORD;
  if (!email || !password) throw new Error('Set SMOKE_TEST_EMAIL and SMOKE_TEST_PASSWORD for a dedicated test account in .env.smoke.local or environment.');
  return {email, password};
}

export async function signIn(page: Page) {
  const {email, password} = credentials();
  await page.goto('./');
  await expect(page.getByRole('heading', {name: 'Вход в Trip Together'})).toBeVisible();
  await page.getByLabel(/^Электронная почта/).fill(email);
  await page.getByLabel(/^Пароль/).fill(password);
  await page.getByRole('button', {name: 'Войти', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Ваши поездки', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Обновить поездки', exact: true})).toBeEnabled();
  await expect(page).toHaveURL(url => !url.hash && url.protocol === 'https:');
}

export async function readyMap(page: Page) {
  const yandex = page.getByRole('button', {name: 'Приблизить карту', exact: true});
  const fallback = page.getByRole('button', {name: 'Zoom in', exact: true});
  await expect(yandex.or(fallback)).toBeEnabled({timeout: 35_000});
  await expect(page.getByRole('button', {name: 'Мои места', exact: true})).toBeEnabled();
  await expect(page.locator('.global-error')).not.toBeVisible();
}

export async function savedCard(page: Page, title: string, description: string) {
  await readyMap(page);
  await page.locator('.place-marker').filter({hasText: title}).click();
  const card = page.getByRole('dialog', {name: title, exact: true});
  await expect(card).toBeVisible();
  await expect(card.getByText(description, {exact: true})).toBeVisible();
  const image = card.getByRole('img', {name: 'Фотография места 1', exact: true});
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  return card;
}
