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

Workflow `.github/workflows/pages.yml` запускается для pull request в `main`, push в `main` и вручную через Run workflow.

В pull request выполняется только job **Tests, types and build**: установка по lockfile → `pnpm test` → `pnpm run test:types` → `pnpm build`. Продакшен-переменные для PR не нужны, артефакт сайта не публикуется. При push в `main` те же проверки проходят повторно; только после их успеха **Deploy GitHub Pages** публикует проверенный артефакт. Ошибка любого шага останавливает выпуск. Ручной выпуск также разрешён только из `main` после проверок.

Папка сборки — `dist`, workflow загружает только её содержимое. Команда сборки использует `vite build --base=./`: пути к ресурсам относительные и подходят для адреса `https://luch-ans.github.io/trip-together/`. Навигация приложения использует hash, отдельные серверные маршруты не нужны.

В Settings → Pages источник — **GitHub Actions**. В Settings → Environments → `github-pages` для Deployment branches and tags выбрать **Selected branches and tags** и разрешить только ветку `main`.

Чтобы запретить слияние PR с ошибками, в Settings → Rules → Rulesets создать активное правило для `main`: **Require a pull request before merging**, **Require status checks to pass** и обязательная проверка **Tests, types and build**. Её можно выбрать после первого запуска workflow в PR. Прямой push в `main` тоже запускает проверки и не публикует сайт при их падении, но уже созданный коммит автоматически не откатывается.

Шаг Build для `main` получает `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` и `VITE_YANDEX_MAPS_API_KEY` из repository Actions variables (Settings → Secrets and variables → Actions → Variables). Если обязательные значения отсутствуют, сборка останавливается с сообщением об именах переменных. Для pull request эти значения пустые. Локальный `.env.local` на GitHub не загружается. После изменения variables нужно повторно запустить workflow. Это клиентская конфигурация, доступная в браузерной сборке; привилегированные ключи и пароли не использовать.

Основная карта публичного сайта — Яндекс; при ошибке загрузки используется Leaflet/OpenStreetMap. Для существующего ключа JavaScript API в кабинете Яндекса → «Ограничение по HTTP Referer» добавить `luch-ans.github.io` отдельной строкой, без `https://`, пути `/trip-together/` и порта. Сохранить `localhost` для локальной работы. Ограничения могут обновляться до 15 минут. Настройка доменов не требует повторной сборки; смена самого ключа в Actions variables требует нового выпуска.

Ключ JavaScript API является клиентским: он доступен браузеру в сборке. Значение не записывается в исходники и документацию репозитория; область использования ограничивается доменами в кабинете Яндекса. [Документация ограничений](https://yandex.ru/maps-api/docs/js-api/limit.html).

Supabase → Authentication → URL Configuration:

- Site URL: https://luch-ans.github.io/trip-together/
- Redirect URLs: https://luch-ans.github.io/trip-together/ и http://localhost:5181/dist/

## Документация

- [Требования](PRD.md)
- [Дизайн](DESIGN.md) и [референс](materials/design-reference.png)
- [Архитектура](ARCHITECTURE.md)

## Локальные тесты

После `pnpm install --frozen-lockfile`:

```sh
pnpm test
pnpm run test:types
```

`pnpm test` выполняет локальные модульные, компонентные и интеграционные проверки из `tests/`. Покрыты доступ гостя и выход, чтение старых записей, повреждённый JSON и ошибка записи, разделение демоаккаунтов, голоса и безопасный повтор облачного сохранения. API, карта, хранилища и декодирование изображений подменены там, где нужны; настоящие аккаунты и файлы браузера не используются. Конфигурация тестов не читает `.env.local`, а `fetch` заблокирован. Проверки не подтверждают работу удалённых RLS, реальной карты или доставки писем.

Запуск одного файла: `pnpm test tests/access.test.tsx`. Playwright и smoke-тесты в этот набор не входят. Старые рабочие сценарии из игнорируемой `work/checks/` не запускаются командой `pnpm test`.

## Результаты CI и выпуска

- В pull request → **Checks**: job **Tests, types and build**, шаги **Local tests**, **Typecheck tests and app**, **Build**.
- В [Actions](https://github.com/LuCh-Ans/trip-together/actions) → **CI and GitHub Pages**: полный журнал запуска. **Install dependencies** проверяет установку по lockfile; после успешных проверок `main` создаётся артефакт `github-pages` из `dist`.
- Job **Deploy GitHub Pages**, шаг **Deploy**: результат публикации и URL сайта. Та же ссылка доступна в окружении `github-pages` и Settings → Pages.

При первом включении CI в коммит должны войти и `tests/`, `vitest.config.ts`, `tsconfig.test.json`, `package.json`, `pnpm-lock.yaml` из локального тестового набора. Один workflow без этих файлов работать не будет.
