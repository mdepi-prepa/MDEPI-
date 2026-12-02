// @vitest-environment jsdom
// Import en lot : un ZIP, plusieurs QCM d'entraînement en accès libre.
import { describe, it, expect } from 'vitest';
import { lireLots, fichiersDuLot, qcmDuLot, seanceDuLot } from '../src/lib/import-lot.js';

const item = (id, bonnes, extra = '', img = '') => `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="${id}" title="${id}" adaptive="false" timeDependent="false" toolName="Theia">
${extra}<responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="identifier"><correctResponse>${bonnes.map((b) => `<value>${id}_${b}</value>`).join('')}</correctResponse></responseDeclaration>
<outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/>
<itemBody><choiceInteraction responseIdentifier="RESPONSE" maxChoices="3"><prompt><p>Énoncé ${id}</p>${img}</prompt>
<simpleChoice identifier="${id}_A">A</simpleChoice><simpleChoice identifier="${id}_B">B</simpleChoice><simpleChoice identifier="${id}_C">C</simpleChoice>
</choiceInteraction></itemBody></assessmentItem>`;
const pool = (titre, ids) => `<?xml version="1.0" encoding="UTF-8"?><testPart xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="POOL"><assessmentSection identifier="S" title="${titre}">${ids.map((i) => `<assessmentItemRef identifier="${i}" href="${i}.xml"><weight identifier="WEIGHT" value="1"/></assessmentItemRef>`).join('')}</assessmentSection></testPart>`;

const fichiers = {
  'lots.json': JSON.stringify([
    { dossier: '001_DP', titre: 'DP2-Conf Cardio 09/01', matiere: 'Cardiologie', type: 'DP', questions: 2 },
    { dossier: '002_QI', titre: 'QI · Cardio Conf Wk 09/01', matiere: 'Cardiologie', type: 'QI', questions: 1 },
  ]),
  '001_DP/T1.xml': item('T1', ['A', 'B'], '<responseDeclaration identifier="FATAL_RESPONSES" cardinality="multiple"><correctResponse><value>T1_C</value></correctResponse></responseDeclaration>', '<p><img src="../media/a.jpg" alt="Image"/></p>'),
  '001_DP/T2.xml': item('T2', ['C']),
  '001_DP/pool.xml': pool('DP2-Conf Cardio 09/01', ['T1', 'T2']),
  '002_QI/T3.xml': item('T3', ['B']),
  'media/a.jpg': new Blob(['x'], { type: 'image/jpeg' }),
};

describe('import en lot', () => {
  it('lit lots.json', async () => {
    const r = await lireLots(fichiers);
    expect(r.lots.map((l) => l.dossier)).toEqual(['001_DP', '002_QI']);
    expect((await lireLots({})).erreur).toMatch(/lots\.json/);
    expect((await lireLots({ 'lots.json': '[{}]' })).erreur).toMatch(/dossier/);
  });

  it('isole les fichiers d’un lot (avec les images communes)', () => {
    expect(Object.keys(fichiersDuLot(fichiers, '002_QI')).sort()).toEqual(['002_QI/T3.xml', 'media/a.jpg']);
  });

  it('un DP devient un QCM d’un dossier, avec sa matière, son image et ses inacceptables', async () => {
    const { lots } = await lireLots(fichiers);
    const q = await qcmDuLot(fichiers, lots[0]);
    expect(q.nb).toBe(2);
    expect(q.dossiers).toHaveLength(1);
    expect(q.dossiers[0].titre).toBe('DP2-Conf Cardio 09/01');
    expect(q.dossiers[0].matiere).toBe('Cardiologie');
    expect(q.dossiers[0].questions[0].correction.inacceptables).toEqual(['T1_C']);
    expect(q.dossiers[0].questions[1].type).toBe('QRU');
    expect(Object.keys(q.images)).toEqual(['media/a.jpg']);
    const qi = await qcmDuLot(fichiers, lots[1]);
    expect(qi.nb).toBe(1);
    expect(qi.dossiers[0].titre).toBe('Questions isolées');
  });

  it('séance en accès libre : ni groupe, ni Zoom, entraînement par défaut', () => {
    const debut = new Date('2026-12-02T20:00:00Z');
    const s = seanceDuLot({ titre: 'X', matiere: 'Neurologie' }, { promos: ['D2'], debut });
    expect(s).toMatchObject({ titre: 'X', matiere: 'Neurologie', epreuve: true, categorie: 'entrainement', groupes: [], promos: ['D2'], lieu: 'En ligne', zoom_url: null });
    expect(new Date(s.fin) > new Date(s.debut)).toBe(true);
  });
});
