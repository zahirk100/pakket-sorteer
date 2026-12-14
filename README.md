# Pakket Sorteer

Web-app om pakketjes in het depot snel per route te sorteren. Meerdere mensen scannen tegelijk op hun eigen telefoon. Het scherm toont groot en in kleur naar welke route en welk vak een pakket moet.

## Wat het doet

- **Sorteren:** scan met de camera van je telefoon, een bluetooth-scanner of typ de postcode.
- **Live samenwerken:** alle telefoons zien elkaars scans. Een pakket dat al gescand is, geeft een waarschuwing.
- **Voortgang per route:** je ziet hoeveel pakketten er gesorteerd zijn en welke nog missen.
- **Offline-buffer:** valt de wifi even weg, dan worden de scans bewaard en later verstuurd.
- **Beheer** (alleen met de beheercode): zendingslijst inladen (Excel of CSV), routes en postcodes instellen, rapport downloaden en een nieuwe dag starten.

## Installeren (eenmalig, ±15 minuten)

### 1. Supabase (database)
1. Maak een gratis project aan op https://supabase.com.
2. Open **SQL Editor**, plak de inhoud van `supabase/schema.sql` en klik op **Run**.
3. Ga naar **Project Settings → API** en kopieer de **Project URL** en de **service_role key**. Die key is geheim: zet hem nooit in de code of op GitHub.

### 2. Vercel (website)
1. Ga naar https://vercel.com, log in met GitHub en kies **Add New → Project**.
2. Importeer deze repository.
3. Vul bij **Environment Variables** in:

| Naam | Waarde |
|---|---|
| `SUPABASE_URL` | Project URL uit Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key uit Supabase |
| `DEPOT_CODE` | code voor helpers, bijv. 4 cijfers |
| `ADMIN_CODE` | lange code voor jou als beheerder |
| `SESSION_SECRET` | minstens 32 willekeurige tekens |

4. Klik op **Deploy**. Je krijgt een adres zoals `pakket-sorteer.vercel.app`.

### 3. Gebruiken
- Log in met je naam en de **beheercode** en ga naar **Beheer**. Stel daar je routes en postcodes in en laad de lijst van vandaag.
- Helpers openen hetzelfde adres op hun telefoon en loggen in met hun naam en de **depotcode**.
- Tip: zet de site op het beginscherm van de telefoon (Delen → Zet op beginscherm).

## Postcodetabel

Eén regel per gebied: postcode of bereik, routecode en eventueel een vak.

```
3511-3515      1  A
3521AB-3521ZZ  2  C
3584           3
```

Een preciezere regel wint altijd van een bredere.

## Lokaal ontwikkelen

```
cp .env.example .env.local   # en vul de waarden in
npm install
npm run dev
npm test                     # test de sorteerlogica
```
