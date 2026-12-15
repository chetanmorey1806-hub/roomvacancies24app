# Room Vacancy 24

Students rooms ani roommate vacancies post kartat. Baki students register / login karun tya baghtat.

## Chalu kara

```bash
npm install     # pahilyanda
npm start       # http://localhost:5024
```

Node.js 24 kinva navin lagel. Phone var baghnyasathi phone ani computer ekach Wi-Fi var theva ani terminal madhil "Same Wi-Fi" address ugda.

| Command | Kaam |
| --- | --- |
| `npm run seed` | Demo vacancies taka (login: `demo@roomvacancy24.test` / `demo12345`) |
| `npm run seed -- --clear` | Demo vacancies kadha |
| `npm test` | API tests |

Server live karnya adhi demo account kadhun taka: tyacha password ithe lihilela ahe.

## Files

- `server.js`: API, login, photo upload
- `db.js`: SQLite tables
- `public/`: screens, CSS, icons
- `data/`: database ani photos (backup hyacha ghya)

## Live karnyasathi

`NODE_ENV=production npm start` HTTPS proxy (nginx) chya mage chalva. HTTPS shivay phone var "Use my location" ani "Install app" chalat nahi. `PORT` ani `DATA_DIR` environment variables ne badalta yetat.

Map sathi OpenStreetMap che free tiles vaparle ahet; khup users zale ki paid tile provider lagel.
