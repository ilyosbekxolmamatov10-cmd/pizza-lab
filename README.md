# PIZZA LAB

Telegram ichida ishlaydigan pizza do‘koni: mijoz pizzani o‘zi yig‘adi, buyurtma beradi va pechdan eshigigacha kuzatadi. Do‘kon buyurtmalar, menyu va narxlarni admin panelda boshqaradi. To‘liq o‘zbek tilida.

- **Bot:** https://t.me/Pizza_Dokon_bot
- **Sayt:** https://pizza-lab-production.up.railway.app (menyu va pizza yig‘ish ochiq, buyurtma Telegram ichida beriladi)

![Bosh sahifa, yarim-yarim pizza yig‘ish, pechda pishish va buyurtmani kuzatish](docs/mini-app.jpg)

## Imkoniyatlar

**Mijoz uchun**

- Pizza konstruktori: xamir, sous, 8 xil masalliq va 3 hajm. Har bir yarmini alohida yig‘sa bo‘ladi, narx darhol ko‘rinadi.
- Savatga qo‘shilganda yig‘ilgan pizzaning o‘zi pechda pishadi. Fon musiqasi va ovozlar bor.
- Sevimli pizzalar, do‘stga havola yuborish, promo-kod, manzilni xaritadan tanlash.
- Buyurtma 5 bosqichda kuzatiladi, taxminiy vaqt ko‘rinadi, oxirida baho so‘raladi.

**Do‘kon uchun**

- Admin panel: buyurtmalar, menyu va narxlar, yetkazish hududlari, promo-kodlar, yangiliklar, statistika, xodimlar.
- Rollar: admin, operator, oshxona, kuryer.
- Bot xodimga yangi buyurtmani pizza surati bilan, mijozga esa har bir bosqichni yuboradi.
- To‘lov: naqd va karta (terminal). Click va Payme uchun kod tayyor, merchant rekvizitlari kiritilgach yoqiladi.

![Admin panel](docs/admin.jpg)

## Qanday qurilgan

| Qism | Texnologiya | Papka |
| --- | --- | --- |
| Mini App | React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Zustand | `apps/miniapp` |
| Admin panel | React 19, TypeScript, Leaflet | `apps/admin` |
| API | Fastify, PostgreSQL, Zod, sharp | `apps/api` |
| Bot | grammY | `apps/bot` |
| Umumiy kod | Tiplar, narx qoidalari, masalliqlarni joylash algoritmi | `packages/shared` |
| Baza va server | SQL migratsiyalar, Dockerfile, Railway | `infra`, `Dockerfile`, `.railway` |

- Telegram imzosi (`initData`, HMAC-SHA256) har bir so‘rovda serverda tekshiriladi.
- Narx, chegirma va masalliq mavjudligi serverda qayta hisoblanadi: mijoz yuborgan narxga ishonilmaydi.
- Rol va ruxsatlar serverda tekshiriladi. Sirlar kodda emas, faqat server muhitida turadi.

## Lokal ishga tushirish

Node.js 22.12+ kerak. PostgreSQL shart emas: `DATABASE_URL` bo‘sh bo‘lsa, PGlite ishlatiladi (`.data/pglite`).

```bash
npm install
cp .env.example .env   # .env allaqachon bo‘lsa, bu qadam kerak emas
npm run dev
```

- Mini App: http://localhost:5173
- Admin: http://localhost:5174/admin/ (chapda rol tanlanadi: admin, operator, oshxona, kuryer)

`DEV_AUTH=true` faqat `NODE_ENV=development` da ishlaydi. Production’da u yoqilgan bo‘lsa, server ishga tushmaydi.

## Telegram’da sinash (shu kompyuterdan)

1. Telegram’da @BotFather’ga `/newbot` yozing, nom va `_bot` bilan tugaydigan username bering. U sizga token beradi.
2. Terminalda:

```bash
npm run telegram
```

Birinchi marta token so‘raladi: u ekranda ko‘rinmaydi va faqat `.env` ga yoziladi. Keyin skript vaqtinchalik HTTPS manzil ochadi, server va botni yoqadi, menyu tugmasini o‘zi sozlaydi.

