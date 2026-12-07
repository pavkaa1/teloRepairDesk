# RepairDesk — tehniline projektdokumentatsioon

## 1. Eesmärk ja ulatus

RepairDesk on töökoja sisemine remondihalduse SaaS-prototüüp. See asendab varasema üksiku HTML-i/Pythoni töölauarakenduse kihilise arhitektuuriga. Veebis ja native-kestas kasutatakse sama kasutajaliidest; ärireeglid ning autoriseerimine asuvad API-s ja andmebaasi piirangutes. Käesolev lähtekood ei sisalda eelneva rakenduse tegelikke kliendiandmeid ega automatiseeritud SQLite/HTML-andmete migratsiooni.

Ilma andmebaasita on API käivitatav, `/api/health` tagastab 200, `/api/ready` 503. Kasutajaliides näitab tühje vaateid ja ühenduse staatust. Kontode loomine, sisselogimine ja andmete muutmine ei toimu. Pole fallback'i, testkontot ega ajutist serverisisest andmehoidlat. Reacti state sisaldab ainult aktiivse vaate andmeid ja vormisisestusi. API päringute kiiruspiiraja hoiab protsessis üksnes lühiajalisi tehnilisi päringuloendureid.

## 2. Stack ja valikute põhjendus

| Kiht | Tehnoloogia | Põhjendus |
|---|---|---|
| UI | React 19 + TypeScript | Komponentide korduskasutus, tüübitud vaatemudelid, sama UI kõikidele seadmetele. |
| Build | Vite 8.4 + React plugin 6 | Kiire arendusserver, eraldiseisev staatiline production-build, dünaamilised importid. |
| Disain | Tailwind CSS 4.3 + Lucide | Korduskasutatavad semantilised disainitokenid, utility-klassid ja selged ikoonid. |
| Native | Capacitor 8.4 | Veebirakenduse pakendamine iOS-i ja Androidi; native failijagamine. Valisin küpse 8. haru (9 on uuem), et jääda Node 22 töövoogu. |
| API | Fastify 5, Node.js ESM | Selged HTTP marsruudid, skeemide valideerimine, body limit, kiiruspiirajad, CORS/Helmet. |
| Sisendi valideerimine | Zod 3 | Range serveripoolne tüüpide, väljade, summade, UUID-de, failide kontroll. |
| SQL adapter | node-postgres (`pg`) | Pool, parameetritega päringud, käsitsi läbipaistvad transaktsioonid. |
| Andmebaasi siht | PostgreSQL | Relatsioonilised piirangud, transaktsioonid, paralleelsete muudatuste kontroll. Ühendus ja instants pole kaasa pandud. |
| Paroolid | Node.js crypto scrypt | Mäluressursimahukas KDF ilma täiendava native Node sõltuvuseta; OWASP-i soovitatud scrypti parameetrid. |
| PDF | pdfmake 0.3 | Kliendipoolne PDF, Unicode (paketi Roboto VFS), ei nõua PDF-i saatmist serverisse. |
| Testid | Node test runner | Unit-testid, Fastify inject HTTP-testid ja valikuline päris PostgreSQL-i integratsioonitest. |

Sõltuvuste versioonivahemikud on manifestides. Lockfile'i ei ole genereeritud, sest npm registry ei olnud töötluskeskkonnas ligipääsetav. Genereeri see päris keskkonnas, kontrolli peer dependency'id ja commit'i koos source'iga enne väljalaset. Ülaltoodud valikuid ei tohi tõlgendada auditina.

## 3. Arhitektuur

```mermaid
flowchart LR
  W[Desktop / mobile browser] --> F[React + Vite UI]
  N[iOS / Android Capacitor] --> F
  F -->|HTTPS JSON API, bearer token| A[Fastify API]
  A --> V[Zod and authentication]
  V --> R[Routes and tenant-scoped SQL]
  R --> P[pg pool]
  P -. configured DATABASE_URL .-> D[(External PostgreSQL)]
  F --> X[User-initiated PDF / JSON export]
```

