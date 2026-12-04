import { describe, it, expect } from 'vitest';
import { empreinteAppareil, libelleAppareil, controleAppareil, MAX_APPAREILS } from '../src/lib/appareil.js';

const env = (userAgent, width = 390, height = 844, dpr = 3) => ({ navigator: { userAgent }, screen: { width, height }, devicePixelRatio: dpr });
const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPHONE_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1';
const MAC_CHROME = (v) => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v} Safari/537.36`;
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const WIN_EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0';

describe('Identité de l’appareil', () => {
  it('Safari, l’app installée et Chrome sur un même iPhone : même appareil', () => {
    const e = empreinteAppareil(env(IPHONE_SAFARI));
    expect(empreinteAppareil(env(IPHONE_APP))).toBe(e);
    expect(empreinteAppareil(env(IPHONE_CHROME))).toBe(e);
    expect(empreinteAppareil(env(IPHONE_SAFARI, 844, 390))).toBe(e); // écran tourné
    expect(empreinteAppareil(env(IPHONE_SAFARI, 430, 932))).not.toBe(e); // autre modèle
  });
  it('une mise à jour du navigateur ne change rien ; un autre navigateur, si', () => {
    const e = empreinteAppareil(env(MAC_CHROME('125.0.1.2'), 1512, 982, 2));
    expect(empreinteAppareil(env(MAC_CHROME('131.0.6778.86'), 1512, 982, 2))).toBe(e);
    expect(empreinteAppareil(env(MAC_SAFARI, 1512, 982, 2))).not.toBe(e);
  });
  it('libellés lisibles', () => {
    expect(libelleAppareil(IPHONE_APP)).toBe('iPhone');
    expect(libelleAppareil(MAC_CHROME('126'))).toBe('Mac · Chrome');
    expect(libelleAppareil(WIN_EDGE)).toBe('PC Windows · Edge');
  });
});

describe('Règle des appareils (mode démo, même règle qu’en SQL)', () => {
  it(`${MAX_APPAREILS} appareils au plus, et une connexion à la fois`, () => {
    const etat = { appareils: [], session: null };
    expect(controleAppareil(etat, { cle: 'a', empreinte: 'A', session: 's1', prendre: true })).toBe('ok');
    expect(controleAppareil(etat, { cle: 'b', empreinte: 'B', session: 's2', prendre: true })).toBe('ok');
    expect(controleAppareil(etat, { cle: 'a', empreinte: 'A', session: 's1' })).toBe('ailleurs');
    expect(controleAppareil(etat, { cle: 'c', empreinte: 'C' })).toBe('ok');
    expect(controleAppareil(etat, { cle: 'd', empreinte: 'D' })).toBe('limite');
    expect(controleAppareil(etat, { cle: 'a2', empreinte: 'A' })).toBe('ok'); // clé perdue, même appareil
    expect(etat.appareils.map((x) => x.cle)).toEqual(['a2', 'b', 'c']);
    // Session en cours fermée : l'appareil suivant reprend la main.
    expect(controleAppareil(etat, { cle: 'a2', session: 's1', sessionVivante: () => false })).toBe('ok');
    expect(etat.session).toBe('s1');
  });
});
