# Buddy Inc System (PWA)

Interní PWA aplikace pro správu firmy (mobil, tablet, notebook).

## Rychlý start
```bash j
cp .env.example .env
npm install
npm run dev
```

## Režimy dat
- **Mock režim (výchozí):** `VITE_DATA_PROVIDER=mock` – lokální testování funkcí, ranků, hierarchie a zpráv pro vedení bez nutnosti Supabase.
- **Supabase režim (později):** `VITE_DATA_PROVIDER=supabase` – po doplnění `src/core/api/supabaseClient.ts` a RLS politik.

## Obsažené moduly (MVP)
- Login obrazovka s provizorním tlačítkem **Login** (připraveno na budoucí auth).
- Horní lišta: vlevo menu (firemní), uprostřed **Buddy Inc System**, vpravo `⋮` (osobní).
- Účet uživatele: rámeček identity + rank, okénko zpráv/dokumentů pro vedení, tlačítko **Kancelář**.
- Placeholder obrazovky *„Připravuje se“* pro Kancelář a položky menu.
- Hierarchie ranků (`Vedení`, `Manažer`, `Vedoucí Oddělení`, `Vedoucí`, řadové ranky + tvorba řadových ranků).