3. Ekranda chiqqan kodni botga yozing: `/admin 12345678`. Birinchi yozgan odam admin bo‘ladi, keyin kod ishlamaydi. Boshqa xodimlarni admin panelda qo‘shasiz.

- Oyna ochiq va kompyuter yoniq turganda ishlaydi. To‘xtatish: `Ctrl+C`.
- Manzil har yoqilganda yangilanadi: menyu tugmasi o‘zi to‘g‘rilanadi, lekin eski xabarlardagi tugmalar ochilmaydi.
- Buyurtmalar alohida bazada (`.data/telegram`), lokal ishlab chiqish bazasiga aralashmaydi. Jurnal: `.data/telegram.log`.
- `cloudflared` kerak: https://github.com/cloudflare/cloudflared/releases dan olib, `.data/bin/cloudflared` ga qo‘ying (yoki tizimga o‘rnating).

## Doimiy server: Railway

Manzil: https://pizza-lab-production.up.railway.app. Bitta xizmatda API, Mini App, admin panel va bot, yonida PostgreSQL. Tuzilishi `.railway/railway.ts` da, konteyner `Dockerfile` da.

| Buyruq | Nima qiladi |
| --- | --- |
| `npm run deploy` | Yangi versiyani joylaydi. Serverga toza nusxa ketadi, ichida sir uchrasa to‘xtaydi |
| `npm run railway:token` | Bot tokenini serverga o‘tkazadi yoki almashtiradi |
| `railway logs --service pizza-lab` | Server va bot jurnali |
| `railway config plan` / `apply` | `.railway/railway.ts` dagi o‘zgarishni ko‘rish / qo‘llash |

- Birinchi admin: `npm run railway:token` oxirida chiqqan kodni botga yozing (`/admin 12345678`).
- Ichki kalitni (`INTERNAL_API_KEY`) Railway o‘zi yaratgan, uni hech kim ko‘ra olmaydi.
- Serverdagi bot tokenini `npm run telegram` bilan bir paytda ishlatmang: bitta bot ikki joyda ishlay olmaydi. Lokal sinov uchun alohida bot oching.
- Click/Payme rekvizitlarini Railway’dagi `pizza-lab` xizmatining Variables bo‘limiga yozing.

## Boshqa serverda

1. `.env` da `NODE_ENV=production`, `DEV_AUTH=false`, `BOT_TOKEN`, `WEBAPP_URL` (ochiq HTTPS manzil) va `DATABASE_URL` ni to‘ldiring.
2. `ADMIN_TG_IDS` ga o‘z Telegram ID raqamingizni yozing.
3. `INTERNAL_API_KEY` ga `openssl rand -hex 32` natijasini yozing.
4. `docker build -t pizza-lab .` va `docker run --env-file .env -p 3000:3000 pizza-lab`, yoki Docker’siz:

```bash
npm run build
npm run start         # API va bot birga
```

Xabarnoma olish uchun har bir xodim botga `/start` yozishi kerak. Admin panel botda `/admin` buyrug‘i bilan ochiladi.

Bot ishga tushganda o‘z nomini API’ga o‘zi bildiradi. Shundan keyin “Do‘stga yuborish” havolasi botni ochadi: do‘sti pizza surati, tarkibi va narxini ko‘radi. Bot hali ishlamagan bo‘lsa, havola to‘g‘ridan-to‘g‘ri Mini App manziliga olib boradi.

## Production

- Migratsiyalar API ishga tushganda bajariladi (`npm run db:migrate` alohida ham bor).
- API oldida bitta HTTPS proksi (Caddy, nginx) tursin va `TRUST_PROXY=true` bo‘lsin. Proksi `X-Forwarded-For` ni qo‘shishi shart: shu sarlavha bilan kelgan so‘rovlarga `/internal/` yo‘llari yopiq.
- Bot API’ga proksisiz, to‘g‘ridan-to‘g‘ri ulansin (`API_URL`).
- Menyu narxlari, hududlar va kutish vaqti **namuna**. Ishga tushirishdan oldin admin panelda o‘zingiznikiga almashtiring.
- `apps/miniapp/public` papkasi serverda ham tursin: botdagi pizza suratlarini API shu qatlamlardan chizadi.

## Kutish vaqti, baho va musiqa

