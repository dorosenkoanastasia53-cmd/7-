#!/usr/bin/env python3
"""
Генератор сторінок подій «Метаморфози».

Усі дані подій — у словнику EVENTS нижче. Змінили дату, ціну чи кількість місць —
запустіть:   python3 tools/build_events.py
Скрипт перезапише siteandbot/podii/ (календар) і сторінку кожної події
(siteandbot/<slug>/index.html). Стилі: siteandbot/assets/events.css,
логіка реєстрації: siteandbot/assets/events.js,
відправка в бот: siteandbot/netlify/functions/register.js
"""
import html, json, os, calendar, datetime as dt, hashlib

import sys
# куди писати сторінки: за замовчуванням siteandbot/, або шлях першим аргументом
# (для сайту «Метаморфози»: python3 tools/build_events.py siteandbot/metamorfoza/public)
_args = [a for a in sys.argv[1:] if not a.startswith("--")]
ROOT = _args[0] if _args else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "siteandbot")
INSTAGRAM = "https://www.instagram.com/metamorphosis_space_kyiv/"
ADDR = "вул. Первомайського, 5А"
METRO = "м. Кловська"
TELEGRAM = "https://t.me/dorosenkoanastasia50"
TELEGRAM_NICK = "@dorosenkoanastasia50"
MAP = "https://www.google.com/maps/search/?api=1&query=%D0%B2%D1%83%D0%BB.+%D0%9F%D0%B5%D1%80%D0%B2%D0%BE%D0%BC%D0%B0%D0%B9%D1%81%D1%8C%D0%BA%D0%BE%D0%B3%D0%BE+5%D0%90+%D0%9A%D0%B8%D1%97%D0%B2"
MONTH = (2026, 12)
HOLIDAYS = {"2026-12-29", "2026-12-30", "2026-12-31"}
HOLIDAY_NOTE = "29–31 грудня — святкові вихідні ✦"
GA = "G-NLNR1GTT70"

