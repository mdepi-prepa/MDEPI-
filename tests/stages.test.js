// Onglet Stages : synthèse des avis et calcul des scores médicaux.
import { describe, it, expect } from 'vitest';
import { rappelEvaluation, syntheseAvis, libelleDateAvis, comparerDates, verifierAvis, listePourPromo, avisParService } from '../src/lib/stages.js';
import { SCORES, trouverScore, calculerScore, interpreterScore, maximumScore, calculerQTc, interpreterQTc, formuleRetenue, calculerGrossesse, interpreterGrossesse } from '../src/lib/scores.js';
import { STAGES_DEMO } from '../src/data/demo-stages.js';

describe('évaluations de stage', () => {
  it('note moyenne, nombre d’avis et date du dernier (dates partielles des guides)', () => {
    const s = syntheseAvis([{ note: 8, date: '2025' }, { note: 9, date: '2025-03' }, { note: null, date: null }, { note: 6.5, date: '2024-12' }]);
    expect(s).toEqual({ nombre: 4, moyenne: 7.8, nbNotes: 3, derniere: '2025-03' });
    expect(syntheseAvis([])).toEqual({ nombre: 0, moyenne: null, nbNotes: 0, derniere: null });
    expect(comparerDates('2026-11-02', '2026-11') > 0).toBe(true);
  });
  it('dates lisibles', () => {
    expect(libelleDateAvis('2026-11-12')).toBe('12 nov. 2026');
    expect(libelleDateAvis('2025-06')).toBe('juin 2025');
    expect(libelleDateAvis('2025')).toBe('2025');
    expect(libelleDateAvis(null)).toBe('date inconnue');
  });
  it('avis rangés par service, du plus récent au plus ancien', () => {
    const m = avisParService([{ cle: 'a', date: '2024' }, { cle: 'a', date: '2026-01-02' }, { cle: 'b', date: null }]);
    expect(m.get('a').map((x) => x.date)).toEqual(['2026-01-02', '2024']);
  });
  it('formulaire : note de 0 à 10, mois de fin et avis général obligatoires', () => {
    const ok = { cle: 'x', note: 0, periode: '2026-11', champs: { avis: 'Bien' } };
    expect(verifierAvis(ok)).toBe('');
    expect(verifierAvis({ ...ok, note: null })).toMatch(/note/);
    expect(verifierAvis({ ...ok, periode: '' })).toMatch(/mois/);
    expect(verifierAvis({ ...ok, champs: { avis: ' ' } })).toMatch(/Avis général/);
  });
  it('chaque promo voit sa liste (la D1 celle des D2)', () => {
    expect(['D1', 'D2', 'D3', 'D4', null].map(listePourPromo)).toEqual(['D2', 'D2', 'D3', 'D4', 'D2']);
  });
  it('données des guides : chaque poste et chaque avis renvoient à un service connu', () => {
    const { services, listes, avis } = STAGES_DEMO;
    for (const l of Object.values(listes)) for (const p of l.postes) expect(services[p.cle], p.cle).toBeTruthy();
    for (const a of avis) expect(services[a.cle], a.cle).toBeTruthy();
    for (const a of avis) if (a.note != null) expect(a.note >= 0 && a.note <= 10).toBe(true);
  });
});