- Kutish vaqti: tayyorlash vaqti (Sozlamalar, hozir 25 daqiqa) va yo‘l vaqti (Hududlar, hozir 20 daqiqa) yig‘indisi. Buyurtma keyingi bosqichga o‘tganda qayta hisoblanadi. Kechiksangiz, buyurtmadagi “+10 daqiqa” tugmasini bosing: mijozga xabar boradi.
- Baho buyurtma topshirilgach so‘raladi. 3 va undan past baho admin va operatorga darhol yuboriladi. O‘rtacha baho bosh sahifada kamida 5 ta bahodan keyin chiqadi.
- Fon musiqasini Sozlamalar’da umuman o‘chirib qo‘yish mumkin. Mijoz o‘zi ham bir bosishda o‘chiradi, tanlovi eslab qolinadi.

## Click va Payme

Rekvizitlar `.env` ga to‘liq yozilib, `CLICK_ENABLED` yoki `PAYME_ENABLED` `true` qilinmaguncha bu usullar mijozga ko‘rinmaydi.

| Tizim | Kabinetga yoziladigan manzil |
| --- | --- |
| Click (Prepare va Complete) | `https://DOMEN/api/payments/click` |
| Payme (Merchant API), hisob maydoni `order_id` | `https://DOMEN/api/payments/payme` |

Buyurtma faqat imzosi tekshirilgan webhook’dan keyin “to‘langan” bo‘ladi. Pulni qaytarish merchant kabinetidan qilinadi.

## Suratlar, videolar va ovoz

Hammasi `apps/miniapp/public/` ichida. Suratlar Higgsfield’da yaratilgan. Haqiqiy pizzangiz boshqacha ko‘rinsa, o‘z suratingizni xuddi shu nom bilan qo‘ying.

| Joyi | Nima |
| --- | --- |
| `pizza/dough-<xamir>.webp` | Bo‘sh xamir, tepadan, shaffof fon |
| `pizza/sauce-<sous>.webp`, `cheese-<sous>.webp` | Sous qatlami va shu sous ustidagi erigan pishloq |
| `pizza/rim-cheese_crust.webp` | Sous ustida turadigan pishloqli chet |
| `toppings/<kalit>.webp` | Masalliq: bitta kvadrat rasm yoki yonma-yon bir nechta kvadrat ko‘rinish |
| `toppings/card/<kalit>.webp` | Konstruktor kartasidagi surat |
| `media/products/<kalit>.webp` | Ichimlik va souslar |
| `media/scene-<home/table/oven>.mp4` va `.webp` | Jonli fonlar va ularning surat nusxasi |
| `media/scene-fire.mp4` va `.webp` | Savatga qo‘shganda pizza pishadigan pech |
| `media/steam-<1..4>.webp` | Pizza ustidagi bug‘ |
| `sound/music.mp3` | Fon musiqasi. O‘zingiznikini shu nom bilan qo‘ying, u aylanib chalinadi |
| `sound/` dagi qolganlari | Tushish, olish, uchish, pishish, tayyor bo‘lish va buyurtma ovozlari |

- `pizza/sm/` va `toppings/sm/` da ro‘yxatlar uchun kichik nusxalar turadi. Suratni almashtirsangiz, ikkalasini ham almashtiring.
- `pizza/` dagi hamma qatlamning markazi va o‘lchami bir xil bo‘lishi shart: kvadratning o‘rtasi pizza markazi, pizza diametri kvadratning 97 foizi.
- Admin panelda qo‘shilgan yangi masalliq uchun `toppings/<slug>.webp` ni qo‘ysangiz, u avtomatik chiqadi. Surat bo‘lmasa, oddiy rangli bo‘lak ko‘rinadi.
- Kuchsiz telefonda, trafik tejash yoki harakatni kamaytirish yoqilganda video o‘rniga surat chiqadi.
- Bot `/start` dagi surat: `apps/bot/assets/welcome.jpg`.
- Fayllarni almashtirgach `npm run build` ni qayta bajaring. Mijozda eski surat bir kungacha qolishi mumkin.

## Tekshirish

```bash
npm test
npm run typecheck
TEST_DATABASE_URL=postgres://… npm test   # API testlarini haqiqiy PostgreSQL'da ham yurgizadi
```
