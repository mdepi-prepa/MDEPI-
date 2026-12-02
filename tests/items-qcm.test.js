// Items EDN rattachés aux QCM d'entraînement (tag « items »).
import { describe, it, expect } from 'vitest';
import { numerosItem, lireItems, qcmDeItem, libelleItems, memesItems } from '../src/lib/items-qcm.js';
import { seanceDuLot } from '../src/lib/import-lot.js';

describe('items EDN des QCM', () => {
  it('lit les numéros des clés composées', () => {
    expect(numerosItem('109/131')).toEqual([109, 131]);
    expect(numerosItem('118ex')).toEqual([118]);
    expect(numerosItem('HC')).toEqual([]);
  });
  it('lit une saisie libre sans doublon', () => {
    expect(lireItems(' 339, 231 ;339  109/131')).toEqual(['339', '231', '109/131']);
    expect(lireItems('')).toEqual([]);
  });
  it('rapproche QCM et item par numéro', () => {
    const s = { items: ['131', '226'] };
    expect(qcmDeItem(s, '109/131')).toBe(true);
    expect(qcmDeItem(s, '226')).toBe(true);
    expect(qcmDeItem(s, '22')).toBe(false);
    expect(qcmDeItem({ items: ['HC'] }, 'HC')).toBe(true);
    expect(qcmDeItem({}, '339')).toBe(false);
  });
  it('étiquette courte', () => {
    expect(libelleItems(['339'])).toBe('Item 339');
    expect(libelleItems(['1', '2', '3', '4', '5', '6'])).toBe('Items 1, 2, 3, 4 +2');
    expect(libelleItems([])).toBe('');
  });
  it('compare deux listes', () => {
    expect(memesItems(['1', '2'], ['1', '2'])).toBe(true);
    expect(memesItems(undefined, ['1'])).toBe(false);
  });
  it("l'import en lot pose les items sur la séance", () => {
    expect(seanceDuLot({ titre: 'DP', items: ['339', 231] }, { promos: ['D2'] }).items).toEqual(['339', '231']);
    expect(seanceDuLot({ titre: 'DP' }, { promos: ['D2'] }).items).toEqual([]);
  });
});