# ---------------------------------------------------------------- ДАНІ ПОДІЙ
EVENTS = {
    "rivnovaha": dict(
        pay="https://ibanoplata.com/iban-qr/f00bae46d9aa48d6b56d53aeb06f74d4",
        title="Точка рівноваги", title_html="Точка <em>рівноваги</em>", short="Група підтримки",
        kind="Група психологічної підтримки", color="#2F5440", emoji="🫂",
        tagline="Тобі не треба триматися самій",
        sub="Тепле коло, де можна видихнути і знову знайти опору",
        lead="Тут можна бути почутою без засудження і без «тримайся», серед людей, які розуміють.",
        schedule="Суботи, раз на 2 тижні", time="15:00–17:30", start="Старт 5 грудня",
        dates=[("2026-12-05", "15:00", "17:30"), ("2026-12-19", "15:00", "17:30")],
        price="700 грн", price_note="за зустріч", seats=8, seats_word="учасниць",
        host="Іванна Ромашко", host_role="психологиня та арт-терапевтка", host_photo="../assets/img/host-romashko.webp",
        host_bio="Поєднує розмову, метафоричні карти й творчі практики, щоб кожна учасниця могла знайти власну опору у своєму темпі.",
        poster=None,
        q="Ви <em>не мусите</em> проходити це наодинці",
        intro=["Тепле коло, де можна видихнути, бути почутою і знову знайти опору. Без засудження, без «тримайся», серед людей, які розуміють.",
               "Говоримо про стрес, емоції, межі, втрати й надію і шукаємо те, що допомагає стояти на ногах саме вам."],
        benefits=[("🫂", "Підтримка в колі однодумиць", "Безпечна група, де вас вислухають і зрозуміють."),
                  ("🧭", "Пошук власних точок опори", "Знаходимо те, що повертає стійкість і сили."),
                  ("🃏", "Метафоричні карти та творчі практики", "Коли словами сказати складно."),
                  ("💬", "Розмови про важливе", "Стрес, емоції, межі, втрати й надія."),
                  ("📖", "Корисна теорія простою мовою", "Що з нами відбувається і чому це нормально."),
                  ("☕️", "Чай, смаколики та мʼякі пледи", "Затишок, у якому легко розслабитися.")],
        ticks=["Без засудження", "Веде психологиня", "Камерна група"],
        themes=None,
        cta="Зробіть крок до себе вже зараз",
    ),
    "karta-bazhan": dict(
        pay="https://ibanoplata.com/iban-qr/6441267ca0954fa682c546c001ae14c7",
        title="Карта бажань на 2027", title_html="Створення <em>карти бажань</em> на 2027 рік", short="Новорічний івент",
        kind="Новорічна зустріч з психологом", color="#A3262E", emoji="🗺",
        tagline="Чого ти насправді хочеш?",
        sub="Не лише загадати, а ще й здійснити",
        lead="Зрозумієте, чого хочете саме ви, а не «як у всіх» і не «так треба», і складете план, як це здійснити.",
        schedule="Нд 20.12 · Сб 26.12", time="12:00 і 16:00", start="2,5 години",
        # ключ «дата@час» — друга група того самого дня; 4-й елемент — своє для зустрічі (ціна, ведуча, оплата)
        # tg_price — ціна лише для повідомлення в Telegram (на сайті 700 грн для 20.12 не показуємо)
        dates=[("2026-12-20", "12:00", "14:30", dict(tg_price="700 грн")),
               ("2026-12-20@16:00", "16:00", "18:30", dict(tg_price="700 грн")),
               ("2026-12-26", "12:00", "14:30", dict(price="900 грн", host="Яна Турчанінова",
                                                     pay="https://ibanoplata.com/iban-qr/f82517e9fcbc435483440e8f36bca2b3")),  # 450 грн
               ("2026-12-26@16:00", "16:00", "18:30", dict(price="900 грн", host="Яна Турчанінова",
                                                           pay="https://ibanoplata.com/iban-qr/f82517e9fcbc435483440e8f36bca2b3"))],
        full=["2026-12-20"],                       # запасна позначка «місць немає» (головне — /admin)
        last=["2026-12-20@16:00"],                 # запасна позначка «останнє місце»
        new_groups=["2026-12-20@16:00", "2026-12-26", "2026-12-26@16:00"],  # позначка «нова група»
        hosts_extra=[dict(name="Яна Турчанінова", role="психологиня, психотерапевтка · веде групи 26.12",
                          photo="../assets/img/host-turchaninova.webp",
                          bio="Гештальт-підхід. Працює з темами стосунків, тривожності, особистих меж і внутрішньої опори. Поруч із нею можна трохи розслабитися та видихнути.")],
        price=None, price_note=None, seats=6, seats_word="місць",   # ціну показуємо лише в зустрічі 26.12
        host="Анастасія Дорошенко", host_role="психологиня, КПТ · МАК · веде групи 20.12", host_photo="../assets/img/host-doroshenko.webp",
        host_bio="Інтегративний підхід: КПТ, МАК, сексологія, сімейна психологія. Дає інструменти, з якими далі можна справлятися самостійно.",
        host_link="https://www.instagram.com/psy_anastasiia_d/",
        poster=None, og="event-wishmap-2027",   # стара афіша з 6.12 — на сайті показуємо картку з актуальними групами
        q="Чого ви <em>насправді</em> хочете в новому році?",
        intro=["Цього разу не лише загадаємо бажання, а ще й складемо план, як його здійснити.",
               "Подаруйте собі 2,5 години про себе й свої мрії, щоб увійти в 2027-й із ясністю, а не з втомою."],
        benefits=[("🎄", "Тепла новорічна атмосфера", "Свічки, чай і смаколики."),
                  ("🧭", "Психологічні практики", "Щоб відрізнити свої бажання від чужих очікувань."),
                  ("🃏", "Метафоричні асоціативні карти", "Через образи легше побачити головне."),
                  ("✂️", "Усе для колажу", "Журнали, картинки, клей. Нічого не треба брати."),
                  ("🗺", "Ваша карта бажань на 2027", "Заберете її додому."),
                  ("📝", "Перші кроки", "Щоб мрія стала планом.")],
        ticks=["Веде психолог", "Художні навички не потрібні", "Матеріали включено"],
        themes=None,
        cta="Подаруйте собі 2,5 години про себе",
    ),
    "piznannia": dict(
        pay="https://ibanoplata.com/iban-qr/5206f45e35c54daeb10e9b71d437f0d6",
        title="Пізнання себе", title_html="Пізнання <em>себе</em>", short="Арт-терапія",
        kind="Арт-терапевтичні зустрічі", color="#4A5F8A", emoji="🎨",
        tagline="Чого ти насправді хочеш?",
        sub="Зупинитися, прислухатися до себе і розплутати те, що всередині",
        lead="Через фарби, образи й розмову краще зрозуміти, що ви відчуваєте і що вам насправді важливо. Без оцінок і правильних відповідей.",
        schedule="Пʼятниці, раз на 2 тижні", time="18:30–20:00", start="Старт 11 грудня",
        dates=[("2026-12-11", "18:30", "20:00"), ("2026-12-25", "18:30", "20:00")],
        price="800 грн", price_note="за зустріч", seats=8, seats_word="місць",
        host="Анастасія Курило", host_role="психологиня-консультантка", host_photo="../assets/img/host-kurylo.webp",
        host_bio="Створює простір без оцінок, де через фарби, образи й розмову можна краще почути себе.",
        poster="event-piznannia",
        q="Простір, де можна <em>почути</em> себе",
        intro=["Зупинитися, прислухатися до себе і краще зрозуміти, що ви відчуваєте, чого хочете і що вам насправді важливо.",
               "Для дорослих. Відкрита група: можна прийти на будь-яку зустріч. Художні навички не потрібні."],
        benefits=[("🎨", "Малюнок, фарби та творчі практики", "Коли словами сказати складно, говорять кольори."),
                  ("🃏", "Метафоричні асоціативні карти", "Образи, які ведуть до важливого."),
                  ("💬", "Розмова в колі, де вас чують", "Без оцінок і правильних відповідей."),
                  ("🪞", "Нові відкриття про себе", "Що відчуваєте, чого хочете, що важливо."),
                  ("🖼", "Власний твір", "Заберете його з собою."),
                  ("☕️", "Чай, затишок і мʼякі крісла", "Атмосфера, в якій легко видихнути.")],
        ticks=["Для дорослих", "Можна без досвіду", "Можна прийти на будь-яку зустріч"],
        themes=None,
        cta="Знайдіть 1,5 години для себе",
    ),
    "kino": dict(
        pay="https://ibanoplata.com/iban-qr/0c8be0487a284dbaabf362f79e6df30d",
        title="Кіно про мене", title_html="Кіно <em>про мене</em>", short="Арт-терапія + кіно",
        kind="Арттерапевтична група", color="#8A5A2B", emoji="🎞",
        tagline="Фільм, у якому ти впізнаєш себе",
        sub="Пізнавайте себе через кіно й творчість у теплому колі",
        lead="Дивимося короткі фільми, у яких легко впізнати себе, говоримо в колі й перетворюємо відчуття на творчість.",
        schedule="Суботи, раз на 2 тижні", time="14:00–16:00", start="Старт 12 грудня",
        dates=[("2026-12-12", "14:00", "16:00"), ("2026-12-26", "14:00", "16:00")],
        price="700 грн", price_note="за зустріч", seats=8, seats_word="місць",
        host="Олександра Байлова", host_role="психологиня та арт-терапевтка", host_photo="../assets/img/host-bailova.webp",
        host_bio="Поєднує кіно, розмову в колі й творчі практики, щоб кожна учасниця могла побачити себе по-новому.",
        poster="event-kino",
        q="Фільм, у якому ви <em>впізнаєте</em> себе",
        intro=["Іноді чужа історія на екрані допомагає побачити свою. Короткі фільми, розмова в колі й творчі практики допомагають зрозуміти, що відбувається всередині.",
               "Відкрита група: можна прийти на одну зустріч. Художні навички не потрібні."],
        benefits=[("🎞", "Короткі фільми", "Історії, у яких легко впізнати себе."),
                  ("💬", "Розмова в колі", "Та коментарі психологині."),
                  ("🖌", "Малюнок, фарби та флюїд-арт", "Коли словами сказати складно."),
                  ("🧸", "Ліплення з пластиліну", "Спокійна тілесна практика."),
                  ("🃏", "Метафоричні асоціативні карти", "Образи, які ведуть до важливого."),
                  ("💡", "Інсайти та власний витвір", "Те, що ви заберете з собою.")],
        ticks=["Можна на одну зустріч", "Художні навички не потрібні", "Веде арт-терапевтка"],
        themes=[("🔋", "Коли ресурс на нулі"), ("🧭", "У пошуках себе"), ("🌷", "Мені можна бути собою"),
                ("🛡", "Мої межі та моє «ні»"), ("🚪", "Крок у невідоме")],
        cta="Знайдіть себе в історії на екрані",
    ),
    "moi-opory": dict(
        pay="https://ibanoplata.com/iban-qr/52da6913d2094b4989ab07894b1ea0c1",
        title="Мої опори", title_html="Мої <em>опори</em>", short="Ресурсна зустріч",
        kind="Ресурсна зустріч з психологинею", color="#5B7A4A", emoji="🌿",
        tagline="Що тримає тебе в часи змін?",
        sub="Про цінності, джерела підтримки й ресурс у часи змін",
        lead="Що тримає вас, коли все навколо змінюється? Зустріч про дослідження власних цінностей, джерел підтримки та ресурсу.",
        schedule="Неділя, 13 грудня", time="13:00", start="Одна зустріч",
        dates=[("2026-12-13", "13:00", None)],
        price="800 грн", price_note="участь", seats=8, seats_word="місць",
        host="Яна Турчанінова", host_role="психологиня, психотерапевтка", host_photo="../assets/img/host-turchaninova.webp",
        host_bio="Гештальт-підхід. Працює з темами стосунків, тривожності, особистих меж і внутрішньої опори. Поруч із нею можна трохи розслабитися та видихнути.",
        poster="event-opory",
        q="Що тримає вас, коли <em>все змінюється</em>?",
        intro=["Зустріч про дослідження власних цінностей, джерел підтримки та ресурсу в часи змін.",
               "Подаруйте собі час, щоб знайти, на що спертися, коли важко."],
        benefits=[("🧭", "Що таке опори", "І чому вони такі важливі."),
                  ("🔍", "Опори, яких ми не помічаємо", "Знайдемо їх там, де зазвичай не дивимось."),
                  ("🌿", "Нові джерела ресурсу", "Де ще можна взяти підтримку."),
                  ("🤲", "Привласнити свої опори", "Ті, що вже є у вашому житті."),
                  ("💛", "Власні цінності", "Дослідимо, що для вас справді важливо."),
                  ("☕️", "Чай, затишок і тепле коло", "Атмосфера, в якій легко видихнути.")],
        ticks=["Веде психотерапевтка", "Одна зустріч", "Тепле коло"],
        themes=None,
        cta="Знайдіть, на що спертися, коли важко",
    ),
    "pidsumky": dict(
        pay="https://ibanoplata.com/iban-qr/cd455b80f9b44badbe03864c7598c242",
        title="Підсумки року", title_html="Підсумки <em>року</em>", short="Івент з психологом",
        kind="Івент з психологом", color="#B8845A", emoji="✨",
        tagline="Завершити рік з вдячністю",
        sub="Озирнутися, відпустити і взяти з собою найважливіше",
        lead="Остання зустріч року в «Метаморфозі»: спокійно підбити підсумки, помітити свої досягнення і відпустити те, що не хочеться нести в новий рік.",
        schedule="Неділя, 27 грудня", time="13:00", start="Остання зустріч року",
        dates=[("2026-12-27", "13:00", None)],
        price=None, price_note=None, seats=8, seats_word="місць",
        host=None, host_role=None, host_photo=None, host_bio=None,
        poster=None,
        q="Яким був <em>ваш</em> рік?",
        intro=["Рік був насиченим. Перш ніж бігти далі, варто зупинитися і чесно подивитися, що вдалося, чого навчилися і що хочеться змінити.",
               "Зустріч веде психолог. Деталі й вартість підкажемо під час запису."],
        benefits=[("📒", "Чесний погляд на рік", "Що вдалося, що навчило, що важливо."),
                  ("🏆", "Помітити свої перемоги", "Навіть ті, які здавалися дрібницями."),
                  ("🍃", "Відпустити зайве", "Те, що не хочеться нести в новий рік."),
                  ("🧭", "Орієнтири на 2027", "З чим і куди рухатися далі."),
                  ("💬", "Тепле коло", "Підтримка людей поруч."),
                  ("☕️", "Святкова атмосфера", "Чай, смаколики й затишок.")],
        ticks=["Веде психолог", "Камерна група", "Остання зустріч року"],
        themes=None,
        cta="Завершіть рік з ясністю",
    ),
}
# на сайті зараз лише «Карта бажань»; інші події лишаються в даних, щоб легко повернути
ORDER = ["karta-bazhan"]
REMOVED = ["rivnovaha", "piznannia", "kino", "moi-opory", "pidsumky"]  # старі адреси ведуть на календар

