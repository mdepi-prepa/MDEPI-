import { describe, it, expect } from 'vitest';
import { ranger, propositionsDemo } from '../src/lib/qroc-ia.js';

describe('correction des QROC par Claude', () => {
  it('range chaque réponse dans une seule liste', () => {
    const c = { reponses_qroc: ['scanner abdominopelvien injecté'], partielles_qroc: ['Scanner'], refusees_qroc: ['IRM'] };
    expect(ranger(c, 'irm', 'reponses_qroc')).toEqual({ reponses_qroc: ['scanner abdominopelvien injecté', 'irm'], partielles_qroc: ['Scanner'], refusees_qroc: [] });
    expect(ranger(c, 'scanner', 'refusees_qroc')).toEqual({ reponses_qroc: ['scanner abdominopelvien injecté'], partielles_qroc: [], refusees_qroc: ['IRM', 'scanner'] });
  });

  it('correction simulée du mode démo', () => {
    const p = propositionsDemo([{
      id: 'q1',
      acceptees: ['scanner abdominopelvien injecté', 'Diverticulite'],
      reponses: ['scanner injecte abdominopelvien', 'scanner', 'echographie', 'diveticulite', 'Colite'],
      exemples: { colite: { decision: 'fausse', raison: 'Trop vague.' } },
    }]);
    expect(p.q1.map((x) => x.decision)).toEqual(['juste', 'fausse', 'fausse', 'juste', 'fausse']);
    expect(p.q1[4].raison).toBe('Trop vague.');
  });
});