describe('rappel d’évaluation après la fin d’un stage', () => {
  const rot = [{ numero: 1, debut: '2026-09-16', fin: '2026-11-08' }, { numero: 2, debut: '2026-11-09', fin: '2027-01-03' }];
  it('pendant 3 jours après la fin, pas pendant le stage ni après', () => {
    expect(rappelEvaluation(rot, [], '2026-11-08')).toBe(null);
    expect(rappelEvaluation(rot, [], '2026-11-09')?.numero).toBe(1);
    expect(rappelEvaluation(rot, [], '2026-11-11')?.numero).toBe(1);
    expect(rappelEvaluation(rot, [], '2026-11-12')).toBe(null);
    expect(rappelEvaluation(rot, [], '2027-01-05')?.numero).toBe(2);
    expect(rappelEvaluation([], [], '2027-01-05')).toBe(null);
  });
  it('disparaît dès une évaluation faite depuis le début de ce stage', () => {
    expect(rappelEvaluation(rot, ['2026-10-01'], '2026-11-10')).toBe(null);
    expect(rappelEvaluation(rot, ['2026-09-01'], '2026-11-10')?.numero).toBe(1);
    expect(rappelEvaluation(rot, ['2026-11-07'], '2027-01-05')?.numero).toBe(2);
  });
  it('calendriers 2026-2027 chargés pour D2, D3 et D4', () => {
    for (const p of ['D2', 'D3', 'D4']) {
      const r = STAGES_DEMO.listes[p].rotations;
      expect(r.length).toBeGreaterThan(3);
      r.forEach((x, i) => {
        expect(x.debut < x.fin).toBe(true);
        if (i) expect(r[i - 1].fin < x.debut).toBe(true);
      });
    }
  });
});