Arenduses proxib Vite `/api/*` päringud aadressile `127.0.0.1:3001`. Veebitootmises on soovitus serveerida frontend ja API sama HTTPS origin'i alt; API on eraldi protsess. Native-kestas puudub sama veebiorigin, seega antakse hiljem `VITE_API_BASE_URL` HTTPS origin ja API lubab konkreetse native origini CORS kaudu. Hostingu lahendus ei ole ette valitud.

## 4. Projektipuu ja failide vastutus

```text
repairdesk-pro/
├── package.json                  # npm workspaces, käivituse ja build'i skriptid
├── .gitignore                    # saladused, build ja genereeritud native projektid
├── README.md
├── docs/                         # arhitektuur, deployment, turve, testiaruanne
└── apps/
    ├── api/
    │   ├── package.json
    │   ├── db/001_initial.sql     # väline PostgreSQL schema, automaatselt ei käivitu
    │   ├── src/
    │   │   ├── server.js         # protsessi start, sulgemissignaalid
    │   │   ├── app.js            # Fastify pluginad, veavastus ja HTTP kaitsed
    │   │   ├── config.js         # env lugemine, TLS ja CORS kontroll
    │   │   ├── db.js             # nullable pg pool, query, transaction, readiness
    │   │   ├── migrate.js        # eraldi käivitatav migratsioon
    │   │   ├── errors.js         # kontrollitud API vead
    │   │   ├── crypto.js         # scrypt, sessioonimärgised, räsi
    │   │   ├── validation.js     # Zod sisendlepingud
    │   │   └── routes.js         # auth, workspace, tellimused, seaded, backup
    │   └── test/                 # crypto/config, HTTP, valikuline PostgreSQL
    └── web/
        ├── package.json
        ├── index.html
        ├── vite.config.ts        # dev proxy, Tailwind ja build'i CSP meta
        ├── tsconfig.json
        ├── capacitor.config.ts   # veebifailide native pakendamise konfiguratsioon
        ├── src/
        │   ├── main.tsx          # React root
        │   ├── App.tsx           # shell, vaated, vormid, seansi elutsükkel
        │   ├── ui.tsx            # disainisüsteemi primitiivid, native HTML dialog
        │   ├── styles.css        # Tailwind tokenid, presetid, safe areas, print
        │   ├── api.ts            # fetch wrapper, timeout, bearer, errors
        │   ├── types.ts          # vaate- ja API-lepingud
        │   ├── domain.js/.d.ts   # summad, statistika, klientide rühmitus
        │   ├── i18n.ts           # ET / EN / RU ja lokaalne rahavorming
        │   ├── export.ts         # PDF ning web/native failieksport
        │   └── vendor.d.ts       # pdfmake browser bundle'i kasutatav leping
        └── test/domain.test.mjs
```

## 5. Kasutajaliides ja disain

Valitud visuaalne suund: tööriista/dashboard'i, mitte turunduslanding'u kujundus. Tumesinine külgpaneel säilitab varasema RepairDeski identiteedi, sisu on heledal neutraalsel taustal; sinine on tegevusvärv, roheline/amber on tähendusliku staatuse jaoks. Puuduvad dekoratiivsed gradientkaardid, kaugfontide päringud ja animatsioonidest sõltuv navigeerimine.

Uurimisaluseks on shadcn/ui Dashboard Blocks, Tailwindi Vite integratsioon ja Capacitori platvormimuster. Ei ole kopeeritud tasulist templaati ega võetud shadcn komponentide koodi; loodud on samade üldiste admin-UI mustrite põhjal oma template'id/presetid: desktop sidebar + header, mobiili collapse-nav, Metric/Card/Badge/Field/Button/Modal/Empty, andmetabel ja mobiili kirjekaart, vormi- ja kviitungimall. CSS `@theme` defineerib brand-tasemed ja `@layer components` korduskasutatavad variandid. Ikoonid Lucide paketist.

Desktop: fikseeritud külgpaneel, sticky header, 4 KPI kaarti laial ekraanil, tabel laiadel ekraanidel. Telefon: avanev menüü, 2 KPI kaarti reas, tellimustest vertikaalsed kaardid, puutesihtmärgid vähemalt 44 CSS px enamiku tegevuste jaoks. Arvestatakse viewport safe area'd ja `prefers-reduced-motion` seadet. Sisenditel on label'id, nuppudel tekst või accessible label, native dialog toetab klaviatuurifookust. Täielik WCAG audit ei ole tehtud.

