// Écran de connexion, en trois onglets :
// - Connexion : identifiant (adresse e-mail) + mot de passe ;
// - 1ère connexion : le compte est créé par l'équipe (liste des inscrits).
//   L'étudiant reçoit un code par e-mail et choisit son mot de passe ;
// - Mot de passe oublié : même principe, pour un compte déjà utilisé.
// Un code à chiffres plutôt qu'un lien : sur iPhone, l'app installée sur
// l'écran d'accueil ne partage pas sa session avec Safari (un lien ouvrirait
// Safari, pas l'app).
import { html } from '../lib/html.js';
import { logoComplet } from '../lib/logo.js';
import { libellePromo } from '../lib/promos.js';
import { CODE_DEMO } from '../data/demo.js';

export const MDP_MIN = 8;

const ONGLETS = [
  ['connexion', 'Connexion'],
  ['premiere', '1ère connexion'],
  ['oubli', 'Mot de passe oublié'],
];

// Formulaire « code par e-mail puis nouveau mot de passe », commun aux
// onglets 1ère connexion et Mot de passe oublié.
const formCode = (id, titre, aide, bouton) => html`<div class="pile" data-parcours="${id}" hidden>
    <form class="pile" data-etape="email">
      <h1>${titre}</h1>
      <p class="aide">${aide}</p>
      <label class="champ"><span>Identifiant (adresse e-mail)</span>
        <input type="email" name="email" autocomplete="username" required inputmode="email" placeholder="prenom.nom@exemple.fr"></label>
      <button class="btn plein" type="submit">${bouton}</button>
    </form>
    <form class="pile" data-etape="code" hidden>
      <h1>${titre}</h1>
      <p class="aide">Code envoyé à l'adresse ci-dessous, valable une heure. Pensez à regarder dans les courriers indésirables.</p>
      <label class="champ"><span>Identifiant</span>
        <input type="email" name="email" autocomplete="username" readonly></label>
      <label class="champ"><span>Code reçu par e-mail</span>
        <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,9}" maxlength="9" minlength="6" required placeholder="123456"></label>
      <label class="champ"><span>Nouveau mot de passe (${MDP_MIN} caractères minimum)</span>
        <input type="password" name="mdp" minlength="${MDP_MIN}" autocomplete="new-password" required></label>
      <label class="champ"><span>Confirmer le mot de passe</span>
        <input type="password" name="mdp2" minlength="${MDP_MIN}" autocomplete="new-password" required></label>
      <button class="btn plein" type="submit">Enregistrer et me connecter</button>
      <button class="btn lien" type="button" data-action="renvoyer">Je n'ai rien reçu : changer d'adresse ou renvoyer</button>
    </form>
  </div>`;

