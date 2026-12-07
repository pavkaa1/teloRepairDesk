# Deployment, environment ja mobiil

See dokument on rakendusjuhend, mitte valmis hostingukonfiguratsioon. Projekt ei sisalda `.env` faile, teenusepakkuja kontosid, domeene, Docker/Compose'i, automaatset andmebaasi, pilveteenuse manifesti ega builditud native projekte. Konfiguratsioonide ja saladuste väärtused määrab operaator. Ära salvesta neid Git-i.

## 1. Arenduskeskkond ja kontroll

Kasuta hooldatud Node.js LTS-i (Node 22.12+; eelista viimast turvapaikadega LTS-i) ja npm-i. Käivita projekti juurkas:

```sh
npm install
npm test
npm run build
npm run dev
```

`npm install` genereerib puuduva package-lock.json-i. Pärast esimest edukat installi kontrolli versioone, commit'i lockfile ja kasuta CI-s `npm ci`. Tee `npm audit`, vaata üle ka dev-sõltuvuste riskid ja fikseeri vajadusel uuemad turvaversioonid. Ära kasuta pimesi `npm audit fix --force`.

Vaikimisi API kuulab 127.0.0.1:3001, Vite tavaliselt 127.0.0.1:5173. Vite dev-proxy kasutab porti 3001; kui muudad API dev-porti, kohanda ka `vite.config.ts` proxyt. Vaikeaadressid on ainult lokaalseks arenduseks. API käivitub ilma andmebaasita. Frontend kuvab ühenduse puudumist ja tühje vaateid; `/api/health` 200, `/api/ready` 503. See on oodatud, mitte viga.

## 2. Keskkonnamuutujate leping

API loeb OS-i env muutujaid ja olemasolu korral `apps/api/.env` (Node `--env-file-if-exists`). Frontend loeb Vite'i build-time env'i, sh vajadusel `apps/web/.env` või `.env.production`. Need failid tuleb luua endal; neid ei ole scaffoldis. Järgmised tabelid ei ole valmis env konfiguratsioon.

| API muutuja | Käitumine puudumisel | Millal ja kuidas täita |
|---|---|---|
| `DATABASE_URL` | DB adapter disabled | PostgreSQL ühendus-URI, ainult serveris. Lisa teenusepakkuja päris väärtus. Keelatud SSL URL query parameetrid: ssl, sslmode, sslcert, sslkey, sslrootcert, uselibpqcompat. TLS eraldi allpool. |
| `DB_TLS` | TLS väljas kohalikus dev'is | `require` kasutab sertifikaadi verifitseerimist; `disable` ainult isoleeritud kohalikuks dev'iks. Production + DB URL nõuab `require`. |
| `DB_CA_PEM` | süsteemi usaldusjuured | Vajadusel DB pakkuja usaldatud CA sertifikaat PEM-ina. Ära keela `rejectUnauthorized` kontrolli. |
| `ALLOW_REGISTRATION` | `false` | `true` lubab kontode loomise. Public signup alles pärast email verification/abuse-kaitse valmimist. |
| `NODE_ENV` | mitte-production | `production` tugevdab TLS ja CORS valideerimist ning aktiveerib API HSTS. |
| `HOST` | 127.0.0.1 | API bind aadress vastavalt valitud käituskeskkonnale; ava ainult vajalik võrk. |
| `PORT` | 3001 | API protsessi port. |
| `CORS_ORIGINS` | tühi loend | Komadega eraldatud täpsed origin'id, ilma lõpuslashita. Sama origini web proxy ei vaja kirjet. Native origini näited: `capacitor://localhost` ja `https://localhost`. Eraldi web origin lisa täpselt oma HTTPS väärtusena. |
| `TRUST_PROXY_CIDRS` | `false` | Ainult sinu kontrollitud proxy IP/CIDR loend; ära usalda kõiki võrke. |

| Frontend build-time muutuja | Käitumine puudumisel | Millal täita |
|---|---|---|
| `VITE_API_BASE_URL` | Web: `/api`, native: API_NOT_CONFIGURED | Eraldi API origin täieliku HTTPS URL-ina, ilma `/api` teeta. Vite lisab `/api` ise ja lubab origini CSP connect-src-s. |

**Turvareegel:** VITE_ prefiksiga muutujad on avalikud ja lähevad frontend bundle'isse. Ära pane sinna andmebaasi URL-i, paroole, private key'sid ega serveri secrets'eid. API aadress ei ole saladus. Muutuse järel ehita frontend uuesti ja sünkroniseeri native bundle.