Vaade ja keel elavad aktiivse seansi mälus; URL-routerit, süvalinke ja offline service worker'it ei lisatud, et scaffold oleks lihtne ning ei salvestaks kliendiandmeid. Vaikimisi ET, keelevalikus EN/RU; sisestatud andmeid ei tõlgita. Rahasummad kuvatakse `Intl.NumberFormat` abil eurodes; summad on API-s täissentides.

## 6. Funktsionaalsus

| Vaade | Ühendusega | Ühenduseta |
|---|---|---|
| Ülevaade | tellimuste arv, ootel, töös, lõpetatud, remondiprogress, laekumised, võlg, lõpetatud tööde väärtus, viimased tellimused | tühi olek, nullid ei ole päris äriandmed |
| Tellimused | loomine, muutmine, otsing, staatusefilter, töö alustamine, lõpetamine, taasavamine, tasumata tellimuse kustutamine | loomise vormi saab vaadata, salvestus blokeeritud |
| Kliendid | tellimustest tuletatud kliendirühmad nime ja telefoni alusel, remondiajalugu | tühi olek |
| Kviitungid | ettevõtte info, logo, kliendi/tellimuse andmed, staatused, osaline/täielik makse; HTML eelvaade, PDF allalaadimine/jagamine, veebiprint | puudub tellimus, dokumenti ei genereerita |
| Maksed | kumulatiivse laekunud summa muutmine, täistasutuks märkimine, saldo ja staatus | tühi olek |
| Varukoopiad | JSON eksport, ainult tühja order-list'i import, explicit confirm; olemasolev konto ei muutu | blokeeritud |
| Seaded | ettevõtte nimi, registrikood, aadress, telefon, e-post, PNG/JPEG logo | vormi eelvaade; ei salvesta |
| Turvalisus | sisselogimine, konto loomine kui lubatud, väljalogimine, parooli muutmine (tühistab kõik seansid) | vormid avanevad, autentimine blokeeritud |

Klient on tuletatud tellimustest, mitte eraldi redigeeritav CRM-objekt. Telefoninumbreid ei normaliseerita rahvusvahelise E.164 standardini; samanimelised eri numbritega kliendid on eraldi. Tellimuse number on töökojapõhine ja ei taaskasutata kustutatud numbreid tavaloome käigus. ID on juhuslik UUID; revision suureneb iga muutusega. Maksete muutmine on hetkesumma parandamine (ka vähendamine on lubatud), mitte append-only raamatupidamisledger. Maksete ajalugu summade kaupa, makseteenus, arved/käibemaks, e-arved, ametlikud raamatupidamisdokumendid ja laohaldus ei ole osa prototüübist. Kviitung kuvab hetkeandmed; väljastatud PDF-i muutumatut snapshot'i server ei arhiveeri.

### Kontosüsteem ja töökojad

1. Registreerimiseks peab DB olema valmis ja operaator peab registreerimise lubama. E-posti aadress normaliseeritakse väiketähtedeks ja on unikaalne; parool 12–128 märki. Server räsib selle scryptiga.
2. Ühes transaktsioonis luuakse töökoja UUID, kasutaja UUID ja 8-tunnine seanss. Konto ei saa esitada ise valitud workspace ID-d ega role'i. Vaikimisi on kõik loodud kasutajad oma töökoja ainsad omanikud.
3. Login: server leiab e-posti kaudu kasutaja, võrdleb räsitud parooli konstantse aja võrdlusega, tundmatu konto puhul arvutab samuti KDF-i. Uue seansi jaoks kasutatakse 32 juhuslikku baiti. Server talletab SHA-256 tokeniräsi, mitte toorest märgist; frontend hoiab märgist ainult Reacti aktiivses mälus.
4. Iga kaitstud päring: `Authorization: Bearer <token>` → tokeniräsi → aegumata seanss → kasutaja → töökoja ID. SQL ei usalda kliendi määratud tenant ID-d. 401 puhul UI katkestab seansi. Reaalne konto aktiveerub pärast migratsiooni ja DB ühendust; registreerimine on eraldi ops-lüliti.
5. Log out tühistab käesoleva serveriseansi. Parooli muutmine eeldab vana parooli ja tühistab kõik selle konto seansid. Reload eemaldab kliendi märgise; serveri vastav kirje aegub tähtajaks, kui logout'i pole tehtud. Kliendipoolne timer tühjendab vaate 8 tunni järel; server on aegumise lõplik kontroll.

