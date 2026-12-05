// Point d'entrée de l'app : connexion, navigation entre les écrans.
import './styles.css';
import { creerBackend } from './data/index.js';
import { html } from './lib/html.js';
import { icones } from './lib/icones.js';
import { logoCompact, logoPouls, logoSymbole } from './lib/logo.js';
import { couleurPromo } from './lib/promos.js';
import { estEquipe } from './lib/acces.js';
import { MESSAGES_APPAREIL } from './lib/appareil.js';
import { vueConnexion } from './views/connexion.js';
import { vueAccueil } from './views/accueil.js';
import { vuePlanning } from './views/planning.js';
import { vueEpreuves } from './views/epreuves.js';
import { vueSeance } from './views/seance.js';
import { vueAnnonces } from './views/annonces.js';
import { vueCartes, vueFiche } from './views/cartes.js';
import { vueProfil } from './views/profil.js';
import { vueAdmin } from './views/admin/index.js';
import { vueAdminComptes } from './views/admin/comptes.js';
import { vueAdminSeances, vueAdminSeance } from './views/admin/seances.js';
import { vueAdminAnnonces } from './views/admin/annonces.js';
import { vueAdminFiches } from './views/admin/fiches.js';
import { vueAdminEpreuves } from './views/admin/epreuves.js';
import { vueAdminLot } from './views/admin/lot.js';
import { vuePassage, vueMaCorrection, reprendreEnvois } from './views/passage.js';
import { vueEntrainement, vueRejouer, envoyerScoresEnAttente } from './views/entrainement.js';
// ECOS : 354 stations et 356 fiches (plus d'un mégaoctet) chargées seulement
// quand on ouvre l'onglet, pas à chaque ouverture de l'app.
const ecos = (nom) => async (app, params) => (await import('./views/ecos.js'))[nom](app, params);
import { arreterFiles, erreurReseau } from './lib/envoi.js';
import { vueAdminQcm, vueAdminCorrige, vueAdminResultats, vueAdminCopie, vueAdminQroc } from './views/admin/qcm.js';
import { vueAdminSaisie } from './views/admin/saisie.js';
import { vueProgres } from './views/progres.js';
import { vueItems, vueItemsMatieres, vueItemsMatiere, vueItemsChercher, vueItem } from './views/items.js';
import { vueAdminItems } from './views/admin/items.js';
import { vueAdminSuivi } from './views/admin/suivi.js';
import { vueStages, vueStage, vueStageEvaluer, vueScores, vueScore } from './views/stages.js';

// Table des écrans : #/chemin → fonction d'affichage.
const ROUTES = [
  ['accueil', vueAccueil],
  ['planning', vuePlanning],
  ['planning/replays', (app) => vuePlanning(app, { onglet: 'replays' })],
  ['seance/:id', vueSeance],
  ['epreuves', vueEpreuves],
  ['epreuve/:id', vuePassage],
  ['epreuve/:id/correction', vueMaCorrection],
  ['annonces', vueAnnonces],
  ['entrainement', vueEntrainement],
  ['entrainement/item/:item', vueEntrainement],
  ['entrainement/:id', vueRejouer],
  ['ecos', ecos('vueEcos')],
  ['ecos/sdd', ecos('vueEcosSdd')],
  ['ecos/sdd/:n', ecos('vueEcosSddFiche')],
  ['ecos/matiere/:cle', ecos('vueEcosMatiere')],
  ['ecos/station/:id', ecos('vueEcosStation')],
  ['cartes', vueCartes],
  ['cartes/lisa', (app) => vueCartes(app, { onglet: 'lisa' })],
  ['fiche/:id', vueFiche],
  ['progres', vueProgres],
  ['items', vueItems],
  ['items/matieres', vueItemsMatieres],
  ['items/matiere/:matiere', vueItemsMatiere],
  ['items/chercher', vueItemsChercher],
  ['item/:cle', vueItem],
  ['stages', vueStages],
  ['stages/liste/:promo', vueStages],
  ['stages/scores', vueScores],
  ['stage/:cle', vueStage],
  ['stage/:cle/evaluer', vueStageEvaluer],
  ['score/:id', vueScore],
  ['profil', vueProfil],
  ['admin', vueAdmin, 'equipe'],
  ['admin/comptes', vueAdminComptes, 'admin'],
  ['admin/seances', vueAdminSeances, 'equipe'],
  ['admin/seances/:id', vueAdminSeance, 'equipe'],
  ['admin/seances/copie/:copie', (app, p) => vueAdminSeance(app, { id: 'nouvelle', ...p }), 'equipe'],
  ['admin/epreuves', vueAdminEpreuves, 'equipe'],
  ['admin/epreuves/nouvelle', (app) => vueAdminSeance(app, { id: 'nouvelle', epreuve: true }), 'equipe'],
  ['admin/epreuves/lot', vueAdminLot, 'equipe'],
  ['admin/epreuves/:id/qcm', vueAdminQcm, 'equipe'],
  ['admin/epreuves/:id/saisie', vueAdminSaisie, 'equipe'],
  ['admin/epreuves/:id/corrige', vueAdminCorrige, 'equipe'],
  ['admin/epreuves/:id/resultats', vueAdminResultats, 'equipe'],
  ['admin/epreuves/:id/qroc', vueAdminQroc, 'equipe'],
  ['admin/epreuves/:id/copie/:user', vueAdminCopie, 'equipe'],
  ['admin/annonces', vueAdminAnnonces, 'admin'],
  ['admin/fiches', vueAdminFiches, 'equipe'],
  ['admin/items', vueAdminItems, 'equipe'],
  ['admin/suivi', vueAdminSuivi, 'equipe'],
];