## 3. PostgreSQL ühendamine (hiljem)

1. Vali ja loo enda PostgreSQL teenus (soovitatavalt hooldatud PostgreSQL 16+ või uuem toetatud versioon). Määra andmete regiooni, krüpteerimise, varunduse ja säilitamise poliitika. Prototüüp ei provisioneeri DB-d.
2. Loo eraldi migratsiooniroll (DDL) ja runtime-roll (ainult vajalik DML). Loo/vali skeem ja määra mõlemale rollile kontrollitud search_path; keela ebausaldatud rollidel selles skeemis objektide loomine. Ära kasuta runtime'is superuser'it või DB owner'it. Migratsiooniroll peab saama luua tabeleid, indekseid, identity sequence'it, funktsiooni ja triggerit. Runtime-roll vajab SELECT/INSERT/UPDATE/DELETE vastavalt marsruutidele, auditil INSERT, schema_migrations SELECT, identity sequence usage. Konkreetne GRANT sõltub sinu skeemist ja rollidest, mistõttu seda ei ole hardcode'itud.
3. Sea migratsiooni käivituse `DATABASE_URL`, `DB_TLS` ja vajadusel `DB_CA_PEM` turvaliselt env'ina. Käivita:

```sh
npm run db:migrate
```

Migratsioon kasutab transaktsiooni ja advisory lock'i ning rakendab `apps/api/db/001_initial.sql` ainult siis, kui ID 1 puudub. Tühja DB puhul luuakse tabelid. Puuduvad destructive DROP käsud. Järgmised schema muudatused tee uue migratsioonifaili ja runner'i version-upgrade'ina, mitte muutes juba rakendatud faili.

4. Asenda runtime'i ühendusandmed väiksemate õigustega rolli URI-ga; käivita API uuesti. `/api/ready` peab tagastama 200. Kui 503, kontrolli DB ligipääsu, TLS CA-d, õigusi ja migratsiooni olemasolu; vea üksikasjad ei lähe kliendile.
5. Kontrollitud testis luba `ALLOW_REGISTRATION=true`; loo testkonto UI kaudu. Veendu, et tekib workspace, user ja session, loo tellimus, kontrolli reload'i järel uut login'it. Ava teine konto ja kontrolli, et esimese konto tellimused pole nähtavad. Ära luba avatud registreerimist päris kliendile enne SECURITY.md tootmise väravaid.
6. Testi DB taastamist eraldi testinstantsis. JSON import on toote funktsioon; PostgreSQL snapshot/PITR on infrastruktuuri varukoopia. Mõlemad on vajalikud erinevateks olukordadeks.

## 4. Veebitootmine: provider-neutral töövoog

```sh
npm ci
npm test
npm run build
npm run start
```

`npm run build` → `apps/web/dist`. Serveeri see valitud staatilise hostinguga või reverse proxy staatilise asukohaga. API Node protsess on eraldi; `npm run start` ei serveeri frontendi. Eelistatud HTTPS topoloogia:

