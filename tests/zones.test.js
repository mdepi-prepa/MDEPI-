// @vitest-environment jsdom
// Questions à zone à pointer (QZONE) : géométrie, barème, import QTI.
import { describe, it, expect } from 'vitest';
import { dansZone, pointsZone, lireReperes, ecrireReperes, zoneDepuisQti, zoneValide, zonesTouchees } from '../src/lib/zones.js';
import { points, pointsPonderes } from '../src/lib/bareme.js';
import { parsePackage, versDossiers } from '../src/lib/qti.js';
import { renommerImages, imagesUtilisees } from '../src/lib/qcm.js';

describe('zones', () => {
  const rect = { forme: 'rect', x: 10, y: 20, l: 30, h: 10 };
  const ell = { forme: 'ellipse', cx: 50, cy: 50, rx: 10, ry: 5 };
  const tri = { forme: 'poly', points: [[0, 0], [20, 0], [0, 20]] };
  it('repère dans un rectangle, une ellipse, un polygone (bords compris)', () => {
    expect(dansZone([10, 20], rect)).toBe(true);
    expect(dansZone([40, 30], rect)).toBe(true);
    expect(dansZone([41, 30], rect)).toBe(false);
    expect(dansZone([59, 50], ell)).toBe(true);
    expect(dansZone([50, 56], ell)).toBe(false);
    expect(dansZone([5, 5], tri)).toBe(true);
    expect(dansZone([15, 15], tri)).toBe(false);
    expect(dansZone([5, 5], { forme: 'poly', points: [[0, 0], [1, 1]] })).toBe(false);
    expect(dansZone([5, 5], { forme: 'cercle' })).toBe(false);
  });
  it('lit et écrit les repères « x,y;x,y » (hors image ignorés)', () => {
    expect(lireReperes('12.5,40;60,70.2')).toEqual([[12.5, 40], [60, 70.2]]);
    expect(lireReperes('')).toEqual([]);
    expect(lireReperes('120,5;5,5;a,b')).toEqual([[5, 5]]);
    expect(ecrireReperes([[12.34, 99.99], [-3, 101]])).toBe('12.3,100;0,100');
  });
  it('barème : zones touchées ÷ attendues ; trop de repères = 0 ; une zone ne compte qu’une fois', () => {
    const c = { zones: [rect, ell] };
    expect(pointsZone('20,25;50,50', c, {})).toBe(1);
    expect(pointsZone('20,25', c, {})).toBe(0.5);
    expect(pointsZone('20,25;21,25', c, {})).toBe(0.5);
    expect(pointsZone('90,90;50,50', c, {})).toBe(0.5);
    expect(pointsZone('20,25;50,50;1,1', c, {})).toBe(0);
    expect(pointsZone('', c, {})).toBe(0);
    expect(pointsZone('50,50', c, { nb_reponses: 1 })).toBe(1); // une zone parmi deux possibles
    expect(pointsZone('50,50', { zones: [] }, {})).toBe(0);
    expect(zonesTouchees([[20, 25], [21, 25], [50, 50]], c.zones)).toEqual([0, -1, 1]);
  });
  it('dans la note : coefficient, neutralisée, annulée', () => {
    const q = { type: 'QZONE', nb_reponses: 2, coefficient: 2 };
    const c = { zones: [rect, ell] };
    expect(points(q, c, { texte: '20,25' })).toBe(0.5);
    expect(pointsPonderes(q, c, { texte: '20,25' })).toBe(1);
    expect(pointsPonderes({ ...q, statut: 'neutralisee' }, c, {})).toBe(2);
    expect(pointsPonderes({ ...q, statut: 'annulee' }, c, { texte: '20,25;50,50' })).toBe(0);
  });
  it('zones QTI en pixels → pourcentages', () => {
    expect(zoneDepuisQti('rect', '20,40,120,90', 200, 100, 'H1')).toEqual({ id: 'H1', forme: 'rect', x: 10, y: 40, l: 50, h: 50 });
    expect(zoneDepuisQti('circle', '100,50,20', 200, 100)).toEqual({ id: '', forme: 'ellipse', cx: 50, cy: 50, rx: 10, ry: 20 });
    expect(zoneDepuisQti('poly', '0,0,100,0,0,50,0,0', 200, 100)).toEqual({ id: '', forme: 'poly', points: [[0, 0], [50, 0], [0, 50]] });
    expect(zoneDepuisQti('default', '', 200, 100)).toBe(null);
    expect(zoneDepuisQti('rect', '1,2,3', 200, 100)).toBe(null);
  });
  it('zone dessinée à l’envers (vers le haut à gauche) remise à l’endroit ; trop petite refusée', () => {
    expect(zoneValide({ id: 'a', forme: 'rect', x: 50, y: 50, l: -20, h: -10 })).toEqual({ id: 'a', forme: 'rect', x: 30, y: 40, l: 20, h: 10 });
    expect(zoneValide({ forme: 'rect', x: 50, y: 50, l: 0.1, h: 20 })).toBe(null);
    expect(zoneValide({ forme: 'ellipse', cx: 'x' })).toBe(null);
  });
});