# 4-й елемент дати → e["dopts"][ключ]; далі всюди дати — (ключ, початок, кінець)
for _e in EVENTS.values():
    _e["dopts"] = {t[0]: t[3] for t in _e["dates"] if len(t) > 3}
    _e["dates"] = [tuple(t[:3]) for t in _e["dates"]]

# ---------------------------------------------------------------- ХЕЛПЕРИ
DOW = ["пн", "вт", "ср", "чт", "пт", "сб", "нд"]
DOW_FULL = ["Понеділок", "Вівторок", "Середа", "Четвер", "Пʼятниця", "Субота", "Неділя"]
MON = ["", "січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"]
E = html.escape
_ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "siteandbot", "assets")


def ver(name):
    """Версія файлу за вмістом: змінився файл — змінилась адреса, телефон не візьме стару копію з памʼяті."""
    with open(os.path.join(_ASSETS, name), "rb") as f:
        return hashlib.md5(f.read()).hexdigest()[:10]


def D(iso):
    return dt.date.fromisoformat(iso.split("@")[0])


def dd(iso):
    x = D(iso); return f"{x.day}.{x.month:02d}"


def tspan(s, e):
    return f"{s}–{e}" if e else s


def seats_text(ev):
    # кількість місць на сайті не показуємо (вона є лише в адмінці)
    return "Місць небагато"


