# Cantus Mundi – platformă și site public

Stack: React + Vite, Supabase (bază de date, autentificare, stocare), Netlify (publicare).

## Structură
- `src/` – codul aplicației
- `supabase/migrations/` – scripturile SQL, în ordine (0001, 0002, ...). Se rulează în Supabase > SQL Editor.
- `netlify.toml` – setările de publicare
- `.env.example` – numele variabilelor de mediu necesare (valorile se pun în Netlify, nu în cod)

## Reguli de proiect
Regulile complete (la fiecare modificare, la baza de date, secrete, mentenanță) sunt în `docs/IGIENA-TEHNICA.md`. Pe scurt:
- `npm run lint` și `npm run build` trec înainte de fiecare livrare.
- Cod nefolosit se șterge; redirecturile se țin doar pentru adrese folosite public.
- Orice tabel nou: RLS + grant-uri explicite în aceeași migrare, iar drepturile se impun în baza de date.
- Aspectul urmează `docs/TEMA-VIZUALA.md` (culori, text, forme, piese gata de folosit).
- Nicio adresă de site în cod (`SITE_URL`) și nicio cheie secretă în GitHub.

## Ce conține
- Site public: pagini și secțiuni din Supabase (migrările 0002, 0003). Secțiunile sunt în `src/blocks/index.jsx`, înregistrate în `REGISTRY`.
- Conturi, roluri, regiuni, județe (migrarea 0004). Rolurile: Admin General, Reprezentant Zonal, Dirijor, Corist.
- Cont de dirijor și date proprii (migrarea 0006): dirijorul își creează cont (nume, e-mail, parolă, acord), intră imediat fără aprobare și completează „Datele proprii” (județ, localitate, instituție din liste oficiale). Listele SIRUTA (`localitati`) și rețeaua școlară (`institutii`) se încarcă din CSV-uri generate cu `supabase/scripts/pregateste_liste.py`; valorile fixe (funcții, studii, surse) sunt în `liste_valori`.
- Coruri și coriști (migrarea 0007): dirijorul creează corul (ciornă), adaugă coriștii și îl trimite la confirmare (`salveaza_cor`, `trimite_cor`, `retrage_cor`, `sterge_cor`). Paginile sunt în `src/platforma/coruri/`. Ciornele le vede doar dirijorul; coriștii îi văd doar dirijorul, reprezentantul regiunii corului și Admin General. La trimitere se creează o alertă în `notificari` pentru reprezentantul regiunii (sau pentru Admin General, dacă regiunea nu are reprezentant).
- Decizia asupra corurilor (migrarea 0008): reprezentantul regiunii corului sau Admin General (pentru orice regiune) confirmă corul sau cere clarificări (`decide_cor`); nu există „respins”. Verificările automate vin din `verificari_cor`. Paginile adminilor sunt în `src/platforma/cereri/` („Cereri de confirmat”, detaliul cererii, lista „Coruri”). Clopoțelul de notificări: `src/components/Clopotel.jsx` (`marcheaza_notificari`).
- Modificări la corurile confirmate (migrarea 0009): dirijorul propune coriști noi (`propune_coristi`, stare „propus”), îi poate corecta sau retrage (`retrage_corist`); reprezentantul îi confirmă sau cere corecturi (`decide_coristi`). Scoaterea unui corist confirmat (`scoate_corist`) se aplică imediat, cu notificare. Dirijorul principal adaugă până la 2 dirijori secundari (`adauga_dirijor_secundar`, `scoate_dirijor_secundar`, lista din `dirijorii_corului`). La fiecare confirmare, dirijorii și coriștii intră în `gdpr_de_trimis` (doar coada; nu se trimite nimic, o citește doar Admin General).
- Cont de test: se șterge cu `supabase/scripts/sterge_cont_test.sql` (doar dirijori; șterge și corurile unde e dirijor principal).
- Platforma la `/platforma`: un cadru comun, cu meniu pe roluri în `src/platforma/menu.js`. Secțiunile marcate `soon: true` sunt încă neconstruite. Stilul platformei este în `src/platforma.css` (aplicat doar în `.plx`), iar regulile temei vizuale sunt în `docs/TEMA-VIZUALA.md`: orice pagină nouă le respectă.
- Culorile site-ului se schimbă din `setari_site` (cheia `design`).
- `0001_app_info.sql` rămâne doar ca istoric (tabel de verificare a legăturii inițiale).

## Comenzi
- `npm install` – instalează dependențele
- `npm run dev` – rulează local
- `npm run lint` – verifică codul
- `npm run build` – construiește pentru publicare
