// @vitest-environment jsdom
// Démarrage de l'app (src/main.js) quand le serveur ne répond pas : on ne doit
// ni montrer l'écran de connexion à quelqu'un qui est connecté, ni déconnecter
// un étudiant en pleine épreuve parce que le réseau a sauté.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const profil = { id: 'u1', prenom: 'Camille', role: 'etudiant', promo: 'D2', groupe_id: null, actif: true };
const attendre = (ms = 30) => new Promise((ok) => setTimeout(ok, ms));

// Faux serveur : « session » est rejouée à chaque appel.
function faux(session) {
  const api = {
    mode: 'supabase',
    changement: null,
    session,
    surChangement: (cb) => (api.changement = cb),
    seances: async () => [],
    annonces: async () => [],
    annoncesLues: async () => new Set(),
    planningGlobal: async () => [],
    marquerLues: async () => {},
  };
  return api;
}
async function demarrer(api) {
  vi.resetModules();
  vi.doMock('../src/data/index.js', () => ({ creerBackend: async () => api }));
  await import('../src/main.js');
  await attendre();
}
const app = () => document.getElementById('app');

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.clear();
  location.hash = '';
  window.scrollTo = () => {};
});

describe('démarrage de l’app', () => {
  it('pas de session : écran de connexion', async () => {
    await demarrer(faux(async () => null));
    expect(app().querySelector('.onglets-connexion')).not.toBeNull();
  });

  it('connecté : accueil', async () => {
    await demarrer(faux(async () => ({ profil })));
    expect(app().querySelector('.coquille')).not.toBeNull();
    expect(app().textContent).toMatch(/Bonjour Camille/);
  });

  it('connecté mais serveur injoignable : écran d’attente, pas l’écran de connexion', async () => {
    await demarrer(faux(async () => {
      throw new Error('Pas de connexion internet.');
    }));
    expect(app().textContent).toMatch(/Pas de connexion/);
    expect(app().textContent).toMatch(/Réessayer/);
    expect(app().querySelector('.onglets-connexion')).toBeNull();
  });

  it('réseau coupé pendant une « reconnexion » silencieuse : on reste connecté', async () => {
    let coupe = false;
    const api = faux(async () => {
      if (coupe) throw new Error('Serveur injoignable (https://x.supabase.co). Détail : Failed to fetch');
      return { profil };
    });
    await demarrer(api);
    coupe = true;
    await api.changement('SIGNED_IN');
    await attendre();
    expect(app().querySelector('.coquille')).not.toBeNull();
    expect(app().querySelector('.onglets-connexion')).toBeNull();
  });

  it('vraie déconnexion : retour à l’écran de connexion', async () => {
    let connecte = true;
    const api = faux(async () => (connecte ? { profil } : null));
    await demarrer(api);
    connecte = false;
    await api.changement('SIGNED_OUT');
    await attendre();
    expect(app().querySelector('.onglets-connexion')).not.toBeNull();
  });

  it('code accepté mais mot de passe refusé : connecté, emmené dans Mon compte avec le message', async () => {
    let connecte = false;
    // Profil lu après la connexion : plus lent que le refus du mot de passe
    // (le message d'erreur arrive alors que l'écran de connexion est encore là).
    const api = faux(async () => (connecte ? (await attendre(20), { profil }) : null));
    api.envoyerCode = async () => {};
    api.groupes = async () => [];
    api.connexionParCode = async () => {
      // Comme Supabase : la connexion est signalée pendant la vérification du
      // code, avant l'enregistrement du mot de passe (qui échoue ici).
      connecte = true;
      api.changement('SIGNED_IN');
      const err = new Error("Vous êtes connecté, mais le mot de passe n'a pas été enregistré (refusé). Choisissez-le dans Mon compte.");
      err.connecte = true;
      throw err;
    };
    await demarrer(api);
    app().querySelector('[data-onglet="premiere"]').click();
    const fEmail = app().querySelector('[data-parcours="premiere"] [data-etape="email"]');
    fEmail.querySelector('[name=email]').value = 'camille@ex.fr';
    fEmail.requestSubmit();
    await attendre();
    const fCode = app().querySelector('[data-parcours="premiere"] [data-etape="code"]');
    fCode.querySelector('[name=code]').value = '123456';
    fCode.querySelector('[name=mdp]').value = 'motdepasse1';
    fCode.querySelector('[name=mdp2]').value = 'motdepasse1';
    fCode.requestSubmit();
    await attendre(60);
    expect(location.hash).toBe('#/profil');
    expect(app().textContent).toMatch(/Mon compte|Mot de passe/);
    expect(document.querySelector('.toast.erreur')?.textContent).toMatch(/pas été enregistré/);
  });
});
