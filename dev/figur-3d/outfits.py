"""Erfundene Outfits für die Werkbank und die Tests der 3D-Figur, aufgebaut wie im Kleiderschrank der App. Figure.spec macht daraus
die Beschreibung für die Figur. „foto“ nennt einen erfundenen Freisteller aus foto.py."""
_n = [0]


def t(cat, label, hex, fit='Regular', **k): _n[0] += 1; return dict(id=f'w{_n[0]}', cat=cat, label=label, hex=hex, fit=fit, **k)


shirt = lambda hex, fit='Regular', **k: t('T-Shirt', k.pop('label', 'T-Shirt'), hex, fit, **k)
jeans = lambda hex='#2F4160', fit='Regular', **k: t('Jeans', 'Jeans', hex, fit, **k)
hose = lambda hex, label='Chino', fit='Regular', **k: t('Stoffhose', label, hex, fit, **k)
sneaker, stiefel = lambda hex='#F1EFEA': t('Sneaker', 'Sneaker', hex), lambda hex='#5A3C28': t('Stiefel', 'Stiefel', hex)
derby, loafer = lambda hex='#4A2E1E': t('Business-Schuhe', 'Schnürschuhe', hex), lambda hex='#5B3A24': t('Loafer', 'Loafer', hex)


def outfit(tops, bottom, shoes=None, outer=None, hint=None, acc=(), open=False): return dict(tops=tops, bottom=bottom, shoes=shoes, outer=outer, outerHint=hint, acc=list(acc), open=open)


