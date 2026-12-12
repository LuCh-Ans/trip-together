# ARCHITECTURE — Trip Together

## Части приложения

React, TypeScript, Vite и Mantine. src/main.tsx выбирает режим; src/CloudAccess.tsx управляет серверным входом и поездками, src/MockAccess.tsx — локальным демо. src/CloudAuthForm.tsx содержит формы входа, регистрации и восстановления; src/authReturn.ts проверяет возврат и выполняет однократный обмен PKCE-кода. src/App.tsx отображает карту, подборки и карточки, src/Editor.tsx — форму места.

Оба режима используют интерфейс Repository из src/repository.ts. src/cloudRepository.ts обращается к Supabase Data API, RPC и Storage; локальный адаптер вызывает src/backend.ts. src/photos.ts и src/PhotoImage.tsx загружают и показывают оригиналы и миниатюры. src/Map.tsx, src/yandex.ts и src/FallbackMap.tsx отвечают за карту; src/geocoding.ts и src/PlaceSearch.tsx — за адресные подсказки Photon.

## Серверные сущности

Точные ограничения, grants, RPC и RLS находятся в [supabase/schema.sql](supabase/schema.sql).

| Сущность | Поля |
|---|---|
| profiles | id (Auth UUID), display_name, created_at, updated_at |
| trips | id, owner_id, title, city (необязателен), created_at, updated_at |
| trip_members | trip_id + user_id (составной ключ), joined_at |
| places | id, trip_id, author_id, title, description, address, lat, lng, created_at, updated_at |
| place_photos | id, place_id, position (1–3), original_path, thumbnail_path, mime_type, byte_size, created_at |
| votes | place_id + user_id (составной ключ), value (1 или -1), created_at, updated_at |

```mermaid
flowchart LR
    A[Auth users] --> P[profiles]
    A --> T[trips: owner_id]
    A --> M[trip_members: user_id]
    T --> M
    T --> L[places]
    P --> L
    L --> F[place_photos]
    F --> S[private Storage: оригиналы и миниатюры]
    L --> V[votes]
    A --> V
```

Одна поездка содержит много участников и мест; у места 1–3 фото и несколько голосов. Один пользователь имеет не более одного голоса за место. Участники читают данные поездки, автор меняет своё место, владелец управляет добавлением участников. Голосовать за своё место нельзя. Ограничения действуют на сервере независимо от интерфейса.

## Создание места

```mermaid
flowchart TD
    A[Поиск или тап по карте] --> B[Добавить здесь]
    B --> C[Название, адрес, описание, фото]
    C --> D[Проверка полей и создание миниатюр]
    D --> E{Режим}
    E -->|Серверный| F[Загрузка файлов в private Storage]
    F --> G[RPC save_place: атомарная запись метаданных]
    E -->|Локальный| H[Запись Blob в IndexedDB]
    H --> I[Запись Place со ссылками на фото в localStorage]
    G --> J[Перечитать данные и закрыть форму]
    I --> J
    J --> K[Обновить маркеры и подборки]
    K --> L[Нажать маркер и открыть карточку]
```

Ошибки сохраняют черновик. В серверном режиме стабильные UUID позволяют повторять загрузку без дублирования, а updated_at защищает от устаревших правок. Незавершённые файлы очищаются отложенно; при потере ответа RPC загруженные файлы сразу не удаляются.

## Хранение

Серверные записи находятся в Postgres; файлы — в private bucket place-photos. Ссылка в адаптере имеет вид cloud:<trip>/<author>/<place>/<photo>/. SDK скачивает оригинал или thumbnail.png с авторизацией. Временные blob URL освобождаются и не сохраняются как ссылки записей. Сессией Supabase управляет SDK с сохранением в браузере; пароль не записывается приложением.

В локальном режиме localStorage содержит JSON {places, votes}: ключ moscow-trip-v1 у первого демопользователя, trip-together-demo-friend-v1 у второго. Поля Place: id, author_id, author_name, title, description, необязательный address, lat, lng, photos, trip_id. Vote содержит place_id, user_id, value. Старый trip_id moscow и ключи сохранены для совместимости и не ограничивают географию.

Фото представлены встроенными data URL или ссылками photo:<uuid> на IndexedDB trip-together-photos, store photos. Запись файла: id, original (Blob), thumbnail (PNG Blob до 320 px), createdAt. Оригинал сохраняется без перекодирования; метаданные записываются после фото. Очистка учитывает оба локальных набора.

Локальный выбор аккаунта хранится в sessionStorage trip-together-demo-session; выбранный режим — trip-together-data-mode. Эти значения управляют интерфейсом и не защищают данные. Серверные и локальные наборы не смешиваются. Очередь облачных незавершённых файлов хранится под trip-together-cloud-pending:<UUID>.

## Ограничения

Нет автоматического импорта между режимами, Realtime и встроенного экспорта локальных оригиналов. localStorage и IndexedDB не имеют общей транзакции. Локальные данные зависят от браузерного профиля и origin; очистка данных сайта удаляет их. Карта и поиск требуют сеть. Поддерживаются старые data URL, но восстановление уже потерянного качества требует оригиналов.

## Усиление доступа

[Миграция лимитов](supabase/migrations/20261212183201_security_limits.sql) добавляет квоты записей и загрузок. Quota функций выполняется на сервере, с блокировкой для конкурентных запросов одного автора. Управляемые таблицы Storage не получают пользовательских триггеров; проверка загрузок находится в существующем RLS helper can_upload_file. Старые строки не переписываются. Для нового файла резервируется до 10 МиБ; существующие неизменяемые файлы остаются доступны для повторов даже при квоте.

[Проверки доступа](supabase/tests/security.sql) и [проверки границ квот](supabase/tests/quotas.sql) выполняются под ролями anon/authenticated с вымышленными записями внутри ROLLBACK. Они проверяют БД, но не заменяют HTTP-проверки Auth/Storage. Незавершённые файлы пока очищаются клиентской очередью; плановой серверной уборки нет.

Адреса писем задаются ограниченным списком в authReturn.ts; код и ошибки удаляются из URL после обработки. Клиент использует PKCE с ручным exchangeCodeForSession и detectSessionInUrl:false, чтобы не обработать код повторно. Смена пароля доступна после успешного обмена recovery-кода; один параметр auth=recovery не подходит. Неизвестные ошибки переводятся в безопасное сообщение в cloudErrors.ts. Сессия сохраняется браузером, выход по умолчанию локальный, восстановление завершает все сессии. Выданные access JWT могут оставаться действительны до истечения срока.

В HTML задана политика referrer и ограничения base-uri/object-src/form-action. Это частичная CSP: полного ограничения скриптов и запрета встраивания нет. Подключённый скрипт Яндекса является доверенным сторонним кодом.
