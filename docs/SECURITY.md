# Turvaarhitektuur ja production'i väravad

**See on turvameetmetega scaffold, mitte auditeeritud tootmissüsteem. Ükski arendaja ei saa garanteerida, et lähtekoodis ei esine ühtegi turvaviga.** Siin on rakendatud konkreetseid kaitseid ja toodud välja jääkriskid. npm audit, päris DB integratsioon, browser/native ja penetratsioonitest ei ole käesolevas töötluskeskkonnas läbitud.

## 1. Ohumudel

Kaitstavad varad: kliendi nimi/telefon, remondikirjeldus, maksesummad, ettevõtte andmed, kontoparoolid ja sessioonimärgised. Usalduspiirid: kasutaja seade ↔ HTTP API ↔ välise PostgreSQL-i roll. Browser/native klient on ebausaldusväärne, HTTP body/headers/path on ebausaldusväärsed, DB ühendus on serveris. Ohtudeks on võõra töökoja andmete ligipääs, parooli äraarvamine, sessioonivargus, XSS, SQL injection, pahatahtlik fail, andmete võltsimine, paralleelmuudatus, DoS ja varukoopiate leke.

| Oht | Implementatsioon | Jääkrisk / järgmine samm |
|---|---|---|
| SQL injection | pg parameetrid; dünaamilised SQL fragmentid ainult konstantidest; Zod range validation | Testi pahatahtlikke sisendeid päris DB-ga; least-privilege DB role. |
| Tenant IDOR | Auth derives workspace ID serverist, iga order/settings/backup query kasutab workspace filterit; 404 võõra UUID puhul | Cross-tenant integratsioonitest on lisatud, kuid jooksmata. Tootmises kaalu eraldi PostgreSQL RLS koos per-transaction tenant kontekstiga ja auditeeri kõik uued päringud. |
| Paroolivargus | scrypt-v1, N=2^17/r=8/p=1, 32-byte random salt, 64-byte derived key, timingSafeEqual | KDF upgrade/version migration, breached-password screening, e-posti verification, MFA ja recovery flows vajavad tootmislahendust. |
| Brute force | auth rate limit 8/min/IP, kogu API 120/min/IP, kaks paralleelset KDF-i, tundmatu konto dummy KDF | Per-account ja distributed limiter puuduvad; registreerimise duplikaat võib aadressi olemasolu paljastada; kaitse public signup'i enne avamist. |
| Sessiooni vargus | 256-bit opaque token; DB SHA-256 hash; 8h expiry; logout/credential change revocation; frontend RAM only | XSS saab aktiivsest RAM-ist tokeni kätte. Reload ei tühista automaatselt serveri tokenit; expire/revoke on serveris. Idle timeout, device/session list ja mobile secure storage pole lisatud. |
| CSRF | API ei kasuta cookiesid; bearer header lisatakse käsitsi; `credentials:omit`; CORS täpne allowlist | CORS ei ole autoriseerimine; bearer tokenit omav non-browser klient saab API-t kutsuda. Kui tulevikus cookie auth, lisa CSRF ja cookie controls. |
| XSS | React escaped text, ei kasutata `dangerouslySetInnerHTML`; production meta CSP; data-logo allowlist | Browser build'i CSP ja sõltuvuste audit, CSP HTTP headers edge'is, native WebView kontroll. |
| Andmete rikkumine | serveri integer cents ja range checks, SQL CHECK/trigger, row lock ja revision, atomaarne audit | Tasutud summa muutmine on lubatud raamatupidamise korrigeerimiseks; päris rahalise ledger'i ja immutable event history nõue pole veel kaetud. |
| Failide kuritarvitus | logo MIME, signature, canonical Base64 ja size limit; JSON schema ja max 500, duplicate numbers kontroll, import tühja nimekirja | Pildi täielik decode/dimensions/strip/re-encode, file fuzzing, backup confidentiality ja restore DR testid. |
| DoS | Fastify bodyLimit, request/connection timeouts, pg pool/statement timeouts, rate limit, piiratud orders list | Reverse proxy request limits, distributed limiter, load test; node pooli KDF memory budget; infra quotas. |
| Andmete leke | no-store API, no sensitive request logs, no SQL error messages; DB TLS `rejectUnauthorized:true` production'is | DB/backup at-rest encryption, secrets manager, log retention, OS native cache crash cleanup, privacy process. |

## 2. Sessioonipoliitika

Token on juhuslik 32-byte bearer, mitte JWT. SHA-256 sobib tokeni räsi jaoks, sest token on suure entroopiaga; paroolidel kasutatakse aeglast scrypt'i, mitte SHA-256. Expiry on serveris `expires_at > now()`. Log out kustutab ühe token hash'i; parooli muutmine tühistab kõik kasutaja seansid. Login ja password change võtavad kasutajarea lukustuse või optimistic hash check'i, et ei tekiks vanast paroolist uut sessiooni pärast password change commit'i. Juba autoriseeritud paralleelpäring võib lõppeda ka pärast revoke'i; see ei ole kohe katkestatav.

