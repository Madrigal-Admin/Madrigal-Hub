# Reguli de interfață pentru tot Hub-ul (obligatorii, și pentru implementările noi)

Stabilite cu Doble pe 14 dec 2026. Se aplică în TOATE aplicațiile (hub-app, HR, administrativ, financiar, invitații, rapoarte, secretariat), pe web și pe telefon. Orice cod nou respectă aceste reguli; orice abatere se discută înainte.

## 1. Liste derulante: `shared/Alegere.jsx`, niciodată `<select>`
- Se scrie exact ca un `<select>` (`value`, `onChange={(e) => … e.target.value}`, `<option>`, `<optgroup>`, `name`, `required`, `disabled`, `className`).
- Lista se deschide LIPITĂ sub câmp (deasupra, dacă jos nu e loc), în tema Hub-ului, și pe web, și pe telefon. Nu se folosește lista nativă a telefonului.
- Căutare automată când sunt peste 8 opțiuni; tastatură: săgeți, Enter, Esc, litere.
- Excepții: niciuna. Liste custom (ex. filtrele din bara de taskuri, StatusDropdown) urmează același comportament: lipite de buton, nu ferestre separate.

## 2. Fără a doua fereastră peste o fereastră
- Fereastra plutitoare standard este `shared/Fereastra.jsx` (din dec 2026 în `shared`, folosită de HR și Administrativ; `HR/.../ui/Fereastra.jsx` doar o re-exportă). Ferestrele noi o folosesc; o schimbare de mod (ex. „Editează”) se face în aceeași fereastră.
- Într-o fereastră deschisă (modal), alegerile (liste, calendar, meniuri, status) se deschid lipite de câmpul lor, NU ca foaie de jos sau fereastră nouă.
- Pe telefon, ferestrele rămân plutitoare (cu fundal întunecat în spate), nu pe tot ecranul: oamenii trebuie să vadă că pot închide și reveni.

## 3. Date: `shared/DataInput.jsx`, niciodată `<input type="date">`
- Afișează și primește `zz.ll.aaaa`; trimite spre cod ISO `aaaa-ll-zz`.
- Pe telefon: atingerea câmpului deschide DOAR calendarul (fără tastatură), lipit sub câmp, cu Azi / Mâine / Vineri / Săpt. viitoare și „Scriu data cu tastatura”.
- „Azi” în cod: `aziIso()` / `isoLocal(d)` din `shared/dataLocala.js`, niciodată `new Date().toISOString().slice(0, 10)` (dă ziua de ieri între 00:00 și 02:00/03:00).

## 4. Butonul „Back” al telefonului închide stratul deschis
- Liste, calendar, meniuri și ferestre: Back le închide (întâi stratul de sus), nu părăsește pagina.
- În cod: `useInchideLaInapoi(deschis, inchide)` sau `<InchideLaInapoi onInchide={…} />` din `shared/inapoi.js`, pus în orice fereastră/listă nouă. `Alegere`, `DataInput`, `Modal` (taskuri) și ferestrele existente îl au deja.

