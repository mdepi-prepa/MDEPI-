import { describe, it, expect } from 'vitest';
import { demandeCorrection, propositionsValides, appliquerPropositions, propositionsDemo, texteBrut } from '../src/lib/qroc-ia.js';

const q = { id: 'q1', enonce: '<p>Quel examen&nbsp;demandez-vous ?</p>', dossier: { contexte: '<p>Patient de 60 ans</p>' } };
const corrections = { q1: { reponses_qroc: ['scanner abdominopelvien injecté'], partielles_qroc: [], refusees_qroc: ['IRM'], commentaire: '<b>TDM</b> en urgence' } };
const g = [
  { textes: ['scanner'], mode: 'faux', n: 4 },
  { textes: ['scaner abdominopelvien injecte'], mode: 'approche', n: 1 },
  { textes: ['TDM AP injectée'], mode: 'exact', n: 20 },
  { textes: ['IRM'], mode: 'refusee', n: 2 },
];

describe('correction des QROC par Claude', () => {
  it('texte sans HTML', () => {
    expect(texteBrut('<p>a&nbsp;<b>b</b></p><img src="x">')).toBe('a b [image]');
  });

  it("n'envoie que les réponses à corriger, sans rien d'identifiant", () => {
    const d = demandeCorrection([{ q, g }], corrections);
    expect(d).toHaveLength(1);
    expect(d[0]).toEqual({
      id: 'q1', contexte: 'Patient de 60 ans', enonce: 'Quel examen demandez-vous ?',
      acceptees: ['scanner abdominopelvien injecté'], partielles: [], refusees: ['IRM'], commentaire: 'TDM en urgence',
      reponses: ['scanner', 'scaner abdominopelvien injecte'],
    });
    expect(demandeCorrection([{ q, g: [g[2]] }], corrections)).toEqual([]);
  });

  it('écarte les propositions inventées ou en double', () => {
    const d = demandeCorrection([{ q, g }], corrections);
    const v = propositionsValides(d, {
      q1: [
        { reponse: 'Scanner', decision: 'partielle', raison: 'Incomplet' },
        { reponse: 'scanner', decision: 'juste', raison: 'doublon' },
        { reponse: 'autre chose', decision: 'juste', raison: '' },
        { reponse: 'scaner abdominopelvien injecte', decision: 'bof', raison: '' },
      ],
      q2: [{ reponse: 'x', decision: 'juste' }],
    });
    expect(v).toEqual({ q1: [{ reponse: 'scanner', decision: 'partielle', raison: 'Incomplet' }] });
  });

  it('range chaque réponse validée dans une seule liste', () => {
    const c = appliquerPropositions(corrections.q1, [
      { reponse: 'scanner', decision: 'partielle' },
      { reponse: 'irm', decision: 'juste' },
    ]);
    expect(c).toEqual({ reponses_qroc: ['scanner abdominopelvien injecté', 'irm'], partielles_qroc: ['scanner'], refusees_qroc: [] });
  });

  it('propositions de démonstration', () => {
    const p = propositionsDemo([{ id: 'q1', acceptees: ['scanner abdominopelvien injecté'], reponses: ['scanner injecte abdominopelvien', 'scanner', 'echographie'] }]);
    expect(p.q1.map((x) => x.decision)).toEqual(['juste', 'fausse', 'fausse']);
  });
});