export async function vueConnexion(app) {
  const demo = app.api.mode === 'demo';
  const comptes = demo ? app.api.comptesDemo() : [];

  const vue = html`<div class="connexion">
    <div class="connexion-carte">
      <div class="connexion-marque">${logoComplet()}</div>

      <div class="segments segments-3 onglets-connexion" role="group" aria-label="Type de connexion">
        ${ONGLETS.map(([id, libelle]) => html`<button type="button" class="segment${id === 'connexion' ? ' actif' : ''}" aria-pressed="${id === 'connexion'}" data-onglet="${id}">${libelle}</button>`)}
      </div>

      <div class="pile" data-parcours="connexion">
        <form class="pile" data-etape="mdp">
          <h1>Connexion</h1>
          <label class="champ"><span>Identifiant (adresse e-mail)</span>
            <input type="email" name="email" autocomplete="username" required inputmode="email" placeholder="prenom.nom@exemple.fr"></label>
          <label class="champ"><span>Mot de passe</span>
            <input type="password" name="mdp" autocomplete="current-password" required></label>
          <button class="btn plein" type="submit">Se connecter</button>
        </form>
        <p class="aide centre">Première visite ? Ouvrez l'onglet <a href="#" data-onglet="premiere">1ère connexion</a> pour choisir votre mot de passe.</p>
      </div>

      ${formCode('premiere', 'Première connexion', "Votre compte a été créé par l'équipe MDEPi avec l'adresse e-mail donnée à l'inscription. Vous recevrez un code pour choisir votre mot de passe.", 'Recevoir mon code')}
      ${formCode('oubli', 'Mot de passe oublié', 'Entrez votre identifiant. Vous recevrez un code pour choisir un nouveau mot de passe.', 'Recevoir un code')}

      <p class="erreur" role="alert" hidden></p>

      ${demo
        ? html`<div class="demo-encart">
            <strong>Mode démo</strong> : aucune base n'est branchée. Tout mot de passe est accepté, et le code reçu est toujours ${CODE_DEMO}. Ou choisissez un compte fictif :
            <div class="demo-comptes">
              ${comptes.map(
                (c) => html`<button type="button" class="puce" data-demo="${c.email}">${c.prenom} · ${c.role === 'etudiant' ? libellePromo(c.promo) : c.role === 'admin' ? 'Admin' : 'Conférencier'}</button>`
              )}
            </div>
          </div>`
        : ''}
    </div>
  </div>`;

  function monter(el) {
    const erreur = el.querySelector('.erreur');
    const parcours = (id) => el.querySelector(`[data-parcours="${id}"]`);
    const montrerErreur = (m) => {
      erreur.textContent = m;
      erreur.hidden = false;
    };
    // Dernière adresse saisie : reprise d'un onglet à l'autre.
    let email = '';
    // Connexion refusée juste avant (appareils : voir main.js).
    if (app.refus) {
      montrerErreur(app.refus);
      app.refus = null;
    }

    const etape = (id, nom) => {
      parcours(id).querySelectorAll('[data-etape]').forEach((f) => (f.hidden = f.dataset.etape !== nom));
      erreur.hidden = true;
      const f = parcours(id).querySelector(`[data-etape="${nom}"]`);
      (f.querySelector('input:not([readonly]):placeholder-shown') || f.querySelector('input:not([readonly])'))?.focus();
    };
    const onglet = (id) => {
      el.querySelectorAll('.onglets-connexion [data-onglet]').forEach((b) => {
        b.classList.toggle('actif', b.dataset.onglet === id);
        b.setAttribute('aria-pressed', String(b.dataset.onglet === id));
      });
      el.querySelectorAll('[data-parcours]').forEach((p) => (p.hidden = p.dataset.parcours !== id));
      parcours(id).querySelectorAll('input[name=email]').forEach((i) => !i.value && (i.value = email));
      // On retrouve l'onglet où on l'avait laissé (code déjà demandé, par ex.).
      erreur.hidden = true;
      parcours(id).querySelector('[data-etape]:not([hidden]) input:not([readonly])')?.focus();
    };
    const occupe = async (form, fn) => {
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      erreur.hidden = true;
      try {
        await fn();
      } catch (e) {
        if (e.connecte) {
          // Code accepté mais mot de passe refusé : la personne est connectée.
          // On l'emmène dans Mon compte pour le choisir, avec un message long
          // (affiché par-dessus l'app : l'écran de connexion va disparaître).
          app.message(e.message, 'erreur', 12000);
          // Accueil pas encore affiché : c'est l'app qui ira dans Mon compte
          // à la place (main.js), sinon on y va tout de suite.
          if (el.isConnected) app.apresConnexion = 'profil';
          else location.hash = '#/profil';
        } else if (el.isConnected) montrerErreur(e.message);
        else app.message(e.message, 'erreur', 8000);
      } finally {
        btn.disabled = false;
      }
    };

    // Onglet Connexion : identifiant + mot de passe.
    const fMdp = parcours('connexion').querySelector('form');
    fMdp.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = new FormData(fMdp);
      email = d.get('email');
      occupe(fMdp, () => app.api.connexionMotDePasse(email, d.get('mdp')));
    });

    // Onglets 1ère connexion et Mot de passe oublié : code puis mot de passe.
    for (const id of ['premiere', 'oubli']) {
      const fEmail = parcours(id).querySelector('[data-etape="email"]');
      const fCode = parcours(id).querySelector('[data-etape="code"]');
      fEmail.addEventListener('submit', (e) => {
        e.preventDefault();
        email = new FormData(fEmail).get('email');
        occupe(fEmail, async () => {
          await app.api.envoyerCode(email, { premiere: id === 'premiere' });
          fCode.querySelector('input[name=email]').value = email;
          fCode.querySelectorAll('input[name=code], input[type=password]').forEach((i) => (i.value = ''));
          etape(id, 'code');
        });
      });
      fCode.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = new FormData(fCode);
        const mdp = d.get('mdp');
        // Vérifié avant le code : une fois le code accepté, la personne est
        // connectée et l'écran de connexion disparaît.
        if (mdp.length < MDP_MIN) return montrerErreur(`Mot de passe trop court (${MDP_MIN} caractères minimum).`);
        if (mdp !== d.get('mdp2')) return montrerErreur('Les deux mots de passe ne sont pas identiques.');
        occupe(fCode, async () => {
          await app.api.connexionParCode(d.get('email'), d.get('code'), mdp);
          app.message(id === 'premiere' ? 'Bienvenue ! Votre mot de passe est enregistré.' : 'Nouveau mot de passe enregistré.');
        });
      });
    }

    el.addEventListener('click', (e) => {
      const o = e.target.closest('[data-onglet]')?.dataset.onglet;
      if (o) {
        e.preventDefault();
        onglet(o);
      }
      if (e.target.closest('[data-action="renvoyer"]')) {
        const id = e.target.closest('[data-parcours]').dataset.parcours;
        etape(id, 'email');
      }
      const demoEmail = e.target.closest('[data-demo]')?.dataset.demo;
      if (demoEmail) app.api.connexionMotDePasse(demoEmail, 'demo');
    });
  }

  return { html: vue, monter };
}
