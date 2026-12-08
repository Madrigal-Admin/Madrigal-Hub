#!/usr/bin/env python3
"""
Pregătește fișierele CSV pentru listele oficiale: localități (SIRUTA) și instituții (rețeaua școlară).

Se rulează o dată pe an (SIRUTA) și la începutul fiecărui an școlar (rețeaua școlară), nu din aplicație.
Rezultatul se încarcă în Supabase (Table Editor > Import data from CSV), vezi README.

Utilizare:
  python3 pregateste_liste.py --siruta SIRUTA.xls --retea retea-scolara.xlsx --iesire folder_iesire

Fișiere de intrare:
  SIRUTA.xls          din arhiva SIRUTA publicată de INS (foaia cu coloanele SIRUTA, DENLOC, JUD, SIRSUP, TIP, NIV, MED)
  retea-scolara.xlsx  exportul „Rețea școlară” (SIIIR), cu antetul pe rândul 4

Ieșire: localitati.csv și institutii.csv (UTF-8).
"""
import argparse
import csv
import re
import sys
import unicodedata
from pathlib import Path

import pandas as pd

# Județele din platformă, în ordinea în care au fost create prin migrarea 0004 (id = poziția, de la 1).
# Migrarea 0006 verifică la rulare că ordinea din baza de date este aceeași.
JUDETE = [
    ('Alba', 'AB'), ('Arad', 'AR'), ('Argeș', 'AG'), ('Bacău', 'BC'), ('Bihor', 'BH'), ('Bistrița-Năsăud', 'BN'),
    ('Botoșani', 'BT'), ('Brașov', 'BV'), ('Brăila', 'BR'), ('București', 'B'), ('Buzău', 'BZ'), ('Caraș-Severin', 'CS'),
    ('Călărași', 'CL'), ('Cluj', 'CJ'), ('Constanța', 'CT'), ('Covasna', 'CV'), ('Dâmbovița', 'DB'), ('Dolj', 'DJ'),
    ('Galați', 'GL'), ('Giurgiu', 'GR'), ('Gorj', 'GJ'), ('Harghita', 'HR'), ('Hunedoara', 'HD'), ('Ialomița', 'IL'),
    ('Iași', 'IS'), ('Ilfov', 'IF'), ('Maramureș', 'MM'), ('Mehedinți', 'MH'), ('Mureș', 'MS'), ('Neamț', 'NT'),
    ('Olt', 'OT'), ('Prahova', 'PH'), ('Satu Mare', 'SM'), ('Sălaj', 'SJ'), ('Sibiu', 'SB'), ('Suceava', 'SV'),
    ('Teleorman', 'TR'), ('Timiș', 'TM'), ('Tulcea', 'TL'), ('Vaslui', 'VS'), ('Vâlcea', 'VL'), ('Vrancea', 'VN'),
]
ID_DUPA_ABREVIERE = {abr: i + 1 for i, (_, abr) in enumerate(JUDETE)}

CEDILA = str.maketrans({'ş': 'ș', 'Ş': 'Ș', 'ţ': 'ț', 'Ţ': 'Ț'})
PARTICULE = {'de', 'la', 'din', 'pe', 'în', 'cu', 'lui', 'sub', 'și', 'a', 'peste', 'cel', 'cea'}


def curata(text):
    return unicodedata.normalize('NFC', str(text)).translate(CEDILA).strip()


def titlu(text):
    """MUNICIPIUL ALBA IULIA -> Municipiul Alba Iulia; particulele rămân cu litere mici."""
    cuvinte = curata(text).lower().split(' ')
    rezultat = []
    for i, c in enumerate(cuvinte):
        if i > 0 and c in PARTICULE:
            rezultat.append(c)
        else:
            rezultat.append('-'.join(p[:1].upper() + p[1:] for p in c.split('-')))
    return ' '.join(rezultat)


def tip_parinte(cod_tip):
    # TIP în SIRUTA: 1, 4, 9 = municipiu; 2 = oraș; 3 = comună
    return {'1': 'municipiu', '4': 'municipiu', '9': 'municipiu', '2': 'oraș', '3': 'comună'}.get(str(cod_tip), '')


