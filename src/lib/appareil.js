// Identité de l'appareil, pour la limite de 3 appareils par étudiant
// (voir controle_appareil dans supabase/schema.sql).
// - clé : tirée au hasard une fois, gardée sur l'appareil ;
// - empreinte : type d'appareil, navigateur, écran, fuseau horaire. Elle
//   retrouve l'appareil quand la clé est perdue (Safari et l'app installée
//   sur le même iPhone ne partagent pas leur stockage, historique effacé…).
//   Les numéros de version sont retirés : une mise à jour du navigateur ne
//   doit pas compter comme un nouvel appareil.
const CLE = 'mdepi-appareil';

const tirer = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${String(Math.random()).slice(2)}`);

export function cleAppareil() {
  try {
    let c = localStorage.getItem(CLE);
    if (!c) {
      c = tirer();
      localStorage.setItem(CLE, c);
    }
    return c;
  } catch {
    return tirer(); // stockage bloqué : l'empreinte prend le relais
  }
}

// Système et navigateur, lus dans l'identification du navigateur.
export function decrireAppareil(ua = '') {
  const systeme = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? /Mobile/.test(ua) ? 'Téléphone Android' : 'Tablette Android'
        : /Windows/.test(ua)
          ? 'PC Windows'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'Mac'
            : /CrOS/.test(ua)
              ? 'Chromebook'
              : /Linux/.test(ua)
                ? 'Linux'
                : 'Appareil';
  const navigateur = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari/.test(ua)
              ? 'Safari'
              : '';
  return { systeme, navigateur };
}

export function libelleAppareil(ua = globalThis.navigator?.userAgent || '') {
  const { systeme, navigateur } = decrireAppareil(ua);
  // Sur iPhone et iPad, l'app installée et Safari sont le même appareil.
  return navigateur && !/^iP/.test(systeme) ? `${systeme} · ${navigateur}` : systeme;
}

export function empreinteAppareil(env = globalThis) {
  const ua = env.navigator?.userAgent || '';
  // Sur iPhone et iPad, le navigateur n'entre pas dans l'empreinte : Safari,
  // Chrome et l'app installée y partagent le même moteur et le même écran.
  const { systeme, navigateur } = decrireAppareil(ua);
  const nav = /^iP/.test(systeme) ? '' : navigateur;
  const s = env.screen || {};
  const [a, b] = [s.width || 0, s.height || 0].sort((x, y) => x - y); // écran tourné : même appareil
  let fuseau = '';
  try {
    fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    /* ignoré */
  }
  // Plateforme seule (entre les premières parenthèses), sans les versions.
  const modele = ((ua.match(/\(([^)]*)\)/) || [])[1] || '').replace(/[\d._]+/g, '#');
  return [systeme, nav, modele, `${a}x${b}`, env.devicePixelRatio || 1, fuseau].join('|');
}

// Nombre d'appareils permis par étudiant (même valeur dans controle_appareil).
export const MAX_APPAREILS = 3;

export const MESSAGES_APPAREIL = {
  limite: `Connexion refusée : votre compte est déjà utilisé sur ${MAX_APPAREILS} appareils, le maximum. Pour en changer, demandez à l'équipe MDEPi de remettre vos appareils à zéro.`,
  ailleurs: 'Vous avez été déconnecté : votre compte vient d\'être ouvert sur un autre appareil (une seule connexion à la fois). Reconnectez-vous pour continuer ici.',
};

// Même règle que controle_appareil (schema.sql), pour le mode démo et les
// tests. etat = { appareils: [{ cle, empreinte, libelle, cree_le, vu_le }],
// session: identifiant de la connexion en cours ou null } (modifié sur place).
// Changer les deux ensemble.
export function controleAppareil(etat, { cle, empreinte = '', libelle = '', session = null, prendre = false, sessionVivante = () => true }, maintenant = new Date().toISOString()) {
  let a = etat.appareils.find((x) => x.cle === cle);
  if (!a && empreinte) a = etat.appareils.filter((x) => x.empreinte === empreinte).sort((x, y) => (y.vu_le > x.vu_le ? 1 : -1))[0];
  if (!a) {
    if (etat.appareils.length >= MAX_APPAREILS) return 'limite';
    etat.appareils.push({ cle, empreinte, libelle: libelle.slice(0, 60), cree_le: maintenant, vu_le: maintenant });
  } else {
    a.cle = cle;
    if (empreinte) a.empreinte = empreinte;
    if (libelle) a.libelle = libelle.slice(0, 60);
    a.vu_le = maintenant;
  }
  if (session == null) return 'ok';
  if (!prendre && etat.session != null && etat.session !== session && sessionVivante(etat.session)) return 'ailleurs';
  etat.session = session;
  return 'ok';
}
