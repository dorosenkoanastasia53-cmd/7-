# Події «Метаморфози» — окремий сайт

Звичайні файли, без функцій. **Публікація: перетягніть цю папку на Netlify як новий сайт.**

- `/` — календар подій на грудень
- `/rivnovaha/`, `/karta-bazhan/`, `/piznannia/`, `/kino/`, `/pidsumky/` — сторінка кожної події

**Заявки** → той самий Telegram-бот, що й на основному сайті (через функцію `send`
основного сайту, як на лендингу «Чорна пʼятниця»). Адреса основного сайту — `MAIN_SITE`
у `tools/build_events.py`.

Змінити дати, ціни, кількість місць: правки в `tools/build_events.py`, потім
`python3 tools/build_events.py siteandbot/metamorfoza-podii --standalone`.
