# Події «Метаморфози» — окремий сайт

Звичайні файли, без функцій. **Публікація: перетягніть цю папку на Netlify як новий сайт.**

- `/` — календар подій на грудень
- `/rivnovaha/`, `/karta-bazhan/`, `/piznannia/`, `/kino/`, `/pidsumky/` — сторінка кожної події

**Заявки** → той самий Telegram-бот, що й на основному сайті (через функцію `send`
основного сайту, як на лендингу «Чорна пʼятниця»). Адреса основного сайту — `MAIN_SITE`
у `tools/build_events.py`.

Змінити дати, ціни, кількість місць: правки в `tools/build_events.py`, потім
`python3 tools/build_events.py siteandbot/metamorfoza-podii --standalone`.

## Аналітика (працює одразу)
1. **Google Analytics 4** (`G-NLNR1GTT70`): відвідування, джерела, події
   `view_item` (відкрили подію), `begin_checkout` (натиснули «Записатися»),
   `form_start` (почали заповнювати), `generate_lead` (заявка, з ціною в UAH),
   `scroll_depth`, `time_on_page`, `instagram_click`, `map_click`, `select_item` (клік у календарі).
2. **Джерело в кожній заявці в Telegram**: `📊 Джерело: Instagram · ig / story_kino · перший візит`.
3. **Лічильники основного сайту** (`/admin` → «Відвідування»): відкриття сторінок подій,
   кліки «Забронювати», бронювання.

## Посилання для реклами (з міткою — видно, що спрацювало)
- Instagram-сторіс: `https://<адреса-сайту>/kino/?utm_source=ig&utm_content=story_kino`
- Пост / шапка профілю: `https://<адреса-сайту>/?utm_source=ig&utm_content=bio`
- QR-код на афіші: `https://<адреса-сайту>/?utm_source=qr&utm_content=afisha`
- Telegram: `https://<адреса-сайту>/?utm_source=tg`
