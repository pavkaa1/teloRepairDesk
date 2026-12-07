# Testimine ja tegelik valideerimine

## Kontrollid, mis said siin tehtud

Töötluskeskkond: Node v22.16.0, npm 10.9.2, globaalne TypeScript parser. 7.12.2026.

| Kontroll | Tulemus |
|---|---|
| crypto/config test: scrypt, salt, õige/vale parool, unknown account | PASS |
| crypto/config test: random opaque token, hash, bearer validation | PASS |
| crypto/config test: DB disabled, TLS requirement, CORS origins | PASS |
| domain test: integer cents parsing, invalid formats | PASS |
| domain test: dashboard totals, payment status | PASS |
| domain test: customer grouping | PASS |
| API JavaScript syntax `node --check` | PASS |
| TypeScript/TSX parser syntax | PASS (mitte täielik typecheck) |
| Tailwind stylesheet smoke compile | PASS kohaliku Tailwind 4.1.10 kompilaatoriga; mitte manifesti 4.3.5 täis-build |
| npm registry connectivity | BLOCKED: EAI_AGAIN registry.npmjs.org |
| npm install, lockfile, dependency audit | NOT RUN |
| full `tsc --noEmit` / Vite/Tailwind production build | NOT RUN |
| Fastify HTTP inject tests | NOT RUN (dependencies puuduvad) |
| PostgreSQL migration / integration tests | NOT RUN (DB puudub tahtlikult) |
| Browser visual/a11y/e2e, iOS, Android, native PDF/share | NOT RUN |
| Independent security review / penetration testing | NOT RUN |

Seetõttu ei saa kinnitada, et kõik välised dependency'd on omavahel korrektsed, build töötab igas seadmes või turvaauke pole. Käesolev lähtekood on prototüüp, mitte valideeritud tooterelease.

## Korratavad testid

Ilma npm installita saab käivitada sõltumatud unit-testid projekti juurkaustas:

```sh
node --test apps/api/test/crypto.test.js apps/web/test/domain.test.mjs
```

Pärast dependency installi:

```sh
npm test
npm run build
npm audit
```

HTTP testid `apps/api/test/http.test.js` kasutavad Fastify inject'i, kontrollivad, et DB-ta health jääb 200, readiness ja andmekontod tagastavad 503 ning CORS ei luba võõraid origine. Testid ei vaja andmebaasi.

`apps/api/test/postgres.test.js` on vaikimisi skip. Aktiveerimiseks anna OS env'ina `TEST_DATABASE_URL` ainult spetsiaalse disposable ja migreeritud testandmebaasi URI; vajadusel `TEST_DB_TLS=require` ja `TEST_DB_CA_PEM`. Test loob juhusliku e-postiga kaks testkontot ja remondiandmed, EI kustuta DB-d pärast testi. Ära kunagi anna production URI-d. Käivita `npm run test -w @repairdesk/api`. Test katab tenant isolation'i, paid order delete, invalid price, stale revision, backup import, password change revoke ja logout. Testkontode aadressid on example.invalid.

## Manual acceptance: ilma DB-ta

1. `npm run dev`, ava Vite'i aadress. Dashboard nullidega, ühenduse teade ja kõik kaheksa nav vaadet nähtaval.
2. Vaheta ET/EN/RU; telefonivaates ava menüü, scroll, dialoog; kontrolli keyboard Tab ja Escape.
3. Ava uus tellimus ja account form: sisestusvormid avanevad, Save/Register/Login pole aktiveeritud, päringuid ei tehta andmete salvestamiseks.
4. Ava `/api/health`, `/api/ready`: 200 ja 503. Restart ei tekita kontot ega tellimust. Browser DevTools Application: ei ole rakenduse LocalStorage/SessionStorage/IndexedDB väärtusi ega auth cookiesid. Ära kasuta päris kliendiandmeid.

## Manual acceptance: disposable DB-ga

1. Migratsioon, readiness 200, kontrollitud signup enabled. Registreeri konto A, loo tellimus 150 €, muuda staatust, märgi 100 € makstud; dashboard received 100 €, outstanding 50 €.
2. Proovi vähendada hinda 90 €-ni või kustutada makstud order: server keelab. Mark paid → remaining 0. Stale revision kahe akna vahel → 409, värskenda.
3. Loo konto B; B ei näe A andmeid. Kasuta testis A order UUID B tokeniga → 404. Väljalogitud token → 401. Muuda parool; vana token ja vana parool ei tööta. Reload nõuab login'it.
4. Seaded, lubatud PNG/JPEG, PDF (ET/EN/RU, pikk tekst, mitu lehte), veebiprint. Keela SVG ja vigane Base64. Kontrolli unicode ja mobiili zoom/overflow.
5. Ekspordi JSON; import tühja töökoja order list'i; kontrolli summasid/numbrid ja uusi ID-sid. Import olemasolevasse order list'i keelatud. Vigane schema, duplicate numbers ja liiga suur fail keelatud.
6. Sulge DB ühendus: API ei tohiks teeselda edukat salvestust. Kontrolli timeout'e ja 503 veateateid; reconnect ja refresh.
7. Testi väikesel iPhone'il/Androidil ja desktop Chrome/Firefox/Safari, screen reader, klaviatuur. Native PDF/share/cache cleanup, API HTTPS/CORS, suspend/resume, back button, session expiry ja app signing vajavad päris seadmeteste.

## Tootmistestide täiendused

Lisa CI pipeline, browser e2e (nt Playwright), component accessibility testid, property-based input testid, DB pool/concurrency/load test, SAST/DAST/dependency review, API route authorization regression ja external penetration test. Need ei ole tehtud ega hostingule seadistatud.
