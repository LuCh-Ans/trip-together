import {randomUUID} from 'node:crypto';
import {test, expect} from '@playwright/test';
import {credentials, readyMap, savedCard, signIn} from './support';

// Run credential validation before Playwright tries to create the page fixture.
test.beforeEach(async ({}, info) => {
  if (!info.title.startsWith('01')) {
    await test.step('1. Проверить наличие данных отдельного smoke-аккаунта', async () => {credentials();});
  }
});

test('01 — публичный сайт: гость видит вход и не видит поездки', async ({page}) => {
  await test.step('1. Открыть публичный HTTPS-адрес', async () => {
    const response = await page.goto('./');
    expect(response?.ok()).toBe(true);
  });
  await test.step('2. Проверить форму входа и отсутствие поездок', async () => {
    await expect(page.getByRole('heading', {name: 'Вход в Trip Together'})).toBeVisible();
    await expect(page.getByLabel(/^Электронная почта/)).toBeVisible();
    await expect(page.getByLabel(/^Пароль/)).toBeVisible();
    await expect(page.getByRole('button', {name: 'Войти', exact: true})).toBeDisabled();
    await expect(page.getByRole('heading', {name: 'Ваши поездки', exact: true})).not.toBeVisible();
    await expect(page.locator('.map')).not.toBeVisible();
  });
});

test('02 — парольный вход сохраняется после обновления; выход скрывает поездки', async ({page}) => {
  await test.step('2. Войти и вернуться в приложение к списку поездок', async () => {await signIn(page);});
  await test.step('3. Обновить страницу и проверить сохранение входа', async () => {
    await page.reload();
    await expect(page.getByRole('heading', {name: 'Ваши поездки', exact: true})).toBeVisible();
  });
  await test.step('4. Выйти и проверить скрытие поездок после обновления', async () => {
    await page.getByRole('button', {name: 'Выйти', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Вход в Trip Together'})).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', {name: 'Вход в Trip Together'})).toBeVisible();
    await expect(page.getByRole('heading', {name: 'Ваши поездки', exact: true})).not.toBeVisible();
  });
});

test('03 — место с фото сохраняется после обновления страницы', async ({page}) => {
  const title = `Smoke ${randomUUID()}`;
  const description = 'Автоматическая smoke-проверка сохранения места и фотографии.';
  const tripName = 'Smoke — автоматические проверки';
  let tripURL = '';
  let saveAttempted = false;
  await test.step('2. Войти в отдельном браузерном контексте', async () => {await signIn(page);});
  await test.step('3. Создать или открыть выделенную smoke-поездку', async () => {
    const trip = page.getByRole('button', {name: tripName, exact: true});
    if (await trip.count() === 0) {
      await page.getByLabel(/^Название поездки/).fill(tripName);
      await page.getByRole('button', {name: 'Создать поездку', exact: true}).click();
      await expect(trip).toBeVisible();
    }
    await expect(trip).toHaveCount(1);
    await trip.click();
    await expect(page).toHaveURL(/#trip=[a-f0-9-]{36}$/i);
    tripURL = page.url();
    await readyMap(page);
  });
  try {
    await test.step('4. Выбрать точку и сохранить место с тестовым PNG', async () => {
      await test.step('4.1. Нажать на свободную точку карты и открыть форму', async () => {
        const map = page.locator('.map[aria-label="Карта мест. Нажмите, чтобы выбрать место."]');
        const point = await map.evaluate(element => {
          const bounds = element.getBoundingClientRect();
          for (const y of [0.55, 0.4, 0.7, 0.3]) {
            for (const x of [0.45, 0.6, 0.3, 0.7]) {
              const target = document.elementFromPoint(bounds.left + bounds.width * x, bounds.top + bounds.height * y);
              if (target && element.contains(target) &&
                  !target.closest('.place-marker, .point-bar, button, input, [role="dialog"], .map-toolbar')) {
                return {x: bounds.width * x, y: bounds.height * y};
              }
            }
          }
          return null;
        });
        expect(point, 'На карте должна быть свободная от маркеров и элементов управления точка').not.toBeNull();
        await map.click({position: point!});
        await page.getByRole('button', {name: 'Добавить здесь', exact: true}).click();
        await expect(page.getByRole('heading', {name: 'Новое место', exact: true})).toBeVisible();
      });
      await test.step('4.2. Заполнить название, описание и приложить PNG', async () => {
        await page.getByLabel(/^Название места/).fill(title);
        await page.getByLabel(/^Почему стоит сходить/).fill(description);
        await page.locator('input[type="file"]').setInputFiles({
          name: 'smoke.png', mimeType: 'image/png',
          buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAMElEQVR4nO3OIQEAAAgDMMJQhgr07wExbibmV71zSSUgICAgICAgICAgICAgIJAOPOnhGGprasbkAAAAAElFTkSuQmCC', 'base64'),
        });
      });
      await test.step('4.3. Сохранить место и дождаться закрытия формы', async () => {
        saveAttempted = true;
        await page.getByRole('button', {name: 'Сохранить место', exact: true}).click();
        await expect(page.getByRole('heading', {name: 'Новое место', exact: true})).not.toBeVisible();
      });
      await test.step('4.4. Открыть созданную карточку и проверить фото', async () => {
        await savedCard(page, title, description);
      });
    });
    await test.step('5. Обновить страницу и открыть сохранённую карточку с фото', async () => {
      await page.reload();
      await savedCard(page, title, description);
    });
  } finally {
    if (saveAttempted) await test.step('6. Удалить только место, созданное этим запуском', async () => {
      await test.step('6.1. Перезагрузить поездку и закрыть прежнюю карточку', async () => {
        if (page.url() !== tripURL) await page.goto(tripURL);
        // Navigating to the same hash can retain the open dialog and block marker clicks.
        await page.reload();
        await readyMap(page);
        await expect(page.getByRole('dialog')).not.toBeVisible();
      });
      const marker = page.locator('.place-marker').filter({hasText: title});
      if (await marker.count() === 0) return; // A rejected save may not have created a row.
      const card = page.getByRole('dialog', {name: title, exact: true});
      await test.step('6.2. Открыть собственное тестовое место', async () => {
        await marker.click();
        await expect(card.getByRole('button', {name: 'Редактировать', exact: true})).toBeVisible();
      });
      await test.step('6.3. Подтвердить удаление тестового места', async () => {
        await card.getByRole('button', {name: 'Удалить место', exact: true}).click();
        await card.getByRole('button', {name: 'Да, удалить', exact: true}).click();
      });
      await test.step('6.4. Проверить исчезновение карточки и маркера', async () => {
        await expect(card).not.toBeVisible();
        await expect(marker).toHaveCount(0);
      });
    });
  }
});