Frontend ei kasuta LocalStorage, SessionStorage, IndexedDB, Cookie, native Preferences/SQLite'i ega service worker'it. Aktiivne seanss ja ekraanil olevad andmed on RAM-is. Reload/tegelik protsessisulgumine puhastab vaate, uus login on vajalik; mobiili taustale minek ei pruugi protsessi lõpetada. Kui nõutakse native biometrics/secure storage't, kujunda eraldi ohumudel, mitte ära salvesta tokenit plaintext Preferences'i. Kasutaja algatatud PDF/JSON eksport on erand: fail luuakse teadliku toiminguna, native kasutab ajutist cache't, mida proovitakse kustutada.

## 3. Käitusturvalisus

- Ära eksponeeri Vite dev serverit internetti. Tootmises serveeri ainult dist ja API HTTPS kaudu.
- PostgreSQL runtime roll minimaalse privilege'iga, schema creation ainult migratsioonirollile. TLS verification kohustuslik, turvaline CA, ärge kasutage `NODE_TLS_REJECT_UNAUTHORIZED=0`.
- CORS allowlist ainult täpsed vajalikud origin'id. Native local scheme on konfiguratsiooni erand, tegelik remote API peab olema HTTPS. Reverse proxy IP/CIDR usalda ainult sinu kontrollitud proxy puhul; edge peab forwarded headers üle kirjutama.
- Päris logides väldi Authorization header, request body, password hash, token hash, PII ja backup data. API logib üldise request failure sündmuse ilma detailideta; security monitoring lisada hiljem. Audit DB-s salvestab action code, actor, target, time; login success, order edit/payment/status/delete, settings/import, password change. Ei salvestata failed login sündmusi ega detailset maksemuutuse vana/uue summa ajalugu. Audit ei ole tamper-proof ega kasutajale kuvatav.
- Kasuta tugevat serverite ja DB füüsilist/virtuaalset isolatsiooni, secrets rotation'it, patchimist ja sõltuvuste skaneerimist. Ära lisa saladusi `VITE_` prefiksiga muutujasse.
- PDF ja JSON on krüpteerimata. Ära saada neid automaatselt mujale; kasutaja valib sihtkoha. GDPR-i puhul peab töökojal olema õiguslik alus, retention, andmete ligipääsu ja kustutamise protsess, teenusepakkuja andmetöötluslepingud ja breach protsess. SQL trigger paid order delete vastu vajab eraldi administraatori andmeelutsükli protsessi. See dokument ei ole õigusnõustamine ega GDPR vastavussertifikaat.

## 4. Production release gate (kohustuslik kontrollnimekiri)

Enne päris kontode või kliendiandmete kasutamist:

- [ ] `npm install`/`npm ci`, lockfile, `npm audit` ja dependency/license review; kinnitatud CI build/test.
- [ ] Päris PostgreSQL migration ja cross-tenant/authorization/injection/concurrency testid; runtime grants üle vaadatud, vajadusel RLS.
- [ ] E-posti kinnitamine, parooli taastamine, account lifecycle, MFA või tugevam identity provider, signup abuse ja e-posti enumeration käsitlus. Seni registreerimine vaikimisi suletud; testkeskkond ainult synthetic accounts.
- [ ] Distributed rate limiting, per-account throttling, edge body limits, connection/load test, KDF memory capacity, DB timeoutid.
- [ ] HTTPS kogu teekonnal, verified DB TLS, HSTS, CSP ja frame-ancestors HTTP päises, proxy IP kontroll, CORS kontroll web/native seadmetel.
- [ ] Backup encryption, DB snapshot/PITR, taastamise harjutus, andmete säilitus/kustutamine ja audit log'i ligipääs/kaitse.
- [ ] Logo turvaline decode/re-encode ja dimensioonipiirid, native cache crash cleanup, file export/import test.
- [ ] Maksete append-only ledger ja ametlike dokumentide nõuded, kui kasutada päris raamatupidamises; praegune payment counter pole finantsledger.
- [ ] Päris telefonide testid, privacy manifest, store'i nõuded, WCAG/a11y, independent security review/pentest ja paranduste retest.
- [ ] Eemalda või asenda 500 tellimuse prototüübilimiit server pagination + aggregates'iga, defineeri ops alerts ja incident response.

## 5. Viited

OWASP Password Storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

OWASP Session Management: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html

OWASP Node.js Security: https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html

OWASP HTML5 Security: https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html

node-postgres queries/TLS: https://node-postgres.com/features/queries ja https://node-postgres.com/features/ssl
