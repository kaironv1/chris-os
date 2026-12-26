/* Erfundener Mini-Kleiderschrank im Paketformat 1.0.0 für closet_test.js und v227.py (keine echten Teile). */
const T = (id, type, color, o) => Object.assign({ id, origin: 'photographed', type, brand: 'Musterwerk', color, size: 'M', details: { pattern: 'Uni', shape: 'Regular Fit', style: 'Casual', season: 'Ganzjährig', fabric: '100 % Baumwolle', notes: null },
  care: { wash: '30 °C\nSchonend', dry: 'Kein Trockner', iron: 'Niedrig', bleach: 'Nicht bleichen', dryClean: 'Bitte prüfen', notes: null }, rating: { fit: 'Passt perfekt', quality: 'Sehr gut', enjoyment: 'Sehr gern', comment: null },
  advice: { decision: 'B', reason: 'Sitzt gut.', wear: 'Gerade fallen lassen.', sampleOutfit: null }, mediaIds: [id + 'A', id + 'B', id + 'C'], swatch: null }, o || {});
const rep = (id, type, color, origin, swatch) => T(id, type, color, { origin, brand: null, size: null, details: null, care: null, rating: null, advice: { decision: null, reason: null, wear: 'Beispieltext.', sampleOutfit: null }, mediaIds: [], swatch });
const teile = [
  T('01', 'Hemd', 'Grau'), T('02', 'Hemdjacke', 'Marineblau'), T('03', 'T-Shirt', 'Cremeweiß'), T('04', 'T-Shirt', 'Weiß'), T('05', 'Strickpullover', 'Marineblau'),
  T('06', 'Stoffhose', 'Grau'), T('07', 'Jeans', 'Indigoblau'), T('08', 'Stoffhose', 'Hellbeige', { details: { pattern: 'Uni', shape: 'Elastischer Bund', style: 'Casual', season: 'Ganzjährig', fabric: null, notes: null } }),
  T('09', 'Strickjacke', 'Oliv', { rating: { fit: 'Zu weit', quality: 'Gut', enjoyment: 'Geht so', comment: 'Zu lang <b>an den Ärmeln</b>' }, advice: { decision: 'T', reason: 'Zwei Versuche.', wear: 'Offen.', sampleOutfit: 'T001' } }),
  T('10', 'Hemd', 'Schwarz', { rating: { fit: 'Zu kurz', quality: 'Schlecht', enjoyment: 'Ungern', comment: null }, advice: { decision: 'R', reason: 'Zu kurz.', wear: null, sampleOutfit: null } }),
  rep('11', 'Sakko', 'Marineblau', 'reported', '#223659'), rep('12', 'Businesshemd', 'Weiß', 'reported_type', '#f8f8f6')
];
const s = (id, ...alternatives) => id && ({ itemId: id, alternatives });
let order = 0;
const L = (id, group, occasion, season, outer, top, bottom, o) => Object.assign({ id, order: ++order, group, occasion, season, title: null, rank: null, level: 'Weitere Idee', cluster: id, clusterRepresentative: true, topRatings: group === 'core' ? true : null, tryOnItemId: null, featureId: null,
  slots: { outer, top, bottom }, shirtMode: null, styling: { summary: 'Ruhige Farben.', collarAndSleeves: 'Kragen flach.', hemAndLayers: 'Saum außen.', belt: 'Tipp → G2 Dunkelbraun.', cap: occasion === 'Büro' ? 'Im Büro ohne Cap.' : 'Navy.' },
  accessories: { ownedShoe: 'X', suggestedShoe: 'S1', beltForOwned: 'G2', beltForSuggested: 'G2' } }, o || {});
const outfits = [
  L('O001', 'core', 'Büro', 'Übergang', null, s('01'), s('06'), { rank: 1, title: 'Grau in Grau', shirtMode: 'buttoned_out' }),
  L('O002', 'core', 'Freizeit', 'Übergang', s('02'), s('03', '04'), s('07'), { rank: 2, shirtMode: 'open_out' }),
  L('O003', 'core', 'Büro', 'Kühl', s('05'), s('01'), s('06'), { cluster: 'O004', shirtMode: 'buttoned_out' }),
  L('O004', 'core', 'Büro', 'Kühl', null, s('05'), s('06')),
  L('O005', 'core', 'Freizeit', 'Warm', null, s('03', '04'), s('08'), { accessories: { ownedShoe: 'X', suggestedShoe: 'S1', beltForOwned: null, beltForSuggested: null } }),
  L('T001', 'try_on', 'Freizeit', 'Übergang', s('09'), s('04'), s('07'), { tryOnItemId: '09' }), L('T002', 'try_on', 'Büro', 'Übergang', s('09'), s('04'), s('06'), { tryOnItemId: '09' }),
  L('P001', 'additional_owned', 'Büro', 'Übergang', s('11'), s('12'), s('06'), { featureId: '12', shirtMode: 'business_tucked', accessories: { ownedShoe: 'X', suggestedShoe: 'S1', beltForOwned: null, beltForSuggested: 'G2' } }),
  L('N001', 'purchase', 'Freizeit', 'Übergang', { productId: 'H1' }, s('04'), s('07'), { featureId: 'H1', shirtMode: 'open_out' })
];
const P = (id, category, displayName, kind, o) => Object.assign({ id, category, displayName, model: 'Musterwerk · Dunkelbraun', kind, priceLabel: 'ab 109 €', priceDate: '2026-12-01', fit: 'M testen', url: 'https://example.com/' + id, description: 'Beschreibung.', wear: 'Dazu Jeans.', priority: null, swatch: null }, o || {});
const produkte = [P('S1', 'shoes', 'S1 · Läufer, Taupe', 'Velours-Sneaker'), P('G2', 'belt', 'Gürtel · Velours', 'Gürtel · Velours'), P('H1', 'clothing', 'Overshirt · Oliv', 'Overshirt', { swatch: '#576449', priority: 'Zuerst' })];
const medien = teile.flatMap(t => t.mediaIds.map(m => ({ id: m, itemId: t.id, role: m.slice(-1), kind: 'overview', path: 'fotos/' + m + '.jpg', width: 60, height: 40, sha256: null, original: { archive: 'Original_01.zip', filename: 'IMG_' + m + '.jpg', sha256: null } })));
const profil = { schemaVersion: '1.0.0', datasetId: 'muster', contentDate: '2026-12-01', userReported: { avoid: ['gelbe Hose'], shirtPolicy: { officeCasual: 'outside', officeBusiness: 'tucked' }, footwear: { sizeEU: 43, maxPricePerPairEUR: 100 }, reportedShoeGroups: [{ id: 'X', label: 'Weiße Sneaker', pairs: 2, note: 'Bequem.' }] }, adviceNotConfirmed: { style: 'Schlicht.', silhouette: ['gerade Hosen'], colorsToTest: ['Marine'], fitReferences: { shirts: ['01'] } }, capture: { nextDisplayNumber: '13' } };
const pack = () => JSON.parse(JSON.stringify({ profil, teile, medien, produkte, wechselpaare: { '03': ['03', '04'] }, outfits, 'migration-v1': { O001: 'O001', N001: 'P001', N002: null } }));
module.exports = { pack };
if (require.main === module) process.stdout.write(JSON.stringify(pack()));