def js_events():
    out = {}
    for k in ORDER:
        e = EVENTS[k]
        out[k] = dict(title=e["title"], kind=e["kind"], host=e["host"] or "", price=e["price"] or "", pay=e.get("pay") or "",
                      seatsText="Камерна група",
                      dates=[dict(date=d, time=tspan(s, en), end=en, full=d in e.get("full", []), last=d in e.get("last", []),
                                  new=d in e.get("new_groups", []), **e["dopts"].get(d, {})) for d, s, en in e["dates"]])
    return json.dumps(out, ensure_ascii=False)


def head(title, desc, og_img, prefix):
    return f"""<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="only light">
<meta name="supported-color-schemes" content="light">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
{f'<meta property="og:image" content="{prefix}assets/img/{og_img}.webp">' if og_img else ''}
<meta name="theme-color" content="#23402F">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&family=Jost:wght@300;400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}assets/events.css?v={ver("events.css")}">
<script async src="https://www.googletagmanager.com/gtag/js?id={GA}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag("js",new Date());gtag("config","{GA}");</script>
</head>
<body>
"""


def nav(active, cta_attr):
    return f"""<header class="nav"><div class="wrap">
  <a class="logo" href="../podii/"><small>психологічний простір</small>Метаморфоза</a>
  <nav class="nav-links">
    <a href="../podii/"{' aria-current="page"' if active == 'cal' else ''}>Календар</a>
    <a class="hide-m" href="{INSTAGRAM}" target="_blank" rel="noopener">Instagram</a>
  </nav>
  <a class="btn btn-red btn-sm" href="#" {cta_attr}>Записатися</a>
</div></header>
"""


