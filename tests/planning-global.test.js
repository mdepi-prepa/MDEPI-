import { describe, it, expect } from 'vitest';
import { estEnLigne, sallesDeLaSemaine } from '../src/views/planning-global.js';

describe('planning global par salle', () => {
  it('reconnaît les épreuves en ligne (masquées)', () => {
    expect(estEnLigne('En ligne')).toBe(true);
    expect(estEnLigne(' en ligne ')).toBe(true);
    expect(estEnLigne('90 rue Sainte-Cécile')).toBe(false);
    expect(estEnLigne('')).toBe(false);
  });
  it('affiche toujours les 3 salles, puis les autres lieux, jamais « En ligne »', () => {
    const s = sallesDeLaSemaine([{ salle: 'En ligne' }, { salle: 'Faculté' }, { salle: '' }, { salle: '94 rue Sainte-Cécile' }]);
    expect(s).toEqual(['94 rue Sainte-Cécile', '90 rue Sainte-Cécile', '106 rue Sainte-Cécile', 'Faculté', 'Lieu non précisé']);
  });
});
