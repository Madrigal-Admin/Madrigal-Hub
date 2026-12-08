# Igiena tehnică a platformei Cantus Mundi

Regulile de mai jos se aplică la FIECARE modificare sau funcție nouă. Verificările periodice (backup, conturi, costuri) sunt în nota „Igiena tehnică pentru Hub” din proiectul Claude și se aplică și aici.

## 1. La orice modificare (înainte de livrare)
1. `npm run lint` fără erori (prinde importuri și variabile nefolosite).
2. `npm run build` reușește.
3. Cod mort șters pe loc: pagini, componente, funcții, rute care nu mai sunt folosite. Nu se păstrează „pentru orice eventualitate”; istoricul rămâne în GitHub.
4. Redirecturile se țin doar pentru adrese deja folosite public (indexate, trimise în e-mailuri, salvate de utilizatori). Pentru adrese interne, se șterge ruta veche.
5. Fiecare fișier are un singur rol. O pagină nouă = un fișier nou, nu o adăugire într-un fișier mare.
6. Texte, culori, meniuri și liste de valori se țin în baza de date sau într-un fișier de configurare (`src/platforma/menu.js`), nu împrăștiate prin cod.
7. Orice pagină sau componentă nouă din platformă respectă `docs/TEMA-VIZUALA.md`: fără stiluri proprii, fără text rupt pe două rânduri în meniu, butoane și etichete.
8. README și acest document se actualizează în aceeași livrare cu schimbarea.

## 2. La orice modificare în baza de date
1. Doar prin migrări numerotate în `supabase/migrations/` (următorul număr liber). O migrare rulată nu se mai modifică; se adaugă una nouă.
2. Tabel nou: RLS pornit și grant-uri explicite în aceeași migrare; implicit nimic public.
3. Drepturile se impun în baza de date (RLS și funcții `security definer`), nu doar prin ascunderea unui buton sau a unei pagini.
4. Orice acțiune care schimbă rolul sau statusul unui cont trece printr-o funcție verificată, nu printr-un `update` direct.
5. Backup înainte de orice migrare pe date reale.
6. În migrare nu apar parole, chei sau date personale reale.

## 3. Securitate și secrete
- În repo nu intră niciodată `service_role`, cheia Brevo sau parole. Pe Netlify se pun doar `VITE_SUPABASE_URL` și `VITE_SUPABASE_ANON_KEY` (cheia publică).
- Variabilele `VITE_*` sunt vizibile oricui în browser: nimic secret nu are voie să le folosească.
- Nicio adresă de site nu se scrie în cod; se folosește `SITE_URL` (`src/lib/config.js`).
- Date personale: doar ce e necesar (nume, e-mail, dată naștere). Fără CNP.

## 4. Lunar / la trei luni
- `npm audit` și actualizarea versiunilor minore, cu testare înainte de publicare. Actualizările majore (React, Vite, React Router) se planifică separat, o dată pe an.
- Se verifică în Supabase, la Advisors, avertismentele de securitate.
- Tabelele sau rutele rămase nefolosite se șterg, după backup.

## 5. Structura codului (unde se pune ce)
- `src/pages/` – pagini ale site-ului public și ale conturilor (autentificare, înregistrare).
- `src/blocks/` – secțiunile site-ului public.
- `src/platforma/` – cadrul și paginile panoului (meniu pe roluri în `menu.js`, iconițe în `Icon.jsx`). Stilul: `src/platforma.css`, regulile în `docs/TEMA-VIZUALA.md`.
- `src/auth/` – autentificare și protecția paginilor.
- `src/lib/` – acces la baza de date și funcții comune.
- `src/components/` – componente comune (antet, subsol, `Combobox`, `BaraSus`, `Campuri` pentru câmpuri de formular, `CampuriLoc` pentru localitate și instituție).
- `src/platforma/coruri/` – paginile corurilor pentru dirijor (listă, formular, pagina corului).
- `src/platforma/cereri/` – paginile adminilor pentru coruri (cereri de confirmat, detaliu și decizie).
- `supabase/migrations/` – schema bazei de date.
- `supabase/scripts/` – scripturi folosite manual (pregătirea listelor CSV, ștergerea conturilor de test); nu sunt migrări.

## 5b. Liste oficiale (SIRUTA, rețeaua școlară)
- Sunt tabele proprii (`localitati`, `institutii`), legate prin codul SIRUTA; aplicația nu depinde de servicii externe la rulare.
- Reîmprospătare: SIRUTA o dată pe an, rețeaua școlară în septembrie–octombrie. Se rulează `pregateste_liste.py` pe fișierele noi și se importă CSV-urile (actualizare după cheie, nu ștergere: instituțiile adăugate de utilizatori rămân).
- Dirijorii noi sunt creați cu status „aprobat”; confirmarea vine la nivel de cor.