## 5. Statusuri colorate, aceleași culori peste tot
- De făcut = gri (#7A7D84 / fond #ECEDEF), În lucru = portocaliu (#E08A12 / #FFF1D6), Terminat = verde (#2F8F5B / #E4F5EC), Anulat = roșu (#D2432F / #FDE9E7).
- Butoanele de status au punct colorat; cel ales e umplut cu culoarea lui. Etichetele din liste folosesc aceleași culori.

## 6. Liste pe telefon (model „A1”, taskuri)
- Titlul pe primul rând; dedesubt statusul ca etichetă („● De făcut ▾”, deschide un meniu lipit) urmat de termen · tag/eveniment · checklist · „▲ Mare”.
- Filtrele (Stare, Tip, Tag, Sortare, Export) stau sub un buton „Filtre” care desface un panou în pagină; căutarea rămâne vizibilă.
- Cifrele de sus: un singur rând de 4, fără subtitluri. Butonul de creare: rotund „+”, jos-dreapta.
- Fereastra unui element pe telefon: fără rânduri decorative (tipul apare ca subtitlu), acțiunile periculoase (Ștergere) în meniul „⋯”, câmpurile scurte câte două pe rând, detaliile și comentariile închise implicit.

## 7. Mărimi
- Zonă de atingere minimă 40–44 px pe telefon (butoane, rânduri de listă, zile din calendar).
- Text de corp minim 13 px pe telefon.

## 8. File (tab-uri): `shared/Taburi.jsx`, un singur stil în tot Hub-ul
- Stilul este cel din HR › Panou Admin: text de 13 px, 22 px între file, linia aurie (#876B44) cât textul, sub fila activă; separator gri sub toate filele; fila activă are text închis și `font-medium`.
- În cod: `<Taburi taburi={[[cod, eticheta], …]} activ onAlege eticheta />`. Pentru meniuri cu comportament propriu (ex. cu listă derulantă) se folosesc `clasaTab(activ)` și `CLASA_BARA_TABURI` din același fișier.
- Nu se mai scriu file „de mână" (`border-b-2 …`), nici variante cu text îngroșat, padding mai mare sau culoare diferită pentru fila activă. Aceleași file în ferestre: doar padding-ul barii se completează prin `className`.
- Excepție acceptată: pe telefon, în Administrare taskuri, filele devin butoane rotunjite derulabile (`pilulePeTelefon`).
- Capcană: `tema-shared.css` dă 7px oricărui buton/link care conține textul `rounded-full` în clasă, inclusiv variante ca `max-sm:rounded-full`. Nu se pun clase de pastilă cu prefix de ecran pe același buton care trebuie să arate altfel pe web; se fac două elemente separate (`sm:hidden` / `hidden sm:block`), ca în `Taburi`.
- Comutatoarele de vedere (ex. Lună / Săptămână / Zi, Atribuite mie / Deschise de mine) nu sunt file; rămân comutatoare.

## 9. Regula-mamă: ce e aprobat se aplică peste tot
- Un design aprobat (un mockup acceptat sau o pagină confirmată) devine regula pentru TOT Hub-ul: pagini noi și existente. Înainte de a livra ceva nou, se caută în cod toate locurile cu același tip de element și se folosește componenta comună; dacă nu există una, se creează întâi.
- Orice element nou care seamănă cu unul existent (file, liste, butoane, chipuri de status, cifre de sus, ferestre) se construiește din componenta/clasa existentă, nu se reinventează.
- Verificare înainte de livrare: căutare în repo după vechiul mod de a scrie elementul (de ex. `border-b-2`, `<select`, `type="date"`); rezultatul trebuie să fie zero în afara componentei comune.

## 10. Statusuri de task, grafice-filtru, „nou” pe telefon
- Statusul unui task se afișează doar prin `EtichetaStatus` / `StatusDropdown` (`hub-app/src/components/taskuri/StatusDropdown.jsx`); culorile vin din `PALETA_STATUS` (`hub-app/src/lib/taskuri/statusuri.js`). Nu se scriu culori sau nume de status de mână; numele vin din Setări taskuri › Statusuri (`ctx.statusTask(t)`).
- Un grafic care filtrează o listă folosește `Placinta` și, pentru bare/luni, `CLASA_ACTIV_GRAFIC` (`taskuri/Grafice.jsx`): același semn pentru elementul ales peste tot; al doilea click scoate filtrul.
- Pe telefon, butonul principal „nou” (Task nou, Eveniment nou) este butonul rotund de jos, deasupra meniului; filtrele se strâng în butonul „Filtre” care desface panoul, ca la Taskuri.
- Acțiunile secundare ale unui card pe telefon stau în meniul „⋯”, într-o foaie de jos (ca foaia „Tool-uri”).

Mockup de referință: https://claude.ai/artifact/SdgMNYo5kGysgCQRN4RdpL (Taskuri pe mobil). Nota de predare: `claude/mobil-taskuri-reguli-ui-nota-de-predare.md` (proiect).

## 11. Liste de angajați în HR (Recuperări, Vechime, Medicina muncii, Evaluări)
- **Un singur tipar:** `HR/src/components/admin/ui/ListaAngajati.jsx`. Titlu + descriere + butoane de acțiune sus, căutare, filtru de departament, chipuri de stare (dacă lista are stări), tabel pe tot ecranul (carduri pe telefon). Coloanele: Angajat, Departament, apoi cele specifice secțiunii. Nu se mai scriu liste de angajați „de mână".
- **Click pe un angajat = fereastră plutitoare cu detaliile** (`ui/Fereastra.jsx`), nu rând care se deschide în tabel. Editarea (creion/coș) și formularele de adăugare pentru acel angajat sunt în fereastră, inline (nu o a doua fereastră peste ea).
- **Date noi = un singur buton principal care deschide un pop-up** (`Fereastra`), ca la „Task nou": „Adaugă recuperare", „Adaugă evaluare", „Adaugă control", „Adaugă cerere". Butoanele secundare (Export Excel, Completează rezultate) sunt albe, cu contur.
- **Pagina „Aprobări cereri"** are 3 taburi proprii (Concedii, Adeverințe, Rapoarte), cu insigne de cereri în așteptare; nu mai există meniu dropdown în bara principală.

## 12. Stări Evaluări și Medicina muncii (`HR/src/lib/istoricHr.js`)
Aceleași 3 stări și culori în ambele secțiuni: **La zi** (verde), **În lucru** (galben), **Întârziat** (roșu). Se calculează automat (`stareEvaluare`, `stareControl`), nu se introduc.
- **Evaluări** (o dată pe an, campania 1 februarie – 31 martie, constanta `CAMPANIE_EVALUARI`): evaluat în anul cerut → La zi; în campanie și neevaluat → În lucru; după 31 martie (sau în ianuarie) fără evaluare în anul cerut → Întârziat. Anul cerut = anul curent din 1 februarie, anul trecut în ianuarie. Angajat fără nicio evaluare, angajat după campania anului cerut → La zi până la prima campanie de după angajare.
- **Medicina muncii** (o dată pe an de la ultima vizită): scadență = ultimul control + 12 luni. Peste 30 de zile → La zi; în ≤ 30 de zile → În lucru; depășită → Întârziat. Aceeași regulă ca avertizările din „Privire generală".
