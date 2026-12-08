# Tema vizuală a platformei Cantus Mundi

Aprobată pe 7 decembrie 2026 (macheta „B”, cu culorile și sigla Cantus Mundi). Se aplică tuturor paginilor din platformă și din cont (tot ce este în `.plx`). Site-ul public are propriul aspect și nu este atins de această temă.

Regula de lucru: orice pagină sau funcție nouă folosește tema de mai jos, fără stiluri proprii. Dacă lipsește o piesă (de exemplu un tip nou de tabel), se adaugă în `src/platforma.css` și se notează aici.

## Unde sunt regulile
- `src/platforma.css` – toată tema (variabilele sunt în primul bloc, `.plx { --... }`).
- `src/platforma/Icon.jsx` și `ICONS` din `src/platforma/menu.js` – setul de iconițe (linie subțire, 16 px). O iconiță nouă = un rând în `ICONS`.
- Fontul: Figtree (în `index.html`), greutăți 400, 500, 600.

## Culori
| Rol | Valoare | Unde |
|---|---|---|
| Roșu brand | `#f03511` (`--brand`) | doar în siglă și în elemente grafice (de exemplu conturul cardului de decizie). Nu pentru text. |
| Roșu de lucru | `#c92e0d` (`--accent`) | butoane, link-uri, card de sus, insigne. Mai închis decât brandul, ca textul alb să fie lizibil (contrast peste 5:1). |
| Roșu închis | `#a32508` (`--deep`) | text pe fundal roșu deschis |
| Roșu deschis | `#fdede8` (`--tint`) | element activ în meniu, avatare, „Clarificări” |
| Fundal pagină | `#f6f4f2` (`--bg`) | |
| Text | `#231f1e` (`--ink`), secundar `#6b6360` (`--muted`) | |
| Linii | `#eae6e3` (`--line`), câmpuri `#dad5d1` (`--line-2`) | |
| Verde (confirmat, reușit) | `#e3f1e9` / `#1f5a3e` | |
| Galben (în așteptare, avertisment) | `#fdf0d2` / `#7a4a00` | |

Culorile platformei sunt fixe în `platforma.css`; nu se schimbă din editorul site-ului public.

## Text
- Textul de bază are 13 px. Titlul paginii 22 px, titlul unui card 15 px. Câmpurile de formular au 14 px (16 px pe telefon, ca iPhone-ul să nu mărească pagina).
- Bold doar la titluri și la nume (greutatea 600). Restul este normal (400) sau mediu (500). Nu se folosește 700 sau 800.
- Link-urile nu sunt subliniate; se subliniază la trecerea mouse-ului.

## Forme
- Carduri: alb, colț 14 px, umbră fină, fără chenar.
- Butoane și câmpuri: colț 9 px, înălțime 36 px (butonul mic 30 px). Etichete de stare, filtre și segmente: complet rotunjite.
- Meniul lateral: alb, 232 px, sigla sus, rolul ca etichetă, elementul activ pe fundal roșu deschis.

## Reguli care nu se negociază
1. **Niciun text nu se rupe pe două rânduri** în meniu, butoane, etichete și celule de tabel unde nu e nevoie. Se folosește `white-space: nowrap` cu `text-overflow: ellipsis` și atributul `title` cu textul întreg. Etichetele de meniu se scriu scurte (cel mult aproximativ 20 de caractere).
2. O secțiune neconstruită apare în meniu cu iconița de ceas (`soon: true`); una blocată până la confirmarea corului cu lacăt (`dupaConfirmare: true`). Fără etichete lungi lângă ele.
3. Starea unei cereri se arată doar prin eticheta de stare (`StatusCor`), nu prin culori inventate pe loc.
4. Roșul de brand nu se folosește pentru text. Orice text pe roșu (card, buton, insignă) folosește `--accent` sau mai închis.
5. Fiecare ecran nou se verifică și pe lățime de telefon (sub 900 px): meniul se închide, tabelele derulează în orizontală, câmpurile au 16 px.

## Piese gata de folosit
`.card`, `.btn` (`btn-primary`, `btn-outline`, `btn-tint`, `btn-small`), `.st` (stări: `st-gri`, `st-galben`, `st-portocaliu`, `st-verde`), `.tabs` (segmente), `.bara-filtre`, `.table` în `.table-wrap`, `.pl-cards` cu `Tile` (cadran cu iconiță), `.alert` (`alert-err`, `alert-ok`, `alert-info`), `.camp` (câmp de formular), `.dl` (listă etichetă-valoare), `.cronologie`, `.plx-hero` (cardul roșu de sus, folosit la Acasă dirijor).

## Porumbelul din meniul lateral

- Meniul alb are porumbelul Cantus Mundi mare, roșu, la 9% opacitate (`public/brand/porumbel-meniu.png`, opacitatea e coaptă în imagine), ancorat jos-dreapta și tăiat de margine (`right -96px, bottom -60px, înălțime 440px`), în spatele meniului.
- Bannerul de sus din Acasă (dirijor) e un tutorial: apare doar până la primul cor confirmat, apoi dispare definitiv.
