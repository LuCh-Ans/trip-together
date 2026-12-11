# Trip Together

Карта мест для совместной поездки друзей в другой город. Можно создавать поездки, добавлять места с фото, редактировать свои предложения и голосовать за чужие.

Сайт: https://luch-ans.github.io/trip-together/

## Запуск

Нужны Node.js 24, pnpm 11 и Python 3. Из папки с package.json:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
# Заполнить .env.local, затем:
pnpm build
python3 work/serve-preview.py
```

Открыть http://localhost:5181/dist/. После изменения исходников или окружения повторить pnpm build. Если .env.local уже существует, сохранить его настройки вместо копирования образца.

## Конфигурация

В .env.local указать VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY. Это клиентские значения; secret/service_role, пароль БД и SMTP-пароль во фронтенд и Git не добавлять. Для нового проекта Supabase однократно применяется [supabase/schema.sql](supabase/schema.sql); для существующей БД нужна отдельная миграция вместо повторного запуска схемы.

VITE_YANDEX_MAPS_API_KEY необязателен. Без него используется Leaflet/OpenStreetMap. Для Яндекс Карт требуется разрешённый HTTP Referer. Поиск адресов работает через Photon.

## Вход и данные

В main используется вход по email и паролю. Тестовые аккаунты можно создать в Supabase Authentication → Users с Auto Confirm. Поездки видят только участники; владельцы добавляют друзей по Auth UUID. Место редактирует и удаляет автор. За своё место голосовать нельзя.

Ветка feature/registration содержит регистрацию с подтверждением email; до публикации этой функции требуется настройка доставки писем и проверка подтверждения. Ссылку подтверждения нужно открывать в том же браузере (PKCE).

«Мои прежние места на этом устройстве» открывает отдельное локальное демо. Оно использует localStorage и IndexedDB и не является защитой данных. Без конфигурации Supabase доступен локальный режим. Локальные данные привязаны к браузеру и origin, копирование кода их не переносит.

## GitHub Pages

Ветка выпуска — main. Workflow .github/workflows/pages.yml устанавливает зависимости, выполняет pnpm build и публикует только dist. В Settings → Pages выбран GitHub Actions, окружение github-pages разрешает только main.

Шаг Build получает VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY и VITE_YANDEX_MAPS_API_KEY из repository Actions variables (Settings → Secrets and variables → Actions → Variables). Локальный .env.local на GitHub не загружается. После изменения variables нужно повторно запустить workflow.

Основная карта публичного сайта — Яндекс; при ошибке загрузки используется Leaflet/OpenStreetMap. Для существующего ключа JavaScript API в кабинете Яндекса → «Ограничение по HTTP Referer» добавить `luch-ans.github.io` отдельной строкой, без `https://`, пути `/trip-together/` и порта. Сохранить `localhost` для локальной работы. Ограничения могут обновляться до 15 минут. Настройка доменов не требует повторной сборки; смена самого ключа в Actions variables требует нового выпуска.

Ключ JavaScript API является клиентским: он доступен браузеру в сборке. Значение не записывается в исходники и документацию репозитория; область использования ограничивается доменами в кабинете Яндекса. [Документация ограничений](https://yandex.ru/maps-api/docs/js-api/limit.html).

Supabase → Authentication → URL Configuration:

- Site URL: https://luch-ans.github.io/trip-together/
- Redirect URLs: https://luch-ans.github.io/trip-together/ и http://localhost:5181/dist/

## Документация

- [Требования](PRD.md)
- [Дизайн](DESIGN.md) и [референс](materials/design-reference.png)
- [Архитектура](ARCHITECTURE.md)
