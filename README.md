# RoomVacancy24

**Find • Rent • Stay.** Students rooms shodhtat, free bed post kartat, ani ekmekanna contact kartat.

React (Vite, Tailwind, MUI) + Express REST API + MySQL 8. Purna zalele ani baki modules: [ROADMAP.md](ROADMAP.md).

## 1. Lagech try kara (MySQL password nako)

```bash
npm run setup
npm run try        # http://localhost:5025
```

OTP code ani trial admin cha password (`TRIAL ADMIN`) terminal madhe disto. **Ha trial ahe:** band kela ki sagla data jato.

## 2. Swatachya MySQL var chalva

MySQL root ne login karun (`sudo mysql`, kinva phpMyAdmin chya SQL tab madhe) he chalva. Password badla:

```sql
CREATE DATABASE roomvacancy24 CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'roomvacancy24'@'localhost' IDENTIFIED BY 'TUMCHA_PASSWORD';
GRANT ALL PRIVILEGES ON roomvacancy24.* TO 'roomvacancy24'@'localhost';
```

```bash
cp server/.env.example server/.env   # DB_PASSWORD ani JWT_SECRET bhara
npm run migrate                      # tables banvto; parat chalavla tari data jat nahi
npm run admin                        # pahila admin banvto
npm run dev                          # http://localhost:5173
```

Admin panel: admin ne login kelyavar `/admin`. Navin room approval nanterach dakhvaychi asel tar **Settings** madhe te suru kara (survatila band ahe).

| Command | Kaam |
| --- | --- |
| `npm run dev` | API (5025) ani website (5173), code badalla ki reload |
| `npm run build && npm start` | Production build; sagla 5025 var |
| `npm test` | API tests, temporary MySQL var |
| `npm run migrate` | Navin database badal lagu karto |
| `npm run admin` | Admin account banvto |

## Structure

```
client/src/   pages, components, layouts, context, hooks, services (API calls), routes
  i18n/         words.txt: English, Marathi, Hindi vakye
  sw.js         app offline ughadnyasathi
server/
  routes/       konta URL kuthe jato ani konala parvangi ahe
  controllers/  request che kaam        models/      SQL queries
  middleware/   auth, validation, upload, rate limit, errors
  services/     email, sessions, matching, notifications, reminders, audit
  sockets/      live chat                utils/       validation rules, tokens
  schema.sql    31 tables + refresh_tokens           migrations/  tyanantarche badal
  tests/        API tests
legacy-v1/      adhicha SQLite app (tyacha data sahit)
```

`schema.sql` ekda lagu zalyavar badlu naka; `server/migrations/` madhe pudhcha number gheun navin file banva.

**Navin vakya:** code madhe English liha, mag `client/src/i18n/words.txt` madhe ek line joda: `English|Marathi|Hindi` (`{0}` mhanje badalnari kimmat). Student ne lihilelya majkurala `translate="no"` dya. Admin panel fakt English madhe ahe.

## API

Sagli uttare `{ success, data }` kinva `{ success: false, error: { message, field, code } }`.

- **Public:** `GET /api/site/home`, `GET /api/site/options`, `POST /api/site/contact`
- **Auth:** `POST /api/auth/` + `register`, `login`, `refresh`, `logout`, `send-otp`, `verify-email`, `verify-otp`, `forgot-password`, `reset-password`
- **Students:** `GET|PUT /api/students/profile`, `PUT .../profile/photo`, `PUT .../password`, `POST .../deactivate`, `DELETE .../account`, `GET .../:id`
- **Listings:** `GET|POST /api/listings`, `GET .../mine`, `GET|PUT|DELETE .../:id`, `PATCH .../:id/status`
- **Favorites:** `GET|POST /api/favorites`, `DELETE /api/favorites/:id`
- **Favorite lists ani compare:** `GET|POST /api/favorites/lists`, `PATCH /api/favorites/:id`, `GET /api/listings/recent`, `GET /api/listings/compare`
- **Expenses:** `/api/expenses` (kharch, vatni, settle)
- **Tools:** `/api/tools/budget`, `/api/tools/checklist`, `/api/tools/community`
- **Admin:** `/api/admin/*` (moderator / admin). Sagle routes: `server/routes/admin.js`
- **Roommates:** `GET|PUT /api/roommates/preferences`, `GET .../recommendations`, `GET|POST .../requests`, `PATCH .../requests/:id`
- **Visits:** `GET|POST /api/visits`, `PATCH /api/visits/:id` (`action`: accept, reject, suggest, accept_time, ask_visit, complete, select, unselect, cancel)
- **Chat:** `GET|POST /api/chat/conversations`, `GET /api/chat/:id/messages`, `POST /api/chat/messages`, `PATCH /api/chat/:id/read`, `GET /api/chat/images/:messageId`
- **Notifications:** `GET /api/notifications`, `GET .../summary`, `PATCH .../read-all`, `PATCH .../:id/read`, `DELETE .../:id`, `PUT .../settings`
- **Block:** `GET|POST /api/students/blocks`, `DELETE /api/students/blocks/:id`
- **Socket.IO events:** `message`, `read`, `typing`, `presence`, `notification`

Roommate match % kasa kadhla jato: `server/services/matching.js`. Doghanni dilelya uttaranvarunach score banto.

## Nehmichya adchani

| Message | Upay |
| --- | --- |
| `ER_ACCESS_DENIED_ERROR` | `server/.env` madhil DB_USER / DB_PASSWORD tapasa |
| `ECONNREFUSED` | MySQL chalu kara: `sudo systemctl start mysql` |
| `The database needs updating` | `npm run migrate` |
| OTP email yet nahi | SMTP bharla nasel tar code API chya terminal madhe disto |
| "Use my location" chalat nahi | HTTPS kinva localhost lagto; map var tap kara |

## Live karne

1. HTTPS domain, Node 20.12+ server ani MySQL 8 lagel. nginx ne port 5025 var proxy kara. Chat sathi WebSocket headers lagtat: `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";` ani `X-Forwarded-For`, `X-Forwarded-Proto`, `Host`.
2. `server/.env`: `NODE_ENV=production`, `CLIENT_URL=https://tumcha-domain`, navin `JWT_SECRET`, SMTP details. Yapaiki kahi nasel tar server suru hot nahi.
3. `npm run setup && npm run build && npm run migrate && npm start` (systemd kinva PM2 ne chalu theva).
4. Website ani API ekach domain var theva. Vercel var website vegli thevaychi asel tar `/api`, `/uploads` ani `/socket.io` API server kade rewrite kara.
5. Rojcha backup: `mysqldump --single-transaction roomvacancy24` ani `server/uploads/`, `server/private/` (chat photos, tapasnisathi alele documents) folders. `server/private/` kadhihi public karu naka.
6. API cha ekach process chalva. PM2 cluster sathi Socket.IO la Redis adapter lagel.
