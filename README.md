# LuxeDrive API

Backend-сервис бронирования автомобилей бизнес- и премиум-класса с водителем. Клиенты просматривают автопарк и отправляют запросы на поездки; менеджер автопарка управляет своими автомобилями и заявками.

## Стек и модели

- Node.js, Express 5, Zod, JWT access/refresh.
- PostgreSQL и Prisma; Redis хранит refresh-сессии.
- Jest и Supertest для интеграционных тестов.
- Docker Compose запускает приложение, PostgreSQL и Redis.

Модели связаны так: `User` (менеджер) → `Car` → `Booking`; клиент `User` также связан с `Booking`. В базе три связанные модели и внешние ключи с каскадным удалением.

## Запуск

1. Создайте `.env`: `Copy-Item .env.example .env` (PowerShell) или `cp .env.example .env` (macOS/Linux).
2. Задайте свои `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` и `SEED_MANAGER_PASSWORD`.
3. Выполните `docker compose up --build`.
4. API доступен на `http://localhost:3000`, Swagger UI — на `http://localhost:3000/api/docs`, проверка сервиса — `http://localhost:3000/api/health`.

Compose запускает PostgreSQL и Redis, применяет Prisma migrations, создаёт менеджера и демонстрационный автопарк. Данные хранятся в Docker volumes. `REDIS_KEY_PREFIX` изолирует refresh-сессии приложения при совместном использовании Redis.

Менеджер автопарка создаётся из `SEED_MANAGER_EMAIL` и `SEED_MANAGER_PASSWORD` в `.env`. Регистрация через API всегда создаёт роль `CUSTOMER`; роль `FLEET_MANAGER` назначается только seed-настройкой.

## Роли и правила

- `CUSTOMER`: просмотр каталога, создание, просмотр, отмена и удаление собственных бронирований.
- `FLEET_MANAGER`: CRUD автомобилей своего автопарка; просмотр и изменение статусов его бронирований.
- Все операции с бронированием проверяют владельца. Пересекающиеся брони `REQUESTED` и `CONFIRMED` для одного автомобиля запрещены.
- Поездка длится от 2 до 24 часов; стоимость рассчитывается сервером с округлением вверх до полного часа.

## Эндпоинты

Все маршруты находятся под `/api`. Успешный ответ: `{ "success": true, "data": ..., "meta": ... }`; ошибка: `{ "success": false, "error": { "code", "message", "details?" } }`.

### Auth

- `POST /api/auth/register` — регистрация клиента и выдача токенов.
- `POST /api/auth/login` — вход.
- `POST /api/auth/refresh` — ротация refresh-токена.
- `POST /api/auth/logout` — отзыв refresh-сессии.
- `GET /api/auth/me` — текущий профиль (Bearer access token).

### Cars

- `GET /api/cars` — каталог; фильтры `city`, `vehicleClass`, `passengers`, `priceMax`, `search`, сортировка `sort`, пагинация `page`, `limit`.
- `GET /api/cars/:id` — получить автомобиль.
- `POST /api/cars` — создать автомобиль (менеджер).
- `PATCH /api/cars/:id` — изменить свой автомобиль (менеджер-владелец).
- `DELETE /api/cars/:id` — удалить свой автомобиль без активных броней (менеджер-владелец).

### Bookings

- `GET /api/bookings` — список своих бронирований или заявок своего автопарка; фильтр `status`, пагинация `page`, `limit`.
- `GET /api/bookings/:id` — детали бронирования с проверкой доступа.
- `POST /api/bookings` — запросить поездку (клиент); цена вычисляется сервером.
- `PATCH /api/bookings/:id` — отменить / подтвердить / завершить по роли и статусу.
- `DELETE /api/bookings/:id` — удалить свою отменённую или завершённую запись.

### Система и документация

- `GET /api` — краткая информация об API и ссылки на health/Swagger.
- `GET /api/health` — состояние API, PostgreSQL и Redis.
- `GET /api/openapi.json` — OpenAPI JSON.
- `GET /api/docs` — Swagger UI с маршрутами и `components/schemas`.

## Тесты

`npm test` применяет миграцию к `TEST_DATABASE_URL` и запускает Jest/Supertest. Набор покрывает регистрацию, логин и refresh-токены, роли, CRUD автомобилей и бронирований, фильтры/пагинацию, владельцев, расчёт цены, пересечения времени и проверки входных данных. Тесты используют in-memory Redis-адаптер.

## Деплой

Публичный API развернут на Railway:

- Base URL: <https://luxedrive-api-production.up.railway.app>
- Swagger UI: <https://luxedrive-api-production.up.railway.app/api/docs>
- Healthcheck: <https://luxedrive-api-production.up.railway.app/api/health>

В Railway база использует отдельную схему PostgreSQL `luxedrive`, а refresh-сессии — префикс Redis `luxedrive:`. Секреты и пароль seed-менеджера хранятся в настройках окружения Railway и не добавляются в репозиторий. При деплое контейнер применяет миграции и seed перед запуском.