def nume_parinte(denumire, cod_tip):
    d = curata(denumire)
    for prefix in ('MUNICIPIUL ', 'ORAȘ ', 'COMUNA '):
        if d.upper().startswith(prefix):
            d = d[len(prefix):]
    return titlu(d)


def localitati(cale_siruta, iesire):
    s = pd.read_excel(cale_siruta, dtype=str).fillna('')
    # JUD din SIRUTA -> abrevierea județului (din coloana JUD, găsită prin nivelul 1 al listei)
    judete_siruta = s[s.NIV == '1']
    # SIRUTA nu are abrevieri în această foaie: folosim fișierul JUDET.DBF doar la verificare; aici potrivim după nume.
    def norm(t):
        t = unicodedata.normalize('NFD', t.lower())
        return re.sub(r'[^a-z]', '', t.encode('ascii', 'ignore').decode())
    nume_judet = {norm(n): abr for n, abr in JUDETE}
    jud_id = {}
    for r in judete_siruta.itertuples():
        nume = re.sub(r'^JUDE[ȚŢT]UL\s+', '', curata(r.DENLOC).upper())
        nume = nume.replace('MUNICIPIUL ', '')
        abr = nume_judet.get(norm(nume))
        if abr:
            jud_id[r.JUD] = ID_DUPA_ABREVIERE[abr]
    if len(jud_id) != len(JUDETE):
        sys.exit(f'Nu am putut potrivi toate județele: {len(jud_id)} din {len(JUDETE)}')

    parinti = {r.SIRUTA: (r.DENLOC, r.TIP) for r in s[s.NIV == '2'].itertuples()}
    randuri = []
    for r in s[s.NIV == '3'].itertuples():
        den_p, tip_p = parinti.get(r.SIRSUP, ('', ''))
        randuri.append({
            'siruta': r.SIRUTA,
            'nume': titlu(r.DENLOC),
            'judet_id': jud_id[r.JUD],
            'nume_parinte': nume_parinte(den_p, tip_p),
            'tip_parinte': tip_parinte(tip_p),
            'mediu': 'urban' if r.MED == '1' else 'rural',
            'activ': 'true',
        })
    scrie(iesire / 'localitati.csv', randuri)
    return {int(r['siruta']): r['judet_id'] for r in randuri}


def institutii(cale_retea, judet_dupa_siruta, iesire):
    x = pd.read_excel(cale_retea, header=3, dtype=str).fillna('')
    randuri = []
    for r in x.to_dict('records'):
        siruta = re.sub(r'\.0$', '', r['Cod SIRUTA unitate'])
        if not siruta or int(siruta) not in judet_dupa_siruta:
            sys.exit(f"Cod SIRUTA necunoscut pentru unitatea {r['Cod SIIIR unitate']}: {siruta}")
        statut = r['Statut unitate'].strip()
        randuri.append({
            'cod_siiir': r['Cod SIIIR unitate'].strip(),
            'denumire': curata(r['Denumire lunga unitate']),
            'denumire_scurta': curata(r['Denumire scurta unitate']),
            'tip': curata(r['Tip unitate']),
            'statut': statut,
            'cod_siiir_pj': r['Cod SIIIR PJ'].strip(),
            'denumire_pj': curata(r['Denumire PJ']) if statut == 'AR' else '',
            'cod_fiscal': r['Cod fiscal'].strip(),
            'judet_id': judet_dupa_siruta[int(siruta)],
            'siruta': siruta,
            'telefon': r['Telefon'].strip(),
            'email': r['Email'].strip().lower(),
            'an_retea': r['An'].strip(),
            'activa': 'true',
            'validata': 'true',
        })
    scrie(iesire / 'institutii.csv', randuri)


def scrie(cale, randuri):
    with open(cale, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(randuri[0].keys()))
        w.writeheader()
        w.writerows(randuri)
    print(f'{cale.name}: {len(randuri)} rânduri')


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--siruta', required=True)
    p.add_argument('--retea', required=True)
    p.add_argument('--iesire', required=True)
    a = p.parse_args()
    out = Path(a.iesire)
    out.mkdir(parents=True, exist_ok=True)
    judet_dupa_siruta = localitati(a.siruta, out)
    institutii(a.retea, judet_dupa_siruta, out)