## 5c. Coruri
- Stările corului: ciornă → în așteptare → (clarificări cerute → în așteptare) → confirmat. Nu există „respins” (decizie Doble, 7 dec 2026): un cor rămâne corectabil până la confirmare. Le schimbă doar funcțiile din baza de date, niciodată un `update` direct.
- Coriștii: fără CNP. Regula „sub 16 ani = e-mailul și numele părintelui” se verifică la trimitere, în baza de date.
- Cine decide: reprezentantul regiunii corului sau Admin General (oricare regiune). Reprezentanții citesc corurile și dirijorii din toată țara; coriștii doar în regiunile lor.
- Corul confirmat (Lotul 4): coriștii noi trec prin „propus” → confirmat de reprezentant (sau „corectură cerută”, cu mesaj). Scoaterea unui corist e imediată (stare „scos”, rândul rămâne pentru istoric); corul păstrează minimum 1 corist confirmat.
- Cronologia corului (`istoric_cor`) e vizibilă tuturor adminilor din țară: în ea nu se scriu nume de coriști, doar numere. Numele apar doar în notificările reprezentantului regiunii.
- Dirijorii secundari (max. 2) au aceleași drepturi ca principalul, mai puțin ștergerea corului și gestionarea dirijorilor. Profilul altui dirijor nu se citește direct (RLS): lista vine din `dirijorii_corului`.
- `gdpr_de_trimis` e doar coada pentru etapa GDPR: un rând per corist confirmat (destinatar „corist” de la 16 ani, altfel „parinte”) și unul per dirijor (o singură dată per persoană). Coristul scos înainte de trimitere → „anulat”. Nu se trimite nimic până la etapa GDPR.
- Câmpurile `sursa` și `id_extern` (pe `coruri` și `coristi`) sunt rezervate importului bazei vechi.

## 5d. Invitații pentru admini (0010)
- Singura cale de a crea conturi de Admin General / Reprezentant Zonal fără ca persoana să fi avut cont: `invita_admin`. Doar Admin General o apelează. Rolul nu se ia niciodată dintr-un formular public.
- Codul de invitație: 10 caractere (alfabet fără O/0/I/1/L), 50 de biți; salvat ca hash SHA-256 cu id-ul invitației ca sare. Tabelul `invitatii_admini` nu expune `cod_hash` nici Adminului General (drepturi pe coloane).
- Protecție la „furtul” adresei: dacă există o invitație activă pe o adresă, `profil_nou` refuză înregistrarea fără cod corect. După expirare sau anulare, adresa se poate înregistra normal.
- Numărătoarea de coduri greșite (max. 5) se face în `verifica_invitatie`; încercările directe de `signUp` cu cod greșit sunt respinse, dar nu sunt numărate (tranzacția se anulează). Riscul e neglijabil: 50 de biți plus limitele Supabase pe înregistrări.
- Dacă în Supabase este activată confirmarea e-mailului, contul se creează oricum la `signUp`, iar persoana confirmă e-mailul înainte de prima autentificare.
- Metoda veche `numeste_admin` nu mai există (ștearsă în 0010, împreună cu formularul din interfață). Singura intrare în rolul de admin este invitația; `schimba_tip_admin` lucrează doar pe admini existenți și activi.
- Protecția Adminului General: nu-ți poți schimba singur tipul, nu-ți poți retrage singur drepturile, `retrage_admin` refuză retragerea ultimului Admin General, iar `seteaza_status` refuză conturile de admin (se gestionează doar din secțiunea Admini). Astfel contul inițial nu se poate pierde pe ocolite.
- Limită cunoscută: o persoană care are deja cont (de ex. un dirijor care devine reprezentant) nu poate fi invitată cu aceeași adresă; `invita_admin` refuză conturile existente. Dacă apare nevoia, se adaugă „acceptă invitația” din contul existent.
- Câmpul `functie` din invitație ajunge în profil; îl folosim mai târziu la adeverințe și diplome (cine semnează).

## 6. Avertismente cunoscute
- `npm audit` raportează probleme în `vite` și `esbuild` (versiunile 5.x / 0.21). Ele afectează doar serverul de dezvoltare local (`npm run dev`), nu site-ul publicat. Se rezolvă prin actualizarea majoră a lui Vite, planificată o dată pe an (stare la 7 nov 2026: neactualizat).
- `react-router` 6.30: avertisment de severitate medie (redirecționare deschisă prin backslash în `<Link>`); se rezolvă doar prin trecerea la React Router 7, o actualizare majoră. Riscul este mic aici: linkurile vin din conținutul editat doar de Admin General, iar `SmartLink` trimite adresele externe prin `<a>`, nu prin router. Se reevaluează la actualizarea anuală.