// Adresse mal formée (« %E0 » tapé ou coupé) : gardée telle quelle plutôt que
// de bloquer l'affichage.
const decoder = (t) => {
  try {
    return decodeURIComponent(t);
  } catch {
    return t;
  }
};

function trouverRoute(chemin) {
  for (const [motif, vue, acces] of ROUTES) {
    const a = motif.split('/');
    const b = chemin.split('/');
    if (a.length !== b.length) continue;
    const params = {};
    if (a.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decoder(b[i])), true) : p === b[i]))) {
      return { vue, params, acces, motif };
    }
  }
  return null;
}

// Menu latéral, en groupes séparés par une ligne (demande de julien du
// 29/11/2026 ; groupe Stages ajouté le 30/11/2026).
const GROUPES_MENU = [
  [
    ['accueil', 'Accueil', icones.accueil],
    ['planning', 'Planning', icones.planning],
  ],
  [
    ['epreuves', 'Épreuves', icones.epreuve],
    ['entrainement', 'Entraînement', icones.entrainement],
    ['ecos', 'ECOS', icones.ecos],
    ['progres', 'Progrès', icones.progres],
  ],
  [
    ['cartes', 'Cartes', icones.cartes],
    ['items', 'EDN Tracker', icones.tracker],
  ],
  [['stages', 'Stages', icones.stage]],
];

// Menu replié (icônes seules) sur ordinateur : choix gardé sur l'appareil.
const CLE_REPLIE = 'mdepi-menu-replie';
function menuReplie() {
  try {
    return localStorage.getItem(CLE_REPLIE) === '1';
  } catch {
    return false;
  }
}

function navigation(app, actif) {
  const equipe = estEquipe(app.profil);
  const lien = (cle, libelle, icone) => html`<a href="#/${cle}" class="nav-lien${actif === cle ? ' actif' : ''}" title="${libelle}" ${actif === cle ? html`aria-current="page"` : ''}>
      ${icone(22)}<span class="nav-libelle">${libelle}</span></a>`;
  return html`<nav class="nav" id="menu" aria-label="Navigation principale">
    <div class="nav-marque">
      <a href="#/accueil" class="nav-signature" aria-label="MDEPi, accueil">
        <span class="nav-trace">${logoSymbole()}</span>
        <span class="nav-nom">MDEPi</span>
        <span class="nav-sous">Prépa EDN · Marseille</span>
        <span class="nav-logo-mini">${logoPouls()}</span>
      </a>
      <button type="button" class="nav-fermer" data-menu-fermer aria-label="Fermer le menu">${icones.fermer(20)}</button>
    </div>
    <div class="nav-groupes">
      ${GROUPES_MENU.map((g) => html`<div class="nav-groupe">${g.map(([c, l, i]) => lien(c, l, i))}</div>`)}
    </div>
    <div class="nav-bas">
      ${equipe ? lien('admin', 'Back-office', icones.outils) : ''}
      ${lien('profil', 'Mon compte', icones.reglages)}
      <button type="button" class="nav-lien nav-replier" data-menu-replier title="Replier le menu" aria-label="Replier ou déplier le menu">
        ${icones.menu(22)}<span class="nav-libelle">Replier</span></button>
    </div>
  </nav>`;
}

