# Railway: API + Telegram bot worker

Telegram разрешает один getUpdates-процесс на токен. Эта инструкция разделяет HTTP API и long polling и помогает найти внешний процесс, если 409 остаётся.

## Что защищено в коде

- `startBot()` идемпотентен: второй вызов в том же процессе ничего не запускает.
- Перед polling процесс берёт advisory lock в PostgreSQL. Все процессы с одним `DATABASE_URL` (API, worker, локальный запуск на той же БД) конкурируют за lock, лишние ждут в standby и не вызывают getUpdates.
- При SIGTERM (редеплой) процесс останавливает polling и освобождает lock.
- Если 409 всё же пришёл при взятом lock, токен использует процесс вне этой БД и репозитория. Код логирует это и повторяет попытку с backoff (5 с до 5 мин).

## Шаг 0. Поиск внешнего процесса (код этого не исправит)

- Railway: все проекты, сервисы и окружения (production, preview/PR) с тем же `BOT_TOKEN`.
- Локально: `npm start`, `npm run dev`, nodemon, Docker на вашем компьютере.
- Другие хостинги: Render, Heroku, VPS, Replit, старые деплои.
- Быстрый способ: в @BotFather выполнить `/revoke` для бота и обновить `BOT_TOKEN` только в переменных Railway. Забытый процесс со старым токеном начнёт получать 401 вместо 409. Токен нигде не публикуйте.

## Шаг 1. Выкатить ветку с защитой

Задеплоить `telegram-mini-app` в существующий API-сервис. Поведение прежнее (бот внутри API), но с lock и graceful shutdown.

## Шаг 2. Создать сервис bot worker

1. Railway project → New → GitHub Repo → `axzi-abc/crash-game1.0`.
2. Settings → Source: ветка `telegram-mini-app`, Root Directory `backend`.
3. Settings → Deploy → Custom Start Command: `npm run start:bot`.
4. Variables: `BOT_TOKEN`, `MINI_APP_URL`, `DATABASE_URL` (ссылкой на тот же PostgreSQL), `NODE_ENV=production`.
5. Публичный домен не создавать, реплика одна.

## Шаг 3. Отключить бота в API

В API-сервисе добавить `RUN_BOT_IN_API=false` и сделать redeploy.

Последствие: если worker не запущен или упал, бот не отвечает на `/start`, а API, авторизация Telegram, история, рейтинг и админ-панель продолжают работать. Поэтому шаг 3 выполняйте только после того, как worker показал `Telegram bot is running`.

## Проверка

- Логи worker: `ARCADE Telegram bot worker starting.`, затем `Telegram bot is running (long polling).`
- Логи API: `RUN_BOT_IN_API=false: ...` и нет строки `Telegram bot is running`.
- Редеплой worker: новый экземпляр может написать `standing by`, затем `running`. Строки `409` быть не должно.
- Если появилась `409 Conflict: a getUpdates consumer OUTSIDE ...`, повторите шаг 0.
- Критерий успеха: 30+ минут и минимум два редеплоя без 409, `/start` в боте отвечает один раз.

Не вызывайте `getUpdates` вручную (curl, браузер): это само создаёт 409. Вебхук проверяйте через `getWebhookInfo`, не публикуя токен.

Если `DATABASE_URL` указывает на пулер в transaction-режиме, advisory lock не работает: используйте прямое подключение к PostgreSQL.