- `/` ja `/assets/*` → frontend dist; HTML no-cache/revalidate, hashtud asset'id võib cache'ida immutable.
- `/api/*` → Fastify, säilita prefix, `Authorization`, JSON body ja korrektsed HTTP meetodid, sh DELETE body.
- Ära cache'i autentitud ega muid API vastuseid; API lisab `Cache-Control: no-store`. Väldi logimist headers'ite/body tasemel.
- TLS terminaator, HTTPS redirect, HSTS pärast täielikku HTTPS valmisolekut; keela API otsepääs avalikust internetist, kui reverse proxy on ainsaks sissepääsuks.
- Piira request header/body suurused ja timeouts edge'is; võimalda backup import kuni 6.5 MB ainult vastaval teel; teised teed väiksemad. Rate limiting edge'is peab olema distributed ja kontopõhine, mitte ainult protsessisisene.
- Hoia frontend/API CORS ainult vajalikul juhul. `Authorization` header on tundlik, ärge logige. Backend ei kasuta cookie auth'i.
- Health endpoint kontrollib protsessi, ready DB migration'it. Kasuta eraldi liveness/readiness kontrolle; DB väljalangemine ei peaks tekitama lõputut protsessi restartimist.
- Build lisab CSP meta (self scripts/styles, local/data images, täpne API origin). Serveeri lisaks HTTP CSP, vähemalt sama range, sh `frame-ancestors 'none'` (meta ei toeta seda). `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (keela ebavajalikud sensorid, kaamera, mikrofon), HSTS. Testi CSP päris build'iga, mitte ära lõdvenda `unsafe-inline`/`unsafe-eval` lihtsalt vea vältimiseks.
- Kasuta eraldi build ja runtime õigusi, secrets manager'it, mitte root kasutajat, kinnitatud lockfile'i, turvauuendusi. Tootmisse paigaldamine peab olema korratav; rollback'i puhul arvesta schema ühilduvust.

Soovituslik käitlus: alusta ühe API protsessiga kontrollitud keskkonnas. Enne scale-out'i lisa distributed throttling, observability, DB pool sizing ja protsesside koormustest. Lühikeste seansside kustutamine (nt perioodiline `DELETE FROM sessions WHERE expires_at <= now()`) toimub hiljem hooldusrolli/planeerija abil; scaffold ei käivita background job'i. KDF vajab umbes 128 MiB aktiivse arvutuse kohta, concurrency 2; reserveeri protsessile piisavalt mälu ja mõõda.

## 5. iOS ja Android: sama React frontend

Capacitor on native runtime, mitte React Native. Olemasolev web build pakitakse WebView'sse; server ja DB jäävad serverisse. Native ei sisalda offline DB-d ega serverit. Pakendamiseks on vaja platvormi arendusvahendeid ja hiljem HTTPS API-d. Keskkonda, SDK-sid, provisioning'ut ega signing key'sid ei ole kaasa pandud.

- Capacitor 8 nõuab Node 22+, iOS Xcode 26+ ja macOS-i, Androidi puhul sobivat Android Studio/JDK/SDK komplekti. Järgi 8. versiooni ametlikku environment setup'i: https://capacitorjs.com/docs/v8/getting-started/environment-setup ja https://capacitorjs.com/docs/v8/updating/8-0.
- Muuda `apps/web/capacitor.config.ts` placeholder `com.example.repairdesk` päris unikaalseks appId-ks **enne** platvormide loomist. `webDir: 'dist'`. Ära sea production'is `server.url` remote live-reload'iks ega `cleartext: true`.
- Valmista frontendi `VITE_API_BASE_URL` (HTTPS), backend CORS `capacitor://localhost,https://localhost` vastavalt konfiguratsioonile, kontrolli seadmes tegelikku origini. Ilma aadressita native näitab eelvaadet ja ei logi sisse.

Juurkas:

```sh
npm run build
cd apps/web
npx cap add android
npx cap add ios
npx cap sync
npx cap open android
npx cap open ios
```

`cap add` tuleb teha üks kord iga platvormi kohta, iOS-i build macOS-is. Edaspidi pärast web muudatust `npm run build` (juurkas), siis `npx cap sync` (apps/web). Native projektid on ignore'itud, sest kasutaja soovis keskkonnaseadistuse tühjaks jätta; päris mobiiliarenduses commit'i genereeritud native projektid pärast seadistamist (eemalda vastavad gitignore read). Ära commit'i signing võtmeid ega secrets'eid.

Native failieksport kasutab Filesystem Directory.Cache + Share pluginat. Kontrolli Apple'i privacy manifesti nõudeid (Filesystem dokumentatsioonis nimetatud required-reason API), FileProvideri cache path'i Androidis ning seadmes faili jagamist/avaminekut. Rakendus proovib ajutise faili pärast share'i kustutada; testida tuleb ka cancellation/crash ja failide lugemine saaja rakenduses. Logo ja backup import kasutavad HTML file input'it. Seade võib privaatsuse/süsteemi reeglite tõttu vajada lisakäsitlust. Native PDF tekib pdfmake'iga ja jagatakse standardse share sheet'iga; eraldi AirPrint/Android print plugin pole vajalik PDF-i jagamiseks, kuid eraldi native print käsku ei ole. Web print on eraldi browser action.

Enne levitamist: määra päris bundle/app ID, app icon/splash, signing, privacy policy, store'i andmete deklaratsioonid, nõutavad OS versioonid ning testi päris iPhone'i ja Androidi. Veendu, et WebView CSP, TLS, token expiry, failide avamine ja native back navigation käituvad korrektselt. Store'i nõuded ja SDK minimumid tuleb väljalaske hetkel uuesti kontrollida. Siin ei ole genereeritud APK/AAB/IPA ega lubatud ükski store'i deploy.