def footer():
    links = "\n    ".join(f'<a href="../{k}/">{E(EVENTS[k]["title"])}</a>' for k in ORDER)
    return f"""<footer><div class="wrap">
  <div><a class="logo" href="../podii/"><small>психологічний простір</small>Метаморфоза</a></div>
  <nav>
    <a href="../podii/">Календар</a>
    {links}
  </nav>
  <div class="addr">{ADDR}, {METRO} · <a href="{MAP}" target="_blank" rel="noopener">мапа</a><br><a href="{INSTAGRAM}" target="_blank" rel="noopener">@metamorphosis_space_kyiv</a></div>
</div></footer>
"""


def modal(multi, page=""):
    sel = ""
    if multi:
        opts = "".join(f'<option value="{k}">{E(EVENTS[k]["title"])}</option>' for k in ORDER)
        sel = f'<div class="ev-wrap"><label class="fl" for="reg-ev">Подія</label><select id="reg-ev">{opts}</select></div>'
    return f"""<div class="modal" id="reg" role="dialog" aria-modal="true" aria-labelledby="reg-h">
 <div class="sheet">
  <button class="x" type="button" aria-label="Закрити">×</button>
  <form novalidate>
   <div class="ev"></div><h3 id="reg-h"></h3><div class="meta"></div>
   {sel}
   <label class="fl">Дата</label><div class="pick"></div>
   <p class="full-note" hidden></p>
   <label class="fl" for="reg-name">Ваше імʼя</label>
   <input id="reg-name" autocomplete="given-name" placeholder="Як до вас звертатися" required>
   <label class="fl" for="reg-contact">Телефон або Telegram</label>
   <input id="reg-contact" autocomplete="tel" inputmode="text" placeholder="+380… або @нік" required>
   <label class="fl" for="reg-note">Коментар <span style="text-transform:none;color:var(--light)">(необовʼязково)</span></label>
   <input id="reg-note" placeholder="Питання чи побажання">
   <div class="hp" aria-hidden="true"><input tabindex="-1" autocomplete="off" name="website"></div>
   <a class="btn btn-red btn-block paygo" href="#" target="_blank" rel="noopener" data-mode="pay">Забронювати місце</a>
   <p class="pay-hint"></p>
   <div class="msg-err" hidden></div>
   <button class="btn btn-line btn-block callgo" type="button" data-mode="call">Спершу зв'яжіться зі мною (без оплати)</button>
   <p class="call-hint">Адміністратор напише вам, відповість на питання й підтвердить запис</p>
   <p class="fine">Натискаючи кнопку, ви погоджуєтесь на обробку даних для звʼязку щодо запису.</p>
  </form>
  <div class="ok step-pay" hidden>
   <div class="big">💳</div>
   <h3>Залишився один крок</h3>
   <p class="when"></p>
   <p class="pay-msg"></p>
   <a class="btn btn-red btn-block paybtn" href="#" target="_blank" rel="noopener">Відкрити сторінку оплати</a>
   <button class="btn btn-line btn-block paidbtn" type="button">Я оплатив(ла)</button>
   <p class="paynote">Оплата за реквізитами (IBAN) відкривається в новій вкладці. Після оплати поверніться сюди й натисніть «Я оплатив(ла)».</p>
  </div>
  <div class="ok step-done" hidden>
   <div class="big">🤍</div>
   <h3 class="done-h">Щиро дякуємо!</h3>
   <p class="done-sub">Ваше місце заброньовано</p>
   <div class="ticket">
    <div class="t-ev"></div>
    <div class="t-row"><i>📅</i><span class="t-when"></span></div>
    <div class="t-row"><i>📍</i><span>Психологічний простір «Метаморфоза»<br>{ADDR} ({METRO}) · <a href="{MAP}" target="_blank" rel="noopener">мапа</a></span></div>
   </div>
   <p class="done-note"></p>
   <p class="bye">До зустрічі! 🌿</p>
   <div class="contacts">
    <small>Якщо щось зміниться або є питання:</small>
    <a href="{INSTAGRAM}" target="_blank" rel="noopener">📸 Instagram @metamorphosis_space_kyiv</a>
    <a href="{TELEGRAM}" target="_blank" rel="noopener">✈️ Telegram {TELEGRAM_NICK}</a>
   </div>
   <a class="gcal" href="#" target="_blank" rel="noopener">📅 Додати в Google Календар</a><br>
   <button class="btn btn-line" type="button" data-close>Готово</button>
  </div>
 </div>
</div>
<script>window.EVENTS={js_events()};window.PAGE="{page}";</script>
<script src="../assets/events.js?v={ver("events.js")}" defer></script>
"""


