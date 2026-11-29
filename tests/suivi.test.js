import { describe, it, expect } from 'vitest';
import { calculerSuivi } from '../src/lib/suivi.js';

describe('calculerSuivi (mode démo, même règle que suivi_etudiants)', () => {
  it('rang moyen dans la promo, absences, ordre alphabétique du nom', () => {
    const etudiants = [
      { email: 'z', prenom: 'Zoé', nom: 'Zola', promo: 'D1', groupe_id: 'g1' },
      { email: 'c', prenom: 'Chloé', nom: 'colin', promo: 'D1', groupe_id: 'g1' },
      { email: 'a', prenom: 'Alice', nom: 'Arnaud', promo: 'D1', groupe_id: 'g1' },
      { email: 'b', prenom: 'Bob', nom: 'Blanc', promo: 'D1', groupe_id: 'g2' },
      { email: 'd', prenom: 'Dan', nom: 'Dupont', promo: 'D2', groupe_id: null },
    ];
    const epreuves = [
      { serie: 'S', promos: ['D1'], groupes: ['g1'] },
      { serie: 'S', promos: ['D1'], groupes: ['g2'] },
      { serie: 'T', promos: ['D1'], groupes: [] },
    ];
    const copies = [
      { serie: 'S', email: 'a', note20: 20 },
      { serie: 'S', email: 'c', note20: 0 },
      { serie: 'S', email: 'b', note20: 20 },
      { serie: 'T', email: 'a', note20: 0 },
      { serie: 'T', email: 'b', note20: 20 },
      { serie: 'T', email: 'inconnu', note20: 20 },
    ];
    const r = calculerSuivi({ etudiants, epreuves, copies });
    expect(r.map((x) => [x.nom, x.epreuves, x.composees, x.absences, x.rang_moyen, x.effectif_moyen, x.note_moyenne])).toEqual([
      ['Arnaud', 2, 2, 0, 1.5, 3, 10],
      ['Blanc', 2, 2, 0, 1, 3, 20],
      ['colin', 2, 1, 1, 3, 3, 0],
      ['Zola', 2, 0, 2, null, null, null],
      ['Dupont', 0, 0, 0, null, null, null],
    ]);
  });
});