// Barre du haut sur téléphone : bouton menu + logo.
function barreMobile() {
  return html`<header class="barre-mobile">
    <button type="button" class="btn-menu" data-menu-ouvrir aria-label="Ouvrir le menu" aria-controls="menu" aria-expanded="false">${icones.menu(22)}</button>
    <a href="#/accueil" class="barre-logo" aria-label="Accueil">${logoCompact()}</a>
  </header>`;
}

// Tiroir du téléphone. Ouvert : le reste de la page est inerte (Tab reste dans
// le menu) ; fermé par l'utilisateur : le focus revient au bouton menu.
function ouvrirMenu(ouvert, rendreFocus = false) {
  const etaitDedans = !!document.activeElement?.closest?.('#menu');
  document.body.classList.toggle('menu-ouvert', ouvert);
  const bouton = racine.querySelector('[data-menu-ouvrir]');
  bouton?.setAttribute('aria-expanded', String(ouvert));
  for (const el of racine.querySelectorAll('#contenu, .barre-mobile')) el.inert = ouvert;
  if (ouvert) racine.querySelector('#menu .nav-lien')?.focus();
  else if (rendreFocus && etaitDedans && getComputedStyle(bouton || document.body).display !== 'none') bouton?.focus();
}

const racine = document.getElementById('app');

const app = {
  api: null,
  profil: null,
  apresConnexion: null, // écran à ouvrir juste après la connexion (sinon l'accueil)
  refus: null, // connexion refusée (appareils) : message affiché par l'écran de connexion
  naviguer(chemin) {
    if (location.hash === '#/' + chemin) afficher();
    else location.hash = '#/' + chemin;
  },
  // garderDefilement : on reste au même endroit de la page (case cochée en bas de liste…).
  rafraichir: (garderDefilement = false) => afficher(garderDefilement),
  message(texte, type = 'info', duree = 3200) {
    // Un seul message d'information à la fois (sinon ils s'empilent au même
    // endroit, illisibles) ; un message d'erreur reste jusqu'au bout.
    document.querySelectorAll('.toast:not(.erreur)').forEach((x) => x.remove());
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.setAttribute('role', 'status');
    t.textContent = texte;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('visible'), 10);
    setTimeout(() => {
      t.classList.remove('visible');
      setTimeout(() => t.remove(), 300);
    }, duree);
  },
};

let numeroAffichage = 0;