def poster_block(e, slug, eager=True):
    attrs = 'fetchpriority="high"' if eager else 'loading="lazy"'
    if e["poster"]:
        return f"""<div class="poster"><img src="../assets/img/{e['poster']}-720.webp" width="720" height="900" {attrs} alt="Афіша: {E(e['title'])} у просторі «Метаморфоза»"></div>"""
    ds = "".join(f'<div{" class=sold" if d in e.get("full", []) else ""}><b>{dd(d)}</b><span>{DOW[D(d).weekday()]} · {s}</span></div>' for d, s, en in e["dates"])
    extra = [h["name"] for h in e.get("hosts_extra", [])]
    host = (f"<br>ведучі — {E(', '.join([e['host']] + extra))}" if extra else f"<br>ведуча — {E(e['host'])},<br>{E(e['host_role'])}") if e["host"] else "<br>веде психолог"
    return f"""<div class="poster"><div class="pcard">
  <div class="k">{E(e['tagline'])}</div><div class="t">{E(e['title'])}</div>
  <div class="s">{E(e['sub'])}</div>
  <div class="h">{E(e['kind'])}{host}</div>
  <div class="d">{ds}</div>
 </div><div class="seal"><span>запис</span><b>✦</b><span>відкрито</span></div></div>"""


# ---------------------------------------------------------------- СТОРІНКА ПОДІЇ
def event_page(slug):
    e = EVENTS[slug]
    first = e["dates"][0][0]
    price = e["price"] or ""
    desc = f"{e['title']} — {e['kind'].lower()} у просторі «Метаморфоза». {e['schedule']}, {e['time']}.{' ' + e['price'] + '.' if e['price'] else ''} Камерна група. {METRO}."
    facts = [f"📅 {e['schedule']}", f"🕒 {e['time']}", f"🌱 {e['start']}", f"📍 {METRO}"]
    date_cards = "\n".join(
        f"""  <div class="date" data-date="{d}"><b>{dd(d)}</b><span><strong>{DOW_FULL[D(d).weekday()]}{' · <i class="newg">нова група</i>' if d in e.get("new_groups", []) else ''}</strong>{tspan(s, en)}{(' · ' + ' · '.join(x for x in [e["dopts"][d].get("host"), e["dopts"][d].get("price")] if x)) if d in e["dopts"] else ''}<em class="dseat" data-seats="{slug}" data-sdate="{d}"></em></span><a class="btn btn-red btn-sm" href="#" data-reg="{slug}" data-date="{d}">Записатися</a></div>"""
        for d, s, en in e["dates"])
    benefits = "\n".join(f'    <div class="card"><div class="i">{i}</div><b>{E(t)}</b><p>{E(p)}</p></div>' for i, t, p in e["benefits"])
    ticks = "".join(f"<span>{E(t)}</span>" for t in e["ticks"])
    themes = ""
    if e["themes"]:
        th = "".join(f"<div><i>{i}</i>{E(t)}</div>" for i, t in e["themes"])
        themes = f"""<section class="sec"><div class="wrap">
  <div class="label">Теми зустрічей</div><h2 class="t">Про що <em>говоритимемо</em></h2>
  <div class="themes">{th}</div>
</div></section>
"""
    host = ""
    if e["host"]:
        ph = (f'<img class="ph" src="{e["host_photo"]}" width="220" height="260" loading="lazy" alt="{E(e["host"])}">' if e["host_photo"]
              else f'<div class="ph" aria-hidden="true">{"".join(w[0] for w in e["host"].split())}</div>')
        link = f'<a href="{e["host_link"]}" target="_blank" rel="noopener">Більше про ведучу →</a>' if e.get("host_link") else ""
        host = f"""<section class="sec host"><div class="wrap">
  {ph}
  <div><div class="label">Ведуча</div><h2>{E(e['host'])}</h2><div class="role">{E(e['host_role'])}</div>
  <p>{E(e['host_bio'])}</p>{link}</div>
</div></section>
"""
        for h in e.get("hosts_extra", []):
            host += f"""<section class="sec host"><div class="wrap">
  <img class="ph" src="{h['photo']}" width="220" height="260" loading="lazy" alt="{E(h['name'])}">
  <div><div class="label">Ведуча</div><h2>{E(h['name'])}</h2><div class="role">{E(h['role'])}</div>
  <p>{E(h['bio'])}</p></div>
</div></section>
"""
    price_html = f'<div class="price">{E(price)}<small>{E(e["price_note"] or "уточнимо під час запису")}</small></div>' if price else ""
    intro = "".join(f"<p>{E(p)}</p>" for p in e["intro"])
    return head(f"{e['title']} — Метаморфоза", desc, e["poster"] or e.get("og"), "../") + nav("ev", f'data-reg="{slug}"') + f"""
<section class="hero"><div class="wrap">
 <div>
  <a class="crumb" href="../podii/">← Календар подій · грудень</a>
  <div class="kicker">психологічний простір «Метаморфоза» · {E(e['kind'].lower())}</div>
  <h1>{e['title_html']}</h1>
  <div class="sub">{E(e['sub'])}</div>
  <p class="lead">{E(e['lead'])}</p>
  <div class="facts">{''.join(f'<span>{E(f)}</span>' for f in facts)}</div>
  <div class="seats" id="book">🔥 <span><b data-seats="{slug}">Камерна група</b> <i>· місць небагато, поспішайте</i></span></div>
  <div class="buy">{price_html}<a class="btn btn-red" href="#" data-reg="{slug}">Забронювати місце</a></div>
  <p class="pre">💸 Бронювання за 1 хвилину: передоплата 50% онлайн, решта на зустрічі</p>
 </div>
 {poster_block(e, slug)}
</div></section>

<section class="dates"><div class="wrap">
  <h2>Найближчі дати</h2>
{date_cards}
</div></section>

<section class="sec"><div class="wrap intro">
  <div><div class="label">Про зустріч</div><p class="q">{e['q']}</p></div>
  <div>{intro}</div>
</div></section>

<section class="sec alt"><div class="wrap">
  <div class="label">Що на вас чекає</div><h2 class="t">Що ви <em>отримаєте</em></h2>
  <div class="grid3">
{benefits}
  </div>
  <div class="ticks">{ticks}</div>
</div></section>

{themes}{host}
<section class="sec final"><div class="wrap">
  <div class="label" style="justify-content:center">Запис відкрито</div>
  <h2 class="t">{E(e['cta'])}</h2>
  <p><span data-seats="{slug}">Камерна група</span>{' · ' + E(price) if price else ''} · {ADDR}, {METRO}</p>
  <a class="btn btn-red" href="#" data-reg="{slug}" data-date="{first}">Забронювати місце</a>
  <div class="where">Або напишіть у директ <a href="{INSTAGRAM}" target="_blank" rel="noopener">@metamorphosis_space_kyiv</a></div>
</div></section>

{footer()}
<div class="sticky"><div class="p">{E(price) if price else 'Запис відкрито'}<small data-seats="{slug}">{seats_text(e)}</small></div><a class="btn btn-red" href="#" data-reg="{slug}">Записатися</a></div>
{modal(False, slug)}</body>
</html>
"""


