import { describe, it, expect } from 'vitest';
import { horsNormes } from '../src/views/ecos-docs.js';
import { svgEcg } from '../src/lib/ecg.js';
import { DOCS_ECOS } from '../src/data/ecos/documents.js';
import { trouverStation } from '../src/data/ecos/index.js';

describe('documents ECOS', () => {
  it('repère les valeurs hors normes', () => {
    expect(horsNormes('128', '135-145')).toBe('B');
    expect(horsNormes('1 450', '< 60')).toBe('H');
    expect(horsNormes('0,61', '> 0,70')).toBe('B');
    expect(horsNormes('4,6', '3,5-5,0')).toBe('');
    expect(horsNormes('+++', 'négatif')).toBe('H');
    expect(horsNormes('négatif', 'négatif')).toBe('');
  });
  it('dessine un ECG 12 dérivations', () => {
    const s = svgEcg({ fc: 92, rythme: 'sinus', st: { II: 3 } });
    expect(s.startsWith('<svg')).toBe(true);
    for (const d of ['aVR', 'V6']) expect(s).toContain(`>${d}<`);
    expect(s).not.toContain('NaN');
  });
  it('chaque document est rattaché à une station existante', () => {
    for (const [id, d] of Object.entries(DOCS_ECOS)) {
      expect(trouverStation(id), id).toBeTruthy();
      for (const doc of [...(d.candidat || []), ...(d.examinateur || [])]) {
        expect(['ecg', 'bio', 'cr', 'ordo', 'atb', 'texte', 'courbe', 'audio']).toContain(doc.type);
        if (doc.type === 'ecg') expect(svgEcg(doc.ecg)).not.toContain('NaN');
      }
    }
  });
});