const ITEM_HOTSPOT = `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="HOTSPOT_1" title="Radio" adaptive="false" timeDependent="false">
  <responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="identifier">
    <correctResponse><value>H1</value><value>H3</value></correctResponse>
  </responseDeclaration>
  <itemBody>
    <p>Patient de 25 ans, douleur thoracique brutale.</p>
    <hotspotInteraction responseIdentifier="RESPONSE" maxChoices="2">
      <prompt>Pointez le pneumothorax et la ligne pleurale.</prompt>
      <object type="image/png" data="images/radio.png" width="400" height="200"/>
      <hotspotChoice identifier="H1" shape="rect" coords="40,20,120,100"/>
      <hotspotChoice identifier="H2" shape="circle" coords="300,100,30"/>
      <hotspotChoice identifier="H3" shape="poly" coords="200,0,240,0,220,40"/>
    </hotspotInteraction>
  </itemBody>
  <modalFeedback outcomeIdentifier="FEEDBACK" identifier="COMMENT_QUESTION" showHide="show"><p>Hyperclarté apicale droite.</p></modalFeedback>
</assessmentItem>`;

const ITEM_POINT = `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="POINT_1" title="ECG">
  <responseDeclaration identifier="R" cardinality="single" baseType="point">
    <areaMapping defaultValue="0">
      <areaMapEntry shape="ellipse" coords="50,25,10,5" mappedValue="1"/>
      <areaMapEntry shape="rect" coords="0,0,10,10" mappedValue="0"/>
    </areaMapping>
  </responseDeclaration>
  <itemBody>
    <selectPointInteraction responseIdentifier="R" maxChoices="1">
      <prompt>Pointez l'onde P.</prompt>
      <object type="image/svg+xml" data="ecg.svg"/>
    </selectPointInteraction>
  </itemBody>
</assessmentItem>`;

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50"/></svg>';

describe('import QTI des zones à pointer', async () => {
  const res = await parsePackage({
    'hotspot.xml': ITEM_HOTSPOT,
    'point.xml': ITEM_POINT,
    'images/radio.png': new Blob(['png'], { type: 'image/png' }),
    'ecg.svg': new Blob([SVG], { type: 'image/svg+xml' }),
  });
  const [d] = versDossiers(res.questions);
  it('hotspotInteraction : zones justes = bonnes réponses, en % de l’image ; consigne gardée', () => {
    expect(res.msgs[0].m).toMatch(/2 questions importables sur 2/);
    const q = d.questions.find((x) => x.qti_id === 'HOTSPOT_1');
    expect(q.type).toBe('QZONE');
    expect(q.image_zone).toBe('qcm-img:images/radio.png');
    expect(q.nb_reponses).toBe(2);
    expect(q.correction.zones).toEqual([
      { id: 'H1', forme: 'rect', x: 10, y: 10, l: 20, h: 40 },
      { id: 'H3', forme: 'poly', points: [[50, 0], [60, 0], [55, 20]] },
    ]);
    expect(q.enonce).toMatch(/Pointez le pneumothorax/);
    expect(q.enonce).not.toMatch(/hotspot|object/i);
    expect(q.correction.commentaire).toMatch(/Hyperclarté/);
  });
  it('selectPointInteraction : zones = areaMapping positif ; taille lue dans le SVG', () => {
    const q = d.questions.find((x) => x.qti_id === 'POINT_1');
    expect(q.nb_reponses).toBe(1);
    expect(q.correction.zones).toEqual([{ id: 'Z1', forme: 'ellipse', cx: 50, cy: 50, rx: 10, ry: 10 }]);
  });
  it('l’image de la zone est envoyée avec le QCM et renommée dans le stockage', () => {
    expect(imagesUtilisees([d], res.images).sort()).toEqual(['ecg.svg', 'images/radio.png']);
    const [r] = renommerImages([d], { 'images/radio.png': 'qcm/s/0-radio.png' });
    expect(r.questions.find((x) => x.qti_id === 'HOTSPOT_1').image_zone).toBe('qcm-img:qcm/s/0-radio.png');
  });
  it('sans zone juste ou sans image : signalée, pas importée', async () => {
    const r = await parsePackage({ 'h.xml': ITEM_HOTSPOT.replace(/<correctResponse>.*<\/correctResponse>/s, '') , 'images/radio.png': new Blob(['x']) });
    expect(versDossiers(r.questions)).toEqual([]);
    expect(r.msgs.some((m) => /zone à pointer non importée \(aucune zone juste/.test(m.m))).toBe(true);
    const r2 = await parsePackage({ 'h.xml': ITEM_HOTSPOT });
    expect(r2.msgs.some((m) => /non importée \(image introuvable\)/.test(m.m))).toBe(true);
  });
});