describe('scores médicaux', () => {
  const total = (id, rep) => calculerScore(trouverScore(id), rep).total;
  it('identifiants uniques, critères bien formés', () => {
    expect(new Set(SCORES.map((s) => s.id)).size).toBe(SCORES.length);
    for (const s of SCORES) {
      if (s.calcul) continue; // calculateurs à saisie (QTc, grossesse)
      expect(s.criteres.length).toBeGreaterThan(0);
      expect(s.interpreter || s.paliers?.length).toBeTruthy();
    }
  });
  it('CHA2DS2-VASc : le sexe féminin seul ne fait pas anticoaguler', () => {
    const s = trouverScore('cha2ds2-vasc');
    expect(interpreterScore(s, 1, { sc: true })[0]).toBe('ok');
    expect(interpreterScore(s, 2, { sc: true })[0]).toBe('moyen');
    expect(interpreterScore(s, 3, { sc: true })[0]).toBe('grave');
    expect(interpreterScore(s, 2, {})[0]).toBe('grave');
    expect(maximumScore(s)).toBe(9);
  });
  it('Glasgow de 3 à 15 ; ≤ 8 = coma grave', () => {
    const s = trouverScore('glasgow');
    expect(total('glasgow', { y: 0, v: 0, m: 0 })).toBe(15);
    expect(total('glasgow', { y: 3, v: 4, m: 5 })).toBe(3);
    expect(interpreterScore(s, 8)[0]).toBe('grave');
    expect(interpreterScore(s, 9)[0]).toBe('moyen');
    expect(calculerScore(s, { y: 0 }).complet).toBe(false);
  });
  it('Wells EP : demi-points et paliers', () => {
    const s = trouverScore('wells-ep');
    expect(total('wells-ep', { fc: true, immo: true })).toBe(3);
    expect(interpreterScore(s, 1.5)[0]).toBe('ok');
    expect(interpreterScore(s, 6)[0]).toBe('moyen');
    expect(interpreterScore(s, 6.5)[0]).toBe('grave');
  });
  it('Wells TVP et Mac Isaac : points négatifs', () => {
    expect(total('wells-tvp', { alt: true })).toBe(-2);
    expect(interpreterScore(trouverScore('wells-tvp'), -2)[0]).toBe('ok');
    expect(total('mcisaac', { t: true, toux: true, age: 1 })).toBe(1);
  });
  it('Child-Pugh : classes A, B, C', () => {
    const s = trouverScore('child-pugh');
    expect(interpreterScore(s, 5)[1]).toMatch(/Classe A/);
    expect(interpreterScore(s, 9)[1]).toMatch(/Classe B/);
    expect(interpreterScore(s, 10)[1]).toMatch(/Classe C/);
  });
  it('QTc : quatre formules, FC ou RR', () => {
    // FC 60 : RR = 1 s, toutes les formules rendent le QT mesuré.
    expect(calculerQTc({ qt: 400, fc: 60 })).toEqual({ fc: 60, rr: 1000, bazett: 400, fridericia: 400, framingham: 400, hodges: 400 });
    // FC 100 : RR = 0,6 s.
    const r = calculerQTc({ qt: 360, fc: 100 });
    expect(r.bazett).toBe(465); // 360 / √0,6
    expect(r.fridericia).toBe(427); // 360 / ∛0,6
    expect(r.framingham).toBe(422); // 360 + 154 × 0,4
    expect(r.hodges).toBe(430); // 360 + 1,75 × 40
    expect(calculerQTc({ qt: 360, rr: 600 })).toEqual(r);
    expect(calculerQTc({ qt: 400, fc: '' , rr: '' })).toBeNull();
    expect(calculerQTc({ qt: 50, fc: 60 })).toBeNull();
    expect(calculerQTc({ qt: 400, fc: 400 })).toBeNull();
  });
  it('QTc : Bazett entre 60 et 90 /min, Fridericia ailleurs ; seuils homme/femme', () => {
    expect(formuleRetenue(calculerQTc({ qt: 400, fc: 75 }))).toBe('bazett');
    expect(formuleRetenue(calculerQTc({ qt: 360, fc: 100 }))).toBe('fridericia');
    expect(formuleRetenue(calculerQTc({ qt: 440, fc: 50 }))).toBe('fridericia');
    expect(interpreterQTc(455, 'h')[0]).toBe('moyen');
    expect(interpreterQTc(455, 'f')[0]).toBe('ok');
    expect(interpreterQTc(470, 'f')[0]).toBe('moyen');
    expect(interpreterQTc(500)[0]).toBe('grave');
    expect(interpreterQTc(330)[0]).toBe('moyen');
    expect(interpreterQTc(420)[0]).toBeNull();
  });
  it('Grossesse : terme à 41 SA, cycle, échographie', () => {
    const g = calculerGrossesse({ ddr: '2026-01-01', jour: '2026-03-12' });
    expect(g.debut).toBe('2026-01-15');
    expect(g.terme).toBe('2026-10-15'); // DDR + 287 j
    expect(g.sa).toEqual({ semaines: 10, jours: 0 });
    expect(g.congeDebut).toBe('2026-09-03');
    // Cycle de 32 jours : tout est décalé de 4 jours.
    const g32 = calculerGrossesse({ ddr: '2026-01-01', cycle: 32, jour: '2026-03-12' });
    expect(g32.debut).toBe('2026-01-19');
    expect(g32.sa).toEqual({ semaines: 9, jours: 3 });
    // Datation échographique.
    expect(calculerGrossesse({ debut: '2026-01-15', jour: '2026-03-12' }).terme).toBe('2026-10-15');
    // Passage d'année bissextile et dates invalides.
    expect(calculerGrossesse({ ddr: '2027-06-01', jour: '2027-06-01' }).terme).toBe('2028-03-14');
    expect(calculerGrossesse({ ddr: '2026-02-30', jour: '2026-03-12' })).toBeNull();
    expect(calculerGrossesse({ ddr: '', jour: '2026-03-12' })).toBeNull();
    expect(calculerGrossesse({ ddr: '2026-01-01', cycle: 60, jour: '2026-03-12' })).toBeNull();
  });
  it('Grossesse : jalons et interprétation', () => {
    const g = calculerGrossesse({ ddr: '2026-01-01', jour: '2026-03-21' }); // 11 SA + 2 j
    const t1 = g.jalons[0];
    expect([t1.du, t1.au, t1.etat]).toEqual(['2026-03-19', '2026-04-08', 'encours']);
    expect(g.jalons.find((j) => j.libelle.startsWith('Échographie du 2e')).etat).toBe('avenir');
    expect(interpreterGrossesse(77)[1]).toMatch(/1er trimestre/);
    expect(interpreterGrossesse(200)[1]).toMatch(/3e trimestre/);
    expect(interpreterGrossesse(259)[0]).toBe('ok');
    expect(interpreterGrossesse(287)[0]).toBe('moyen');
    expect(interpreterGrossesse(294)[0]).toBe('grave');
    expect(interpreterGrossesse(-1)[0]).toBeNull();
  });
});
