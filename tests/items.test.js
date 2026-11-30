import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { programmePour, planifier, valider, recaler, etape, aReviser, semaine, revisionsSemaine, bilanMatiere, messagePlanification, lireListing, lireXlsx, ajouterJours, ecartJours, quand, numeroCourt, chercher, enregistrerItem, supprimerItem } from '../src/lib/items.js';

const AUJ = '2026-11-29';

describe('révisions J0, J7, J30', () => {
  it('valider la J0 programme la J7 (+7 j) et la J30 (+30 j)', () => {
    let r = planifier('152', '2026-11-27');
    expect(etape(r)).toBe(0);
    r = valider(r, AUJ);
    expect(r).toMatchObject({ j0: AUJ, j0_fait: AUJ, j7: '2026-12-06', j30: '2026-12-29' });
    expect(etape(r)).toBe(1);
  });
  it('J7 faite en retard : la J30 reste 30 jours après la J0, jamais avant demain', () => {
    let r = valider(planifier('1', '2026-10-01'), '2026-10-01');
    r = valider(r, '2026-10-20');
    expect(r.j30).toBe('2026-10-31');
    r = valider(valider(planifier('2', '2026-10-01'), '2026-10-01'), '2026-11-15');
    expect(r.j30).toBe('2026-11-16');
    expect(etape(valider(r, '2026-11-16'))).toBe(3);
  });
  it('recaler change la date de l’étape en cours', () => {
    const r = valider(planifier('1', '2026-11-01'), '2026-11-01');
    expect(recaler(r, '2026-11-30').j7).toBe('2026-11-30');
    expect(etape(null)).toBe(null);
  });
  it('liste du jour : retards puis aujourd’hui, un item en double compté une fois', () => {
    const items = [
      { cle: '203', matiere: 'Cardio', nom: 'Dyspnée', ordre: 0 },
      { cle: '203', matiere: 'Pneumo', nom: 'Dyspnée', ordre: 1 },
      { cle: '152', matiere: 'Cardio', nom: 'Endocardite', ordre: 2 },
      { cle: '9', matiere: 'Cardio', nom: 'Plus tard', ordre: 3 },
    ];
    const revs = new Map([
      ['203', planifier('203', AUJ)],
      ['152', valider(planifier('152', '2026-11-20'), '2026-11-20')],
      ['9', planifier('9', '2026-12-02')],
    ]);
    const l = aReviser(items, revs, AUJ);
    expect(l.map((x) => [x.item.cle, x.etape, x.retard])).toEqual([
      ['152', 1, true],
      ['203', 0, false],
    ]);
    expect(semaine(revs, AUJ)).toEqual([2, 0, 0, 1, 0, 0, 0]);
    const js = revisionsSemaine(items, revs, AUJ);
    expect(js.map((j) => j.length)).toEqual(semaine(revs, AUJ));
    expect(js[0].map((x) => x.item.cle)).toEqual(['152', '203']);
    expect(js[3].map((x) => [x.item.cle, x.etape, x.retard])).toEqual([['9', 0, false]]);
    expect(bilanMatiere(items.slice(2), revs)).toEqual({ n: 2, j0: 1, planifies: 2, termines: 0 });
    expect(messagePlanification({ n: 4, planifies: 0 })).toBe('Aucune révision planifiée');
    expect(messagePlanification({ n: 4, planifies: 1 })).toBe('Planification : 25 %');
    expect(messagePlanification({ n: 4, planifies: 4 })).toBe('Toutes les révisions sont planifiées');
  });
  it('dates', () => {
    expect(ajouterJours('2026-12-30', 3)).toBe('2027-01-02');
    expect(ecartJours('2026-03-28', '2026-03-30')).toBe(2); // passage à l'heure d'été
    expect(quand('2026-11-30', AUJ)).toBe('demain');
    expect(quand('2026-11-26', AUJ)).toBe('il y a 3 j');
    expect(quand('2026-12-06', AUJ)).toBe('dim. 6 déc.');
  });
  it('numéros et recherche', () => {
    expect(numeroCourt('155 / 349')).toBe('155');
    expect(numeroCourt('HC')).toBe('HC');
    const items = [{ nom: 'Œdème de Quincke', numero: '338', matiere: 'Pneumo' }, { nom: 'Asthme', numero: '188', matiere: 'Pneumo' }];
    expect(chercher(items, 'asthme').length).toBe(1);
    expect(chercher(items, '338')[0].nom).toBe('Œdème de Quincke');
    expect(chercher([{ nom: 'Infections', numero: '155 / 349', matiere: 'Dermato' }], '349').length).toBe(1);
    expect(chercher([{ nom: 'Oxygénothérapie', numero: 'HC', matiere: 'Réa' }], 'hc').length).toBe(1);
    // Ligne incohérente (J0 faite sans date de J7) : ignorée, pas de plantage.
    expect(semaine(new Map([['1', { cle: '1', j0: AUJ, j0_fait: AUJ, j7: null }]]), AUJ)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('lecture du listing Excel', () => {
  const lignes = [
    ['Cardio (3)', 'Nom', 'Numéro', 'A faire impérativement', 'A faire si possible', 'A faire sur le collège indiqué', '1er tour', '2ème tour', '3ème tour', 'Eté'],
    [null, 'Endocardite infectieuse', 152, 'X', null, null, null, null, null, 'X'],
    [null, 'Dyspnée', 203, null, 'x', 'Pneumo'],
    [null, null, 88, null, null, 'ORL'],
    ['Pédiatrie (2)', 'Trisomie 21', 45, 'X'],
    [null, 'Mucoviscidose', 45, 'X (2 chapitres)'],
    [null, 'Oxygénothérapie', 'HC', null, 'x', 'MIR'],
    ['LCAA', 'Tour de Pezel'],
  ];
  it('matières, consignes, clés et alertes', () => {
    const { items, alertes } = lireListing([{ nom: 'Cardio', lignes }, { nom: 'Entraînements', lignes: [['Cardio']] }], 'D2');
    expect(items.map((i) => [i.matiere, i.numero, i.cle, i.priorite, i.college, i.ete])).toEqual([
      ['Cardio', '152', '152', 'imp', '', true],
      ['Cardio', '203', '203', 'poss', 'Pneumo', false],
      ['Pédiatrie', '45', '45-trisomie-21', 'imp', '', false],
      ['Pédiatrie', '45', '45-mucoviscidose', 'imp', '', false],
      ['Pédiatrie', 'HC', 'hc-oxygenotherapie', 'poss', 'MIR', false],
    ]);
    expect(items[3].note).toBe('2 chapitres');
    expect(alertes).toEqual(['Cardio : item 88 sans nom, ignoré.']);
  });
  it('lit un vrai fichier .xlsx (texte partagé, nombres, onglets)', async () => {
    const zip = new JSZip();
    zip.file('xl/workbook.xml', '<workbook><sheets><sheet name="Cardio &amp; pneumo" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file('xl/sharedStrings.xml', '<sst><si><t>Cardio (1)</t></si><si><t>Nom</t></si><si><r><t>Endocardite </t></r><r><t xml:space="preserve">infectieuse</t></r></si><si><t>X</t></si></sst>');
    zip.file(
      'xl/worksheets/sheet1.xml',
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="B2" t="s"><v>2</v></c><c r="C2"><v>152</v></c><c r="D2" t="s"><v>3</v></c><c r="E2" s="1"/></row>' +
        '<row r="3"><c r="B3" t="inlineStr"><is><t>Case décochée</t></is></c><c r="C3"><v>153</v></c><c r="D3" t="b"><v>0</v></c><c r="E3" t="b"><v>1</v></c></row></sheetData></worksheet>'
    );
    const feuilles = await lireXlsx(await zip.generateAsync({ type: 'uint8array' }), JSZip);
    expect(feuilles[0].nom).toBe('Cardio & pneumo');
    const { items } = lireListing(feuilles, 'D2');
    expect(items).toMatchObject([
      { matiere: 'Cardio', nom: 'Endocardite infectieuse', numero: '152', cle: '152', priorite: 'imp' },
      { nom: 'Case décochée', numero: '153', priorite: 'poss' }, // FAUX ne compte pas comme « impératif »
    ]);
  });
});

describe('listes par promo', () => {
  it('D1 = Cardio et Neuro de la D2, D4 = D2 puis D3', () => {
    const l = [
      { promo: 'D3', matiere: 'Pédiatrie', ordre: 0, nom: 'a' },
      { promo: 'D2', matiere: 'Néphro', ordre: 1, nom: 'b' },
      { promo: 'D2', matiere: 'Cardio', ordre: 0, nom: 'c' },
      { promo: 'D2', matiere: 'Neuro', ordre: 2, nom: 'd' },
    ];
    expect(programmePour('D1', l).map((x) => x.nom)).toEqual(['c', 'd']);
    expect(programmePour('D4', l).map((x) => x.nom)).toEqual(['c', 'b', 'd', 'a']);
    expect(programmePour('D3', l).map((x) => x.nom)).toEqual(['a']);
  });
});

describe('modification à la main de la liste (back-office)', () => {
  const liste = [
    { id: 'a', matiere: 'Cardio', ordre: 0, numero: '231', cle: '231', nom: 'Rétrécissement aortique', priorite: 'imp', college: '', ete: false, note: '' },
    { id: 'b', matiere: 'Cardio', ordre: 1, numero: '232', cle: '232', nom: 'Insuffisance cardiaque', priorite: '', college: '', ete: false, note: '' },
    { id: 'c', matiere: 'Pneumo', ordre: 2, numero: '203', cle: '203', nom: 'Opacités', priorite: 'poss', college: '', ete: true, note: '' },
  ];
  const champs = (it, autres = {}) => ({ ...it, ...autres });

  it("garde la clé (et donc les révisions) quand seul l'intitulé ou la consigne change", () => {
    const { items } = enregistrerItem(liste, 'b', champs(liste[1], { nom: 'Insuffisance cardiaque aiguë', priorite: 'imp' }));
    expect(items[1]).toMatchObject({ id: 'b', cle: '232', nom: 'Insuffisance cardiaque aiguë', priorite: 'imp', ordre: 1 });
    expect(items).toHaveLength(3);
  });

  it('nouvelle clé quand le n° change, refus si la matière a déjà cet item', () => {
    expect(enregistrerItem(liste, 'b', champs(liste[1], { numero: '233' })).items[1].cle).toBe('233');
    expect(enregistrerItem(liste, 'b', champs(liste[1], { numero: '231' })).items[1].cle).toBe('231-insuffisance-cardiaque');
    const r = enregistrerItem(liste, null, { matiere: 'cardio', numero: '231', nom: 'Rétrécissement aortique' });
    expect(r.items.find((i) => !i.id)).toMatchObject({ matiere: 'Cardio', cle: '231-retrecissement-aortique' });
  });

  it("ajoute un item à la fin de sa matière, ou d'une nouvelle matière", () => {
    const { items } = enregistrerItem(liste, null, { matiere: 'Cardio', numero: '', nom: 'ECG', priorite: 'coll', college: 'Cardio' });
    expect(items.map((i) => i.nom)).toEqual(['Rétrécissement aortique', 'Insuffisance cardiaque', 'ECG', 'Opacités']);
    expect(items[2]).toMatchObject({ numero: 'HC', cle: 'hc-ecg', ordre: 2 });
    const n = enregistrerItem(liste, null, { matiere: 'Neuro', numero: '334', nom: 'AVC' }).items;
    expect(n[3]).toMatchObject({ matiere: 'Neuro', cle: '334', ordre: 3 });
  });

  it("déplace l'item à la fin de sa nouvelle matière, et refuse un intitulé vide", () => {
    const { items } = enregistrerItem(liste, 'a', champs(liste[0], { matiere: 'Pneumo' }));
    expect(items.map((i) => i.id)).toEqual(['b', 'c', 'a']);
    expect(items[2].cle).toBe('231');
    expect(enregistrerItem(liste, 'a', champs(liste[0], { nom: '  ' })).erreur).toMatch(/intitulé/);
    expect(enregistrerItem(liste, 'zz', champs(liste[0])).erreur).toBeTruthy();
  });

  it('supprime un item et renumérote', () => {
    expect(supprimerItem(liste, 'a').map((i) => [i.id, i.ordre])).toEqual([['b', 0], ['c', 1]]);
  });
});