KARO, RINGEL = dict(pattern='kariert', hex2='#E6D2B5'), dict(foto='ringel')
OUTFITS = {
    # Mit erfundenen Fotos
    'foto-offen': outfit([shirt('#EFE7D6', foto='ringel'), t('Overshirt', 'Overshirt', '#B4552D', foto='overshirt')], jeans(foto='jeans'), sneaker(), open=True),
    'foto-zu': outfit([t('Overshirt', 'Overshirt', '#B4552D', foto='overshirt')], jeans(foto='jeans'), stiefel('#6B4A30')),
    'foto-kurz': outfit([shirt('#EFE7D6', foto='ringel')], jeans(foto='shorts'), sneaker()),
    'foto-hemd': outfit([t('Hemd', 'Hemd', '#A9C0DC', foto='hemd')], hose('#C9B389', foto='chino'), derby()),
    'foto-hemd-offen': outfit([shirt('#ECEAE4', foto='weiss'), t('Hemd', 'Hemd', '#A9C0DC', foto='hemd')], hose('#C9B389', foto='chino'), sneaker(), open=True),
    'foto-kurzarm': outfit([t('Hemd', 'Kurzarmhemd', '#ECEAE4', foto='weiss')], jeans(foto='shorts'), sneaker()),
    'foto-langarm': outfit([shirt('#27324A', foto='strick')], jeans(foto='jeans'), sneaker()),
    'foto-schwarz': outfit([shirt('#1D1E22', foto='schwarz')], jeans(foto='jeans'), sneaker()),
    'foto-strick': outfit([t('Hemd', 'Hemd', '#A9C0DC', foto='hemd'), t('Pullover', 'Pullover', '#27324A', foto='strick')], hose('#C9B389', foto='chino'), loafer()),
    'foto-rolli': outfit([t('Pullover', 'Rollkragenpullover', '#8C7A62', foto='rolli')], jeans(foto='jeans'), stiefel()),
    'foto-jacke': outfit([shirt('#ECEAE4', foto='weiss'), t('Cardigan', 'Strickjacke', '#5D6248', foto='jacke')], jeans(foto='jeans'), sneaker()),
    'foto-jacke-zu': outfit([t('Cardigan', 'Strickjacke', '#5D6248', foto='jacke')], hose('#C9B389', foto='chino'), loafer()),
    # Alle Arten ohne Foto
    'muster': outfit([shirt('#EFE8DA'), t('Overshirt', 'Overshirt', '#6E7050', texture='dick')], jeans(), sneaker(), open=True),
    'tee': outfit([shirt('#5C6B52')], hose('#C7B08A'), sneaker('#EDEBE6')),
    'tee-weit': outfit([shirt('#2C2F36', 'Oversized')], jeans('#3B4656', 'Relaxed'), sneaker('#23262B')),
    'tee-slim': outfit([shirt('#E9E4D8', 'Slim', print=True)], jeans('#1E232C', 'Slim'), sneaker('#EDEBE6')),
    'tee-lang': outfit([shirt('#8A3B32', label='Longsleeve')], jeans(fit='Slim'), stiefel()),
    'polo': outfit([t('Kragenshirt', 'Polo', '#2F4E85')], hose('#D9CDB4', fit='Slim'), loafer('#6B4327')),
    'hemd-zu': outfit([t('Hemd', 'Streifenhemd', '#BFD0E4', hex2='#5C7FA8', pattern='gestreift')], hose('#3A4250'), derby()),
    'hemd-leinen': outfit([t('Hemd', 'Leinenhemd', '#DAD3C0', 'Relaxed', material=['Leinen'])], hose('#6D7A68', fit='Relaxed'), loafer('#8A6A48')),
    'hemd-offen': outfit([shirt('#F2EFE8'), t('Hemd', 'Karohemd', '#7E3B2E', **KARO)], jeans(fit='Tapered'), sneaker(), open=True),
    'business': outfit([t('Business-Hemd', 'Hemd', '#F4F5F7')], hose('#2B2F3A', 'Anzughose', texture='wollig'), derby('#1E1A18'), acc=[t('Gürtel', 'Gürtel', '#2A1D15')]),
    'overshirt-zu': outfit([t('Overshirt', 'Overshirt', '#5E6B4A', texture='Cord')], jeans('#20242C'), stiefel('#3A2A20')),
    'pulli': outfit([t('Hemd', 'Hemd', '#E8ECF1'), t('Pullover', 'Pullover', '#6B2E35')], hose('#8C8577'), derby('#5A3A24')),
    'pulli-weit': outfit([shirt('#F0EDE4'), t('Pullover', 'Pullover', '#B98A4E', 'leicht oversized', texture='grob')], jeans('#39465A', 'Relaxed'), stiefel('#3A2A20')),
    'pulli-v': outfit([t('Business-Hemd', 'Hemd', '#DCE6F0'), t('Pullover', 'Pullover mit V-Ausschnitt', '#39465C', texture='fein')], hose('#5A5F68', 'Stoffhose'), loafer('#2C1C12')),
    'rolli': outfit([t('Pullover', 'Rollkragenpullover', '#E4DCCB', texture='grob')], hose('#39352F', 'Cordhose', texture='Cord'), stiefel('#6A4A2E')),
    'hoodie': outfit([t('Pullover', 'Hoodie', '#7D858C')], jeans('#2A3140', 'Tapered'), sneaker()),
    'hoodie-jacke': outfit([shirt('#F1EEE6'), t('Pullover', 'Hoodie', '#8E9499'), t('Jacke', 'Jeansjacke', '#4A648C')], hose('#2B2D33'), sneaker()),
    'hoodie-mantel': outfit([shirt('#F1EEE6'), t('Pullover', 'Hoodie', '#B9B3A6')], jeans(), sneaker(), t('Mantel', 'Wollmantel', '#2B3140', material=['Wolle'])),
    'troyer': outfit([t('Pullover', 'Troyer', '#2F5046', texture='gerippt')], hose('#B9A47F'), sneaker('#D8D2C6')),
    'cardigan': outfit([shirt('#F1EEE6'), t('Cardigan', 'Cardigan', '#7A6A55')], jeans('#27324A'), loafer()),
    'sakko': outfit([t('Business-Hemd', 'Hemd', '#F3F4F6'), t('Sakko', 'Sakko', '#2C3850', material=['Wolle'])], hose('#8E9298', 'Anzughose'), derby('#3A2417'), acc=[t('Gürtel', 'Gürtel', '#3A2417')]),
    'sakko-tee': outfit([shirt('#22262E'), t('Sakko', 'Sakko', '#8B8371', material=['Wolle'])], hose('#2B2F38', fit='Slim'), sneaker()),
    'jeansjacke': outfit([shirt('#F0ECE2'), t('Jacke', 'Jeansjacke', '#4A648C')], hose('#2B2D33'), sneaker()),
    'bomber': outfit([shirt('#D9D4C8'), t('Jacke', 'Bomberjacke', '#3C4634')], jeans(fit='Slim'), sneaker('#2A2C30')),
    'field': outfit([t('Pullover', 'Pullover', '#C9BFA8', texture='fein'), t('Jacke', 'Fieldjacket', '#6C6A4A')], jeans('#1F2937'), stiefel('#5F4128')),
    'stepp': outfit([shirt('#EFEBE1'), t('Jacke', 'Steppjacke', '#28344A')], hose('#C2AD86'), sneaker()),
    'zipjacke': outfit([shirt('#E9E5DB'), t('Jacke', 'Lederjacke', '#4B3526')], jeans(), stiefel('#2B2320')),
    'mantel': outfit([t('Pullover', 'Rollkragen', '#D8CFBE', texture='fein')], hose('#23272F', 'Stoffhose'), derby('#2A1C14'), t('Mantel', 'Wollmantel', '#8A6F4E', material=['Wolle'])),
    'trench': outfit([t('Hemd', 'Hemd', '#E7EDF4'), t('Pullover', 'Pullover', '#41506A')], jeans('#2F3644'), loafer('#3B2618'), t('Mantel', 'Trenchcoat', '#C3AE86')),
    'daune': outfit([t('Pullover', 'Pullover', '#A9A294')], jeans(), stiefel('#6B4A2E'), t('Winterjacke', 'Daunenjacke', '#22304A'), acc=[t('Mütze', 'Mütze', '#A3402E'), t('Schal', 'Schal', '#6F7680')]),
    'parka': outfit([shirt('#E9E5DB'), t('Pullover', 'Pullover', '#8B3A34')], jeans('#1D2230'), stiefel('#3A2A1E'), t('Winterjacke', 'Parka', '#4B5540')),
    'hinweis': outfit([t('Hemd', 'Hemd', '#E8ECF1'), t('Pullover', 'Pullover', '#6B2E35')], hose('#8C8577'), derby('#5A3A24'), hint='Mantel'),
    'dazu': outfit([shirt('#F2F0EA')], hose('#5E6B7B', 'Shorts'), sneaker('#C9C4B8'), acc=[t('Kappe', 'Kappe', '#2F4E85'), t('Uhr', 'Uhr', '#5B3A24')]),
    'schal': outfit([t('Overshirt', 'Overshirt', '#59627A', material=['Wolle'])], hose('#3A3F47', 'Cordhose', texture='Cord'), derby('#6A4326'), acc=[t('Schal', 'Schal', '#B5533C', hex2='#E7D9BF', pattern='kariert')]),
    'punkte': outfit([t('Hemd', 'Hemd', '#27324A', hex2='#E8E2D2', pattern='gepunktet')], hose('#C9BCA2', fit='Tapered'), loafer('#4A2E1E')),
    'rippe': outfit([t('Kragenshirt', 'Strickpolo', '#6A4A3A', hex2='#C9A98A', texture='gerippt')], hose('#22262E', 'Stoffhose'), loafer('#2A1C14')),
}
