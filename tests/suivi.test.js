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

  it("année en cours seulement, et pas d'absence avant l'ajout à la liste des inscrits", () => {
    const etudiants = [
      { email: 'a', prenom: 'Alice', nom: 'Arnaud', promo: 'D1', groupe_id: 'g1', inscrit_le: '2026-09-01T08:00:00Z' },
      { email: 'n', prenom: 'Noé', nom: 'Nouveau', promo: 'D1', groupe_id: 'g1', inscrit_le: '2026-11-20T08:00:00Z' },
    ];
    const epreuves = [
      { id: 'x-old', serie: 'OLD', promos: ['D1'], groupes: [], debut: '2026-06-10T08:00:00Z' }, // année d'avant
      { id: 'x-oct', serie: 'OCT', promos: ['D1'], groupes: [], debut: '2026-10-10T08:00:00Z' },
      { id: 'x-dec', serie: 'DEC', promos: ['D1'], groupes: [], debut: '2026-12-01T08:00:00Z' },
    ];
    const copies = [
      { serie: 'OLD', seance_id: 'x-old', email: 'a', note20: 5 },
      { serie: 'OCT', seance_id: 'x-oct', email: 'a', note20: 12 },
    ];
    const r = calculerSuivi({ etudiants, epreuves, copies, depuis: '2026-08-15T00:00:00Z' });
    expect(r.map((x) => [x.nom, x.epreuves, x.composees, x.absences, x.note_moyenne])).toEqual([
      ['Arnaud', 2, 1, 1, 12],
      ['Nouveau', 1, 0, 1, null],
    ]);
  });
});