async function afficher(garderDefilement = false) {
  const n = ++numeroAffichage;
  const defilement = garderDefilement === true ? window.scrollY : 0;
  const chemin = location.hash.replace(/^#\/?/, '') || 'accueil';

  if (!app.profil) {
    const vue = await vueConnexion(app);
    if (n !== numeroAffichage) return;
    // Conteneur neuf à chaque affichage : les clics branchés par l'écran
    // précédent disparaissent avec lui (voir plus bas).
    const hote = document.createElement('div');
    hote.style.display = 'contents';
    hote.innerHTML = String(vue.html);
    racine.replaceChildren(hote);
    vue.monter?.(hote);
    return;
  }

  const route = trouverRoute(chemin) || trouverRoute('accueil');
  const refuse = (route.acces === 'equipe' && !estEquipe(app.profil)) || (route.acces === 'admin' && app.profil.role !== 'admin');
  const onglet = route.motif.startsWith('admin') ? 'admin' : route.motif.split('/')[0].replace(/^seance$/, 'planning').replace(/^epreuve$/, 'epreuves').replace(/^fiche$/, 'cartes').replace(/^item$/, 'items').replace(/^(stage|score)$/, 'stages');

  // Accent : couleur de la promo, bleu pétrole de la charte pour l'équipe.
  document.documentElement.style.setProperty('--accent', app.profil.promo ? couleurPromo(app.profil.promo) : '#0b7fa3');
  if (!racine.querySelector('.coquille')) {
    racine.innerHTML = `<div class="coquille">${barreMobile()}<div class="nav-place"></div><div class="voile-menu" data-menu-fermer></div><main id="contenu" tabindex="-1"></main></div>`;
  }
  racine.querySelector('.coquille').classList.toggle('replie', menuReplie());
  racine.querySelector('.nav-place').innerHTML = String(navigation(app, onglet));
  ouvrirMenu(false);

  let vue;
  try {
    vue = refuse
      ? { html: html`<div class="page"><h1>Accès réservé</h1><p>Cette page est réservée à l'équipe MDEPi.</p></div>` }
      : await route.vue(app, route.params);
  } catch (e) {
    console.error(e);
    vue = { html: html`<div class="page"><h1>Oups</h1><p class="erreur">${e.message}</p><button class="btn" onclick="location.reload()">Réessayer</button></div>` };
  }
  if (n !== numeroAffichage) return;
  // Chaque écran reçoit une zone <main> neuve. Sa fonction « monter » y branche
  // ses clics : si l'on gardait la même zone d'un écran à l'autre, ces
  // branchements s'accumuleraient et un clic serait traité plusieurs fois, par
  // d'anciens écrans aussi (double confirmation, réponse d'épreuve renvoyée
  // avec une valeur périmée…).
  const ancien = racine.querySelector('#contenu');
  const contenu = ancien.cloneNode(false);
  contenu.classList.toggle('large', route.motif.startsWith('admin'));
  contenu.innerHTML = String(vue.html);
  ancien.replaceWith(contenu);
  vue.monter?.(contenu);
  if (vue.titre) document.title = `${vue.titre} – MDEPi`;
  window.scrollTo(0, defilement);
}

// Connexion refusée (4e appareil, ou compte ouvert sur un autre appareil) :
// message dans l'écran de connexion déjà affiché, sinon gardé pour lui.
function signalerRefus(message) {
  const zone = racine.querySelector('.connexion .erreur');
  if (zone) {
    zone.textContent = message;
    zone.hidden = false;
  } else app.refus = message;
}

// Une seule connexion à la fois : l'étudiant qui s'est connecté sur un autre
// appareil est déconnecté ici. Vérifié au retour sur l'app, puis toutes les
// deux minutes tant qu'elle est affichée. Sans réseau, on ne fait rien.
function surveillerSession() {
  let enCours = false;
  const verifier = async () => {
    if (enCours || app.profil?.role !== 'etudiant' || document.visibilityState === 'hidden') return;
    enCours = true;
    try {
      if (!(await app.api.sessionEnCours()) && app.profil) {
        app.refus = MESSAGES_APPAREIL.ailleurs;
        // La déconnexion relance l'affichage (écran de connexion, avec le message).
        await app.api.deconnexion(false);
      }
    } catch {
      app.refus = null; // réseau coupé : on réessaiera
    } finally {
      enCours = false;
    }
  };
  document.addEventListener('visibilitychange', verifier);
  window.addEventListener('focus', verifier);
  setInterval(verifier, 120000);
}

// Ce qui attend sur l'appareil (réponses d'épreuve, scores d'entraînement
// donnés sans réseau) repart dès que l'on sait qui est connecté.
function reprendreEnAttente() {
  if (!app.profil) return;
  reprendreEnvois(app);
  envoyerScoresEnAttente(app);
}

async function demarrer() {
  app.api = await creerBackend();
  let s = null;
  try {
    s = await app.api.session();
  } catch (e) {
    // Connecté sur cet appareil, mais serveur injoignable : on attend le
    // réseau au lieu d'afficher l'écran de connexion (qui laisserait croire
    // que l'on a été déconnecté).
    if (erreurReseau(e)) {
      racine.innerHTML = String(html`<div class="page"><h1>Pas de connexion</h1>
        <p>L'app n'arrive pas à joindre le serveur. Vérifiez votre connexion internet : l'app se relancera toute seule dès son retour.</p>
        <p class="aide">Si vous étiez en pleine épreuve, vos réponses déjà cochées sont gardées sur cet appareil.</p>
        <button class="btn" onclick="location.reload()">Réessayer</button></div>`);
      window.addEventListener('online', () => location.reload(), { once: true });
      return;
    }
  }
  app.profil = s?.profil ?? null;
  app.refus = s?.refus ?? null;
  app.api.surChangement(async (evt) => {
    const avant = app.profil?.id ?? null;
    let s2 = null;
    try {
      s2 = await app.api.session();
    } catch (e) {
      // Réseau coupé pendant une « reconnexion » silencieuse : on ne sait pas
      // qui est connecté, donc on ne déconnecte personne (surtout pas en
      // pleine épreuve).
      if (evt !== 'SIGNED_OUT' && erreurReseau(e)) {
        if (!avant) app.message('Pas de connexion internet : réessayez dans un instant.', 'erreur');
        return;
      }
    }
    app.profil = s2?.profil ?? null;
    if (s2?.refus) signalerRefus(s2.refus);
    // Supabase signale aussi des « reconnexions » silencieuses : on ne
    // redessine que si la personne connectée a vraiment changé.
    if ((app.profil?.id ?? null) === avant) return;
    // Les réponses en attente de l'ancien compte ne partent pas sous le nouveau.
    arreterFiles();
    reprendreEnAttente();
    racine.innerHTML = '';
    // Après une connexion : l'accueil, ou Mon compte si le mot de passe choisi
    // n'a pas pu être enregistré (connexion.js).
    const cible = `#/${(app.profil && app.apresConnexion) || 'accueil'}`;
    app.apresConnexion = null;
    if (app.profil && location.hash !== cible) location.hash = cible;
    else afficher();
  });
  reprendreEnAttente();
  surveillerSession();
  window.addEventListener('online', () => envoyerScoresEnAttente(app));
  window.addEventListener('hashchange', afficher);
  // Menu : ouvrir / fermer sur téléphone, replier sur ordinateur.
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-menu-ouvrir]')) return ouvrirMenu(true);
    if (e.target.closest('[data-menu-fermer]')) return ouvrirMenu(false, true);
    // Lien du menu (même celui de la page affichée) : le tiroir se referme.
    if (e.target.closest('#menu a.nav-lien')) return ouvrirMenu(false);
    if (e.target.closest('[data-menu-replier]')) {
      const replie = !racine.querySelector('.coquille')?.classList.contains('replie');
      racine.querySelector('.coquille')?.classList.toggle('replie', replie);
      try {
        localStorage.setItem(CLE_REPLIE, replie ? '1' : '0');
      } catch {
        /* ignoré */
      }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-ouvert')) ouvrirMenu(false, true);
  });
  // Tablette tournée (ou fenêtre agrandie) menu ouvert : sur grand écran, le
  // tiroir disparaît, mais la page resterait inerte (plus rien de cliquable).
  window.matchMedia?.('(min-width: 900px)').addEventListener?.('change', (e) => {
    if (e.matches && document.body.classList.contains('menu-ouvert')) ouvrirMenu(false);
  });
  // Liens internes à une page (sommaire d'une copie) : défilement sans changer d'écran.
  document.addEventListener('click', (e) => {
    const lien = e.target.closest('[data-ancre]');
    if (!lien) return;
    e.preventDefault();
    document.getElementById(lien.dataset.ancre)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  afficher();

  // Fonctionnement hors connexion et installation (voir public/sw.js).
  if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:') {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {});
  }
}