### Andmekiht

| Tabel | Põhiroll |
|---|---|
| `workspaces` | töökoja andmed, logo ja järgmine tellimuse number |
| `users` | e-post, parooliräsi, workspace FK |
| `sessions` | token hash, user FK, aegumine |
| `orders` | tenant FK, number, klient/seade/viga, sentides hind/makse, staatus, revision, ajad |
| `audit_events` | töökoja ja tegija FK, toimingu kood, siht-ID ja aeg; ei sisalda parooli ega kliendi nime |
| `schema_migrations` | migratsiooni id ja rakendamise aeg |

`db.js` ei loo pooli ilma `DATABASE_URL`-ita. `query` ja `transaction` keelduvad (503) ilma poolita. Pool luuakse protsessi stardil, tegelik ühendus on pg poolt vajadusel. `ready()` kontrollib migration id=1 olemasolu; ei ole täielik schema-integrity audit. Migratsioon on eraldi käsk ja advisory lock'iga kaitstud. Andmemuutuste transaktsioonid rollback'ivad vea korral. Paralleelse edit'i puhul kasutatakse `SELECT ... FOR UPDATE` ja revision'i; vale revision → 409, värskenda ja proovi uuesti. Töökoja rea lock järjestab tellimuse numbrite väljastamist ja importi. Makstud summa ei või ületada hinda, ega hind langeda alla laekunud summa; SQL CHECK on lisakaitse. Makstud tellimuse kustutamist takistab ka SQL trigger. Töökoja kustutamise automatiseeritud endpoint puudub; trigger tähendab, et haldaja vajab tasutud andmete elutsükliks eraldi retention/deletion protsessi.

### Failid ja varukoopia

Logo: UI aktsepteerib kuni 500 KB PNG/JPEG, API kontrollib kanoonilist Base64, lubatud MIME, baitide suurust ja signatuuri. Säilib DB tekstiväljana, SVG/HTML/remote URL ei ole lubatud. See ei ole täielik pildi dekodeerimine ega pilditurbe audit; production'is tuleks valideerida dimensioonid ja re-encode'ida. PDF luuakse ainult kasutaja nupuvajutusest, kasutades paketi kaasasolevat virtuaalset Roboto fonti, ilma väliste URL-ideta. Native puhul jagatakse PDF/JSON ajutise cache-faili kaudu ja proovitakse see pärast share'i kustutada; crash võib jätta OS cache'i jäägi. See ei ole rakenduse andmehoidla. Eksporditud dokumendid ja backup jäävad kasutaja valitud sihtkohta ning on krüpteerimata.

JSON backup `version:1` sisaldab `settings` ja `orders[]` (number, customer, phone, device, problem, priceCents, paidCents, status, createdAt). Ei sisalda paroole, sessioone, kasutaja ID-sid, tenant ID-d, auditeid ega vanu revision'e. Import valideerib kogu faili ja unikaalsed numbrid, kinnitatakse kasutaja poolt, üks transaktsioon, UUID-d genereeritakse uuesti ja revision alustab 1-st. Import tühja tellimuste nimekirja asendab ettevõtte seaded; ei ühenda ega kirjuta üle olemasolevaid tellimusi. Töökoja konto ei muutu. Järgmine tellimuse number ei vähene. Max 500 tellimust ja API body limit 6.5 MB. JSON on kasutajapoolne teisaldusvahend, mitte PostgreSQL disaster recovery.

## 7. HTTP API leping

