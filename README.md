# RepairDesk · Web & Mobile scaffold

**Version 0.1.0 · 7. detsember 2026**

Remonditöökodadele mõeldud veebirakenduse lähtekood. Reacti rakendus on mobiilitundlik ja Capacitoriga pakitav iOS-i/Androidi rakenduseks. Fastify API kasutab ühenduse olemasolul PostgreSQL-i; ühenduseta töötab ainult kasutajaliidese tühi eelvaade. Ei ole LocalStorage'it, SessionStorage'it, IndexedDB-d, SQLite'i, mock-kontosid ega rakenduse andmete failipõhist varuhoidlat.

> **Staatus:** arendusprototüüp, mitte tootmiskõlblikkuse või turvalisuse garantii. Käesolevas töötluskeskkonnas npm registry ei olnud kättesaadav: täis-build, npm audit, päris PostgreSQL-i integratsioon ja iOS/Android build ei ole kinnitatud. Sõltumatud Node'i unit-testid läbisid kontrolli. Vt [kontrollide aruanne](docs/TESTING.md).

## Kiirkäivitus (ilma andmebaasita)

Eeldus: toetatud Node.js LTS (soovitatavalt värske 22.x või 24.x, vähemalt 22.12) ja npm. Ava projekti juurkaust VS Code'is. Juurkaustas:

```sh
npm install
npm run dev
```

Ava Vite'i terminalis kuvatud kohalik aadress (tavaliselt `http://localhost:5173`). API arendusvaikeport on 3001. Ühenduse olemasolu ei eeldatagi. Sisselogimise ja registreerimise vorme saab avada, aga neid ei saa edukalt esitada enne päris DB ühendamist. Tellimuste salvestamine, maksed, ettevõtte seaded ja varukoopiad on sel ajal blokeeritud. Eelvaates pole võltsandmeid.

```sh
npm test          # unit-testid ja ilma DB-ta HTTP-testid
npm run build     # TypeScript typecheck ja web dist
npm run start     # ainult API; veebi dist serveerib hiljem sinu valitud teenus
```

Projektis ei ole `.env` faile, teenusepakkuja konfiguratsiooni, domeene, andmebaasi, salasõnu, hostingut ega genereeritud native SDK projekte. Tavalised lokaalsed arendusvaiked ei ole hostinguseadistus. Kõik muutujad ja aktivatsioonisammud on dokumenteeritud, mitte eelseadistatud.

## Dokumentatsioon

- [PROJECT.md — arhitektuur, kõik funktsioonid, failid ja API](docs/PROJECT.md)
- [DEPLOYMENT.md — DB integratsioon, keskkonnamuutujad, tootmisesse viimine, mobiil](docs/DEPLOYMENT.md)
- [SECURITY.md — rakendatud kaitsed, ohumudel, tootmise väravad](docs/SECURITY.md)
- [TESTING.md — testid ja tegelik valideerimise staatus](docs/TESTING.md)

## Olulised otsused

- Üks Reacti koodibaas veebile ja native-kestale, mitte kaks eraldi frontendi.
- Üks konto loob ühe eraldiseisva töökoja. Töötajate kutsed ja rollid on järgmise versiooni funktsioonid.
- Seansimärgis on ainult aktiivse Reacti protsessi mälus, mitte seadmesse salvestatud; lehe reload nõuab uuesti sisselogimist. API säilitab andmebaasis ainult märgise räsi.
- Tellimuste prototüübilimiit on 500 töökoja kohta. Maksed on remonditöö tasutud summa arvestus, mitte makseteenus.
- Varukoopia on teadlikult ainult kasutaja algatatud JSON-eksport; import on lubatud ainult tühja tellimuste nimekirja. PDF genereeritakse kohapeal, native-kestas kasutatakse ajutist jagamisfaili, mitte lokaalset andmebaasi.

Andmebaasi ühendamiseks loo ise API konfiguratsioon ja käivita migratsioon, nagu on kirjeldatud [DEPLOYMENT.md](docs/DEPLOYMENT.md). Registreerimine on vaikimisi suletud, et vältida juhuslikku avalikku kontoloomist.
