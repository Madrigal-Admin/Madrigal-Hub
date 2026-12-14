# Reguli de interfață pentru tot Hub-ul (obligatorii, și pentru implementările noi)

Stabilite cu Doble pe 14 dec 2026. Se aplică în TOATE aplicațiile (hub-app, HR, administrativ, financiar, invitații, rapoarte, secretariat), pe web și pe telefon. Orice cod nou respectă aceste reguli; orice abatere se discută înainte.

## 1. Liste derulante: `shared/Alegere.jsx`, niciodată `<select>`
- Se scrie exact ca un `<select>` (`value`, `onChange={(e) => … e.target.value}`, `<option>`, `<optgroup>`, `name`, `required`, `disabled`, `className`).
- Lista se deschide LIPITĂ sub câmp (deasupra, dacă jos nu e loc), în tema Hub-ului, și pe web, și pe telefon. Nu se folosește lista nativă a telefonului.
- Căutare automată când sunt peste 8 opțiuni; tastatură: săgeți, Enter, Esc, litere.
- Excepții: niciuna. Liste custom (ex. filtrele din bara de taskuri, StatusDropdown) urmează același comportament: lipite de buton, nu ferestre separate.

## 2. Fără a doua fereastră peste o fereastră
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

Mockup de referință: https://claude.ai/artifact/SdgMNYo5kGysgCQRN4RdpL (Taskuri pe mobil). Nota de predare: `claude/mobil-taskuri-reguli-ui-nota-de-predare.md` (proiect).