# ---------------------------------------------------------------- КАЛЕНДАР
def calendar_page():
    y, m = MONTH
    occ = []  # (date, time, end, slug)
    for k in ORDER:
        for d, s, en in EVENTS[k]["dates"]:
            occ.append((d, s, en, k))
    occ.sort()
    by_day = {}
    for o in occ:
        by_day.setdefault(o[0].split("@")[0], []).append(o)

    cells = "".join(f'<div class="dow">{x}</div>' for x in DOW)
    for week in calendar.Calendar(0).monthdatescalendar(y, m):
        for day in week:
            iso = day.isoformat()
            cls = ["c"]
            if day.month != m: cls.append("out")
            if iso in by_day: cls.append("has")
            if iso in HOLIDAYS: cls.append("hol")
            inner = f'<span class="n">{day.day}</span>'
            if day.month == m:
                for d, s, en, k in by_day.get(iso, []):
                    inner += f'<a class="chip" style="--ec:{EVENTS[k]["color"]}" href="../{k}/">{E(EVENTS[k]["title"])}<em>{s}</em></a>'
                if iso in HOLIDAYS: inner += "<small>святкові вихідні</small>"
            cells += f'<div class="{" ".join(cls)}" data-day="{iso}">{inner}</div>'

    rows = ""
    for d, s, en, k in occ:
        e = EVENTS[k]; wd = DOW_FULL[D(d).weekday()]
        rows += f"""  <div class="row" data-date="{d}" data-reg="" data-title="{E(e['title'])}" data-when="{wd}, {tspan(s, en)}" style="--ec:{e['color']}">
    <div class="d">{dd(d)}</div><div class="w"><b>{wd}</b>{tspan(s, en)}</div>
    <div class="ti"><a href="../{k}/"><span class="bar"></span>{E(e['title'])}</a><small>{'<b class="newg">нова група</b> · ' if d in e.get("new_groups", []) else ''}{E(e['kind'])}{(' · ' + E(e['dopts'].get(d, {}).get('price') or e['price'])) if (e['dopts'].get(d, {}).get('price') or e['price']) else ''}{(' · веде ' + E(e['dopts'][d]['host'])) if e['dopts'].get(d, {}).get('host') else ''}</small></div>
    <div class="s">🔥 <span data-seats="{k}" data-sdate="{d}">{seats_text(e)}</span></div>
    <a class="btn btn-red btn-sm" href="#" data-reg="{k}" data-date="{d}">Записатися</a>
  </div>
"""
    rows = rows.replace(' data-reg=""', "")  # рядок не має бути кнопкою, кнопка — всередині
    # для «найближчої» події: потрібен slug на рядку
    for d, s, en, k in occ:
        rows = rows.replace(f'<div class="row" data-date="{d}" data-title="{E(EVENTS[k]["title"])}"',
                            f'<div class="row" data-date="{d}" data-slug="{k}" data-title="{E(EVENTS[k]["title"])}"', 1)

    progs = ""
    for k in ORDER:
        e = EVENTS[k]
        ds = ", ".join(dict.fromkeys(dd(d) for d, *_ in e["dates"]))
        progs += f"""  <a class="prog" href="../{k}/" style="--ec:{e['color']}"><div class="top"><small>{E(e['kind'])}</small><b>{E(e['title'])}</b></div>
    <div class="bd"><span>{E(e['sub'])}</span><span class="m">{ds} · {e['time']}</span><span>{E(e['price'] or 'Ціна в директі')} · 🔥 <span data-seats="{k}">{seats_text(e)}</span></span><span class="go">Детальніше →</span></div></a>
"""
    progs_block = (f"""<section class="sec alt"><div class="wrap">
  <div class="label">Програми</div><h2 class="t">Оберіть <em>свою</em> подію</h2>
  <div class="progs">
{progs}  </div>
</div></section>
""" if len(ORDER) > 1 else f"""<section class="sec alt"><div class="wrap final" style="text-align:center">
  <div class="label" style="justify-content:center">Детальніше</div><h2 class="t">Що буде на <em>зустрічі</em></h2>
  <p>Психологічні практики, метафоричні карти, колаж і ваша карта бажань, яку заберете додому.</p>
  <a class="btn btn-red" href="../{ORDER[0]}/">Програма й ведучі</a>
</div></section>
""")
    desc = "Створення карти бажань на 2027 у просторі «Метаморфоза»: 20 і 26 грудня о 12:00 і 16:00. Запис онлайн."
    return head("Карта бажань 2027 · грудень — Метаморфоза", desc, "event-wishmap-2027", "../") + nav("cal", 'data-reg=""') + f"""
<section class="hero"><div class="wrap">
 <div>
  <span class="crumb">Календар подій · грудень 2026</span>
  <div class="kicker">психологічний простір «Метаморфоза»</div>
  <h1>Створення <em>карти бажань</em> на 2027</h1>
  <div class="sub">Затишний кінець року разом</div>
  <p class="lead">Новорічна зустріч з психологом: зрозуміти, чого ви насправді хочете, і скласти план, як це здійснити. Оберіть групу і забронюйте місце за 30 секунд.</p>
  <div class="facts"><span>📅 20.12 · 12:00 і 16:00</span><span>✨ 26.12 · 12:00 і 16:00 — нові групи</span><span>📍 {ADDR} · {METRO}</span></div>
  <div class="next" id="next-box" hidden><b></b><span><strong></strong><em style="font-style:normal"></em></span><a class="btn btn-red btn-sm" href="#" data-reg="">Записатися</a></div>
 </div>
 {poster_block(EVENTS[ORDER[0]], ORDER[0]) if len(ORDER) == 1 else '<div class="poster"><img src="../assets/img/calendar-december-720.webp" width="720" height="900" fetchpriority="high" alt="Календар подій «Метаморфози»"></div>'}
</div></section>

<section class="sec"><div class="wrap">
  <div class="label">Розклад</div><h2 class="t">Грудень <em>2026</em></h2>
  <div class="month">{cells}</div>
  <div class="list">
{rows}  </div>
  <p class="hol-note">{E(HOLIDAY_NOTE)}</p>
</div></section>

{progs_block}
{footer()}
<div class="sticky"><div class="p">Запис відкрито<small>Місць небагато</small></div><a class="btn btn-red" href="#" data-reg="">Записатися</a></div>
{modal(True, "podii")}</body>
</html>
"""