Kõik teed algavad `/api`. Body: JSON; vastus: JSON, erandina 204. Kaitstud endpoint nõuab bearer tokenit. Sisendi lubatud väljad on rangelt kontrollitud (`validation.js`), tundmatud väljad lükatakse tagasi. Kõik koodid on stabiilsed masinloetavad stringid `{"error":"..."}`; saladusi ja SQL päringuid ei tagastata.

| Method & path | Auth | Body / tulemus |
|---|---|---|
| GET `/health` | ei | 200 `{status:"ok"}` |
| GET `/ready` | ei | 200/503 `{status,registrationEnabled}` |
| POST `/auth/register` | ei | `{email,password,company}` → 201 `{token,user,expiresIn}` |
| POST `/auth/login` | ei | `{email,password}` → 200 `{token,user,expiresIn}` |
| GET `/auth/me` | jah | `{user}` |
| POST `/auth/logout` | jah | 204 |
| POST `/auth/password` | jah | `{current,password}` → 204; kõik seansid kustutatud |
| GET `/orders` | jah | `{orders:Order[]}`, max 500, descending number |
| POST `/orders` | jah | `{customer,phone,device,problem,priceCents}` → 201 `{order}` |
| PATCH `/orders/:id` | jah | sama input + `revision` → `{order}` |
| PATCH `/orders/:id/status` | jah | `{status,revision}` → `{order}` |
| PATCH `/orders/:id/payment` | jah | `{paidCents,revision}` → `{order}` |
| DELETE `/orders/:id` | jah | `{revision}` → 204 (makstud ei tohi olla) |
| GET `/settings` | jah | `{settings}` |
| PUT `/settings` | jah | `{company,registration,address,phone,email,logo}` → `{settings}` |
| GET `/backup` | jah | `{version:1,settings,orders}` |
| POST `/backup/import` | jah | sama JSON, ainult tühja workspace order-list'i → `{imported}` |

Order status: `pending`, `in_progress`, `completed`. Order response: `id`, `number`, `customer`, `phone`, `device`, `problem`, `priceCents`, `paidCents`, `status`, `revision`, `createdAt`, `updatedAt`. Rahalimiit 100000000 senti (1 miljon eurot) ühe tellimuse kohta. User response: `id`, `email`, `workspaceId`, `company`. API ei tagasta paroole ega räsi. `/orders` is intentionally bounded; production growth requires server pagination plus aggregate endpoints.

Veaklassid: 400 `INVALID_INPUT`, 401 `INVALID_CREDENTIALS`/`UNAUTHENTICATED`, 403 `REGISTRATION_DISABLED`, 404 `NOT_FOUND` (ka võõras order), 409 `CONFLICT`/`PAID_ORDER`/`INVALID_AMOUNT`/`WORKSPACE_LIMIT`/`IMPORT_REQUIRES_EMPTY_WORKSPACE`/`REGISTRATION_UNAVAILABLE`, 429 `RATE_LIMITED`/`TRY_AGAIN`, 503 `DATABASE_UNAVAILABLE`, 500 `INTERNAL_ERROR`. 413 ja 415 võivad samuti kasutada `INVALID_INPUT`. Frontend tõlgib tavalised koodid ET/EN/RU; transportvead eraldi.

## 8. Allikad ja disainiuuring (kontrollitud 07.12.2026)

- Vite release support: https://vite.dev/releases
- Vite 8 + React plugin: https://vite.dev/blog/announcing-vite8 ja https://github.com/vitejs/vite-plugin-react/releases
- Tailwind/Vite: https://tailwindcss.com/docs/installation/using-vite
- Dashboard pattern: https://ui.shadcn.com/blocks/dashboard
- Capacitor 8: https://capacitorjs.com/docs/v8 ja https://capacitorjs.com/docs/v8/updating/8-0
- Capacitor file/share: https://capacitorjs.com/docs/v8/apis/filesystem ja https://capacitorjs.com/docs/v8/apis/share
- pg: https://node-postgres.com/features/queries ja https://node-postgres.com/features/ssl
- PDF: https://pdfmake.github.io/docs/0.3/getting-started/client-side/
- OWASP password/session/Node: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html , https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html , https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html

Need allikad on tehniliste valikute alus, mitte tõend, et loodud rakendus on testitud või standarditele sertifitseeritud.
