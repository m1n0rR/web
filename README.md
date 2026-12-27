# web
control work

# Коло · Cloudflare Workers і D1

Відновлена копія проєкту task.kolo-team.workers.dev. Робоча база й облікові дані Cloudflare до архіву не входять.

## Локальний запуск
1. Завантаж репозиторій через **Code → Download ZIP**, розпакуй архів та встанови Node.js 24 LTS. У Visual Studio обери File → Open → Folder і відкрий папку web-main, у якій є package.json.
2. У View → Terminal у папці з package.json виконай npm start (у PowerShell можна npm.cmd start).
3. Відкрий http://127.0.0.1:4173/ і введи ім’я Демо та пароль demo-kolo-2026. Обліковий запис Олена з тим самим паролем має роль учасника. Це вигадані локальні користувачі.
4. Змінюй index.html, зберігай Ctrl+S і оновлюй сторінку Ctrl+F5. Після редагування worker.mjs перезапусти сервер через Ctrl+C і npm start. Дані прикладу зберігаються до зупинки сервера. Реальна база не підключається.

## Де що шукати
* index.html — між `<style>` і `</style>` записані правила CSS. Функція draw() малює картки. Функція edit() відкриває редактор. Функція init() показує вхід або дошку.
* .primary — основні кнопки. .login — форма входу. .grid — дошка. article — картка. strong:before — знак логотипа. @media — адаптація для різних розмірів екрана.
* worker.mjs — серверні перевірки доступу та запити до D1. preview.mjs — локальний приклад.
* build.mjs збирає index.html і worker.mjs у dist/server/index.js. Цей згенерований файл змінювати не варто.
* wrangler.jsonc задає ім’я Worker task і підключення до наявної бази. Не змінюй його для редагування дизайну.

## Публікація на task.kolo-team.workers.dev
Збережи резервну копію коду. У терміналі виконай по черзі
```
npm ci
npm run build
npm test
npx wrangler login
npx wrangler whoami
```
Перевір, що ти у своєму акаунті Cloudflare і що тести пройшли. Лише коли хочеш оновити сайт для всієї команди, виконай npm run deploy. Локальні користувачі та приклади не публікуються.