def write(rel, text):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(text)
    print("✓", rel)


MAIN_SITE = "https://psy-centr-kyiv-morphosis.netlify.app"


def standalone(text):
    """Окремий сайт подій: календар на головній, абсолютні шляхи, заявки в бот основного сайту."""
    text = text.replace('"../podii/"', '"/"').replace('"../', '"/').replace("url('../", "url('/")
    cfg = ('window.MF_CFG={send:"%s/.netlify/functions/send",track:"%s/.netlify/functions/api?a=track",api:"%s/.netlify/functions/api",noCors:true,site:"podii"};'
           % (MAIN_SITE, MAIN_SITE, MAIN_SITE))
    text = text.replace("<script>window.EVENTS=", "<script>" + cfg + "window.EVENTS=")
    text = text.replace('<div class="addr">', f'<div class="addr"><a href="{MAIN_SITE}/" target="_blank" rel="noopener">Повний сайт центру ↗</a><br>')
    return text


if __name__ == "__main__":
    if "--standalone" in sys.argv:
        # python3 tools/build_events.py <папка> --standalone
        write("index.html", standalone(calendar_page()))
        for k in ORDER:
            write(f"{k}/index.html", standalone(event_page(k)))
    else:
        write("podii/index.html", calendar_page())
        for k in ORDER:
            write(f"{k}/index.html", event_page(k))