// Après une mise en ligne, un onglet resté ouvert réclame d'anciens fichiers
// (ex. jszip-ANCIEN.js) qui n'existent plus : on recharge une fois la page
// pour prendre la nouvelle version, au lieu d'afficher une erreur.
window.addEventListener('vite:preloadError', (e) => {
  let dernier = 0;
  try {
    dernier = Number(sessionStorage.getItem('mdepi-recharge') || 0);
  } catch {
    /* ignoré */
  }
  if (Date.now() - dernier < 30000) return; // déjà rechargé : on laisse l'erreur s'afficher
  e.preventDefault();
  try {
    sessionStorage.setItem('mdepi-recharge', String(Date.now()));
  } catch {
    /* ignoré */
  }
  location.reload();
});

demarrer().catch((e) => {
  // Sans ce filet, une erreur au démarrage (clé ou adresse Supabase invalide…)
  // laisse une page blanche.
  console.error(e);
  racine.innerHTML = String(html`<div class="page"><h1>L'app ne peut pas démarrer</h1>
    <p class="erreur">${e.message}</p>
    <p class="aide">Vérifiez VITE_SUPABASE_URL (de la forme https://xxxx.supabase.co) et VITE_SUPABASE_ANON_KEY dans les réglages de l'hébergement, puis relancez un déploiement.</p>
    <button class="btn" onclick="location.reload()">Réessayer</button></div>`);
});
