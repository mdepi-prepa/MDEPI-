// EDN Tracker : suivi des items du programme (révisions J0, J7, J30), sur le
// modèle de l'« EDN Master Tracker » Notion. Trois onglets : Aujourd'hui
// (révisions du jour et en retard), Matières (avancement), Chercher ; et la
// page d'un item (planifier, cocher, recaler, liens vers fiches et QCM).
import { html } from '../lib/html.js';
import { icones } from '../lib/icones.js';
import { estEquipe } from '../lib/acces.js';
import {
  ETAPES, PRIORITES, jourLocal, ajouterJours, jourCourt, quand, etape, datePrevue, planifier, valider, recaler,
  ajouterSupplementaire, aReviser, revisionsSemaine, bilanMatiere, messagePlanification, grouperMatieres, chercher, numeroCourt, numeroPrincipal, parCle,
} from '../lib/items.js';
import { enTete, vide } from './commun.js';
import { qcmLibre } from '../lib/qcm.js';
import { qcmDeItem, numerosItem } from '../lib/items-qcm.js';

const ONGLETS = [
  ['jour', "Aujourd'hui", '#/items'],
  ['matieres', 'Matières', '#/items/matieres'],
  ['chercher', 'Chercher', '#/items/chercher'],
];

// « Annuler » après « Fait » : état d'avant (null = item pas planifié) et
// d'après, par compte et par item. Le bouton n'apparaît que si la révision
// n'a pas changé depuis (sinon on écraserait ce qui a été fait ailleurs).
const annulables = new Map();
const cleAnnul = (app, cle) => `${app.profil?.id}|${cle}`;
const memeRev = (a, b) => ['j0', 'j7', 'j30', 'j0_fait', 'j7_fait', 'j30_fait'].every((c) => (a?.[c] || null) === (b?.[c] || null)) && (a?.supp || 0) === (b?.supp || 0);
function annulable(app, rev) {
  const a = annulables.get(cleAnnul(app, rev.cle));
  return a && memeRev(a.apres, rev) ? a : null;
}

async function charger(app) {
  const [items, revs] = await Promise.all([app.api.itemsProgramme(app.profil.promo), app.api.mesRevisions()]);
  return { items, revs: new Map(revs.map((r) => [r.cle, r])) };
}

const onglets = (actif) => html`<div class="segments segments-3" role="tablist">
  ${ONGLETS.map(([c, l, h]) => html`<a role="tab" href="${h}" class="segment${actif === c ? ' actif' : ''}" aria-selected="${actif === c}">${l}</a>`)}
</div>`;

// Lien vers RéfEDN (journal de veille des référentiels des collèges :
// nouvelles éditions, annonces, reports, corrections). Ouvre un nouvel onglet.
export const URL_REFEDN = 'https://refedn.vercel.app/#/nouveautes';
const lienRefEdn = () => html`<a class="carte lien-refedn" href="${URL_REFEDN}" target="_blank" rel="noopener noreferrer">
  <span class="lien-refedn-icone">${icones.livre(20)}</span>
  <span class="lien-refedn-texte"><strong>Nouveautés des référentiels des collèges</strong>
    <span class="aide">Nouvelles éditions, annonces et corrections · RéfEDN</span></span>
  <span class="lien-refedn-fleche">${icones.externe(16)}<span class="sr">(s'ouvre dans un nouvel onglet)</span></span>
</a>`;

const lienItem = (cle) => `#/item/${encodeURIComponent(cle)}`;
const lienMatiere = (m) => `#/items/matiere/${encodeURIComponent(m)}`;

function etiquettesItem(it) {
  return html`${it.priorite ? html`<span class="prio prio-${it.priorite}">${PRIORITES[it.priorite]}</span>` : ''}
    ${it.college ? html`<span class="aide">${it.priorite === 'coll' ? '' : '· '}${it.college}</span>` : ''}
    ${it.ete ? html`<span class="prio prio-ete">Été</span>` : ''}`;
}

// Pastilles J0 / J7 / J30 : faite, prévue, en retard, non planifiée.
function pastilles(rev, auj) {
  const k = etape(rev);
  return html`<span class="pastilles-etapes" aria-label="${k === null ? 'Non planifié' : k === 3 ? 'J0, J7 et J30 faites' : `${ETAPES[k]} prévue ${quand(datePrevue(rev, k), auj)}`}">
    ${ETAPES.map((e, i) => {
      const c = k === null ? '' : i < k ? 'faite' : i === k && datePrevue(rev, i) < auj ? 'retard' : 'prevue';
      return html`<span class="${c}">${e}</span>`;
    })}</span>`;
}

// Page sans liste (pas encore importée) ou équipe.
function pageSpeciale(app, texte, avecLien) {
  return {
    titre: 'EDN Tracker',
    html: html`<div class="page">${enTete('EDN Tracker', app.profil)}
      <section class="carte pile-petite"><p>${texte}</p>
      ${avecLien ? html`<a class="btn plein" href="#/admin/items">Ouvrir Back-office › EDN Tracker</a>` : ''}</section></div>`,
  };
}

function garde(app, items) {
  if (estEquipe(app.profil)) return pageSpeciale(app, "L'EDN Tracker est l'outil de révision des étudiants. Les listes d'items et l'avancement de chaque promo se trouvent dans le back-office.", true);
  if (!items.length) return pageSpeciale(app, "La liste d'items de votre promo n'est pas encore disponible. Elle apparaîtra ici dès que l'équipe MDEPi l'aura déposée.");
  return null;
}

// Enregistre une révision ; renvoie false (et prévient) en cas d'échec.
async function enregistrer(app, rev) {
  try {
    await app.api.enregistrerRevision(rev);
    return true;
  } catch (e) {
    app.message(e.message, 'erreur');
    return false;
  }
}

// Coche l'étape en cours ; renvoie false si rien n'a été enregistré.
// existant : la révision telle qu'en base (absente si l'item n'était pas planifié).
async function cocher(app, revs, cle, auj, existant = revs.get(cle)) {
  const avant = revs.get(cle);
  const k = etape(avant);
  if (k === null || k === 3) return false;
  const apres = valider(avant, auj);
  if (!(await enregistrer(app, apres))) return false;
  annulables.set(cleAnnul(app, cle), { avant: existant || null, apres });
  app.message(k === 0 ? `J0 faite. J7 prévue le ${jourCourt(apres.j7)}, J30 le ${jourCourt(apres.j30)}` : k === 1 ? `J7 faite. J30 prévue le ${jourCourt(apres.j30)}` : 'J30 faite : item terminé.');
  app.rafraichir(true);
  return true;
}

// « mercredi 2 décembre »
const jourLong = (jour) => {
  const [a, m, j] = jour.split('-').map(Number);
  return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};

// ---------- Aujourd'hui ----------
export async function vueItems(app) {
  const { items, revs } = await charger(app);
  const special = garde(app, items);
  if (special) return special;
  const auj = jourLocal();
  const jours = revisionsSemaine(items, revs, auj);
  const liste = jours[0];
  const retards = liste.filter((x) => x.retard).length;
  const parCleItems = new Map(parCle(items).map((it) => [it.cle, it]));
  const faites = [...revs.values()].filter((r) => [r.j0_fait, r.j7_fait, r.j30_fait].includes(auj) && parCleItems.has(r.cle));
  const sem = jours.map((j) => j.length);
  const max = Math.max(1, ...sem);
  const nomJour = (i) => (i === 0 ? "aujourd'hui" : i === 1 ? 'demain' : jourLong(ajouterJours(auj, i)));

  const ligne = (x) => html`<div class="ligne-item${x.retard ? ' en-retard' : ''}">
    <span class="num-item">${numeroCourt(x.item.numero)}</span>
    <a class="ligne-item-texte" href="${lienItem(x.item.cle)}"><span><span class="etape">${ETAPES[x.etape]}</span>${x.item.nom}</span>
      <span class="aide">${x.item.matiere}${x.retard ? ` · en retard, prévue ${quand(x.date, auj)}` : ''}</span></a>
    <button class="btn contour btn-fait" data-fait="${x.item.cle}">Fait</button>
  </div>`;
  // Jour à venir : pas de bouton « Fait » (on ne valide pas une révision en avance).
  const ligneAVenir = (x) => html`<a class="ligne-item" href="${lienItem(x.item.cle)}">
    <span class="num-item">${numeroCourt(x.item.numero)}</span>
    <span class="ligne-item-texte"><span><span class="etape">${ETAPES[x.etape]}</span>${x.item.nom}</span><span class="aide">${x.item.matiere}</span></span>
    <span class="chevron-ligne">${icones.chevron(16)}</span>
  </a>`;
  const ligneFaite = (r) => {
    const it = parCleItems.get(r.cle);
    const quoi = r.j30_fait === auj ? 'J30' : r.j7_fait === auj ? 'J7' : 'J0';
    return html`<div class="ligne-item faite">
      <span class="num-item">${numeroCourt(it.numero)}</span>
      <a class="ligne-item-texte" href="${lienItem(r.cle)}"><span><span class="etape">${quoi}</span>${it.nom}</span><span class="aide">${it.matiere}</span></a>
      ${annulable(app, r) ? html`<button class="btn lien" data-annuler="${r.cle}">Annuler</button>` : html`<span class="coche-faite">${icones.coche(18)}</span>`}
    </div>`;
  };

  const rien = !revs.size;
  return {
    titre: 'EDN Tracker',
    html: html`<div class="page">
      ${enTete('EDN Tracker', app.profil)}
      ${onglets('jour')}
      ${lienRefEdn()}
      ${rien
        ? html`<section class="carte pile-petite"><strong>Commencez par planifier vos premières révisions</strong>
            <p class="aide">Ouvrez une matière, touchez un item et choisissez le jour de sa J0. L'app programmera ensuite la J7 et la J30 toute seule.</p>
            <a class="btn plein" href="#/items/matieres">Voir mes matières</a></section>`
        : html`<div class="tuiles-tracker">
              <div class="${retards ? 'rouge' : ''}"><b>${retards}</b><span>en retard</span></div>
              <div><b>${liste.length - retards}</b><span>prévues aujourd'hui</span></div>
              <div><b>${faites.length}</b><span>faites aujourd'hui</span></div>
            </div>
            <section class="carte pile-petite" aria-label="Révisions prévues cette semaine">
              <span class="aide">Révisions prévues cette semaine · touchez un jour pour voir ses items</span>
              <div class="semaine-tracker">${sem.map(
                (n, i) => html`<button type="button" class="${i === 0 ? 'auj choisi' : ''}" data-jour="${i}" aria-pressed="${i === 0}" aria-label="${nomJour(i)} : ${n} révision${n > 1 ? 's' : ''}"><span>${n || ''}</span><i style="height:${Math.round((56 * n) / max)}px"></i>${jourCourt(ajouterJours(auj, i)).split(' ')[0]}</button>`
              )}</div>
            </section>
            <div data-jour-liste="0">
              <section class="pile-petite">
                <h2 class="titre-section">À réviser aujourd'hui</h2>
                ${liste.length ? html`<div class="carte liste">${liste.map(ligne)}</div>` : html`<div class="carte">${vide("Rien à réviser aujourd'hui. Bravo !")}</div>`}
              </section>
              ${faites.length ? html`<section class="pile-petite"><h2 class="titre-section">Faites aujourd'hui</h2><div class="carte liste">${faites.map(ligneFaite)}</div></section>` : ''}
            </div>
            ${jours.slice(1).map((j, k) => html`<section class="pile-petite" data-jour-liste="${k + 1}" hidden>
              <h2 class="titre-section">À réviser ${nomJour(k + 1)}</h2>
              ${j.length ? html`<div class="carte liste">${j.map(ligneAVenir)}</div>` : html`<div class="carte">${vide('Aucune révision prévue ce jour-là.')}</div>`}
              <button type="button" class="btn lien" data-jour="0">Revenir à aujourd'hui</button>
            </section>`)}`}
    </div>`,
    monter(el) {
      el.addEventListener('click', async (e) => {
        const j = e.target.closest('[data-jour]');
        if (j) {
          const n = j.dataset.jour;
          el.querySelectorAll('.semaine-tracker [data-jour]').forEach((x) => {
            x.classList.toggle('choisi', x.dataset.jour === n);
            x.setAttribute('aria-pressed', x.dataset.jour === n);
          });
          el.querySelectorAll('[data-jour-liste]').forEach((x) => { x.hidden = x.dataset.jourListe !== n; });
          return;
        }
        const b = e.target.closest('[data-fait],[data-annuler]');
        if (!b || b.disabled) return;
        b.disabled = true;
        if (b.dataset.fait) {
          if (!(await cocher(app, revs, b.dataset.fait, auj))) b.disabled = false;
          return;
        }
        const cle = b.dataset.annuler;
        const a = annulable(app, revs.get(cle));
        if (!a) return app.rafraichir(true);
        try {
          if (a.avant) await app.api.enregistrerRevision(a.avant);
          else await app.api.supprimerRevision(cle);
          annulables.delete(cleAnnul(app, cle));
          app.rafraichir(true);
        } catch (err) {
          app.message(err.message, 'erreur');
          b.disabled = false;
        }
      });
    },
  };
}

// ---------- Matières ----------
export async function vueItemsMatieres(app) {
  const { items, revs } = await charger(app);
  const special = garde(app, items);
  if (special) return special;
  const matieres = grouperMatieres(items);
  const uniques = parCle(items);
  const vus = uniques.filter((it) => etape(revs.get(it.cle)) >= 1).length;
  return {
    titre: 'EDN Tracker',
    html: html`<div class="page">
      ${enTete('EDN Tracker', app.profil)}
      ${onglets('matieres')}
      ${lienRefEdn()}
      <p class="aide">${vus} items sur ${uniques.length} révisés au moins une fois. Barre foncée : J0 faites ; claire : planifiées.</p>
      <div class="grille-matieres">
      ${matieres.map(([m, liste]) => {
        const b = bilanMatiere(liste, revs);
        const pc = Math.round((100 * b.j0) / b.n);
        const pp = Math.round((100 * b.planifies) / b.n);
        return html`<a class="carte carte-matiere" href="${lienMatiere(m)}">
          <span class="ligne-haut"><strong>${m}</strong><span class="pourcent">${pc} %</span></span>
          <span class="barre-tracker"><i style="width:${pc}%"></i><i style="width:${pp - pc}%"></i></span>
          <span class="ligne-haut"><span class="aide${b.planifies ? '' : ' orange'}">${messagePlanification(b)}</span><span class="aide">${b.j0}/${b.n} J0</span></span>
        </a>`;
      })}
      </div>
    </div>`,
  };
}

const FILTRES = [
  ['tous', 'Tous', () => true],
  ['imp', 'Impératifs', (it) => it.priorite === 'imp'],
  ['poss', 'Si possible', (it) => it.priorite === 'poss'],
  ['coll', 'Autre collège', (it) => it.priorite === 'coll'],
  ['ete', 'Été', (it) => it.ete],
  ['afaire', 'Non planifiés', (it, rev) => etape(rev) === null],
];

function ligneItemListe(it, rev, auj, avecMatiere = false) {
  return html`<a class="ligne-item" href="${lienItem(it.cle)}" data-filtres="${FILTRES.filter(([, , t]) => t(it, rev)).map(([c]) => c).join(' ')}">
    <span class="num-item">${numeroCourt(it.numero)}</span>
    <span class="ligne-item-texte"><span>${it.nom}</span><span class="etiquettes-item">${avecMatiere ? html`<span class="aide">${it.matiere}</span>` : ''}${etiquettesItem(it)}</span></span>
    ${pastilles(rev, auj)}
  </a>`;
}

// ---------- Une matière ----------
export async function vueItemsMatiere(app, { matiere }) {
  const { items, revs } = await charger(app);
  const special = garde(app, items);
  if (special) return special;
  const auj = jourLocal();
  const liste = items.filter((it) => it.matiere === matiere);
  if (!liste.length) return { titre: 'EDN Tracker', html: html`<div class="page">${enTete(matiere, null, '#/items/matieres')}${vide('Matière introuvable.')}</div>` };
  const b = bilanMatiere(liste, revs);
  const filtres = FILTRES.filter(([c, , t]) => c === 'tous' || liste.some((it) => t(it, revs.get(it.cle))));
  return {
    titre: `${matiere} – EDN Tracker`,
    html: html`<div class="page">
      ${enTete(matiere, null, '#/items/matieres')}
      <div class="pile-mini">
        <span class="barre-tracker large"><i style="width:${(100 * b.j0) / b.n}%"></i><i style="width:${(100 * (b.planifies - b.j0)) / b.n}%"></i></span>
        <span class="aide">${b.n} items · ${b.j0} J0 faites · ${b.planifies} planifiés · ${b.termines} terminés (J30) · ${messagePlanification(b)}</span>
      </div>
      <div class="puces-matieres" role="group" aria-label="Filtrer">
        ${filtres.map(([c, l], i) => html`<button type="button" class="puce${i === 0 ? ' actif' : ''}" data-filtre="${c}" aria-pressed="${i === 0}">${l}</button>`)}
      </div>
      <div class="carte liste" data-liste>${liste.map((it) => ligneItemListe(it, revs.get(it.cle), auj))}</div>
      <p class="aide" data-aucun hidden>Aucun item pour ce filtre.</p>
    </div>`,
    monter(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-filtre]');
        if (!b) return;
        el.querySelectorAll('[data-filtre]').forEach((x) => {
          x.classList.toggle('actif', x === b);
          x.setAttribute('aria-pressed', String(x === b));
        });
        let n = 0;
        el.querySelectorAll('[data-liste] > [data-filtres]').forEach((l) => {
          const ok = b.dataset.filtre === 'tous' || l.dataset.filtres.split(' ').includes(b.dataset.filtre);
          l.hidden = !ok;
          n += ok;
        });
        el.querySelector('[data-aucun]').hidden = n > 0;
      });
    },
  };
}

// ---------- Chercher ----------
export async function vueItemsChercher(app) {
  const { items, revs } = await charger(app);
  const special = garde(app, items);
  if (special) return special;
  const auj = jourLocal();
  return {
    titre: 'EDN Tracker',
    html: html`<div class="page">
      ${enTete('EDN Tracker', app.profil)}
      ${onglets('chercher')}
      ${lienRefEdn()}
      <label class="champ"><span class="sr">Chercher un item</span>
        <input type="search" data-q placeholder="Numéro ou nom, ex. 339 ou asthme" autocomplete="off"></label>
      <div data-resultats><p class="aide">Tapez un numéro d'item, un mot du titre ou une matière.</p></div>
    </div>`,
    monter(el) {
      const zone = el.querySelector('[data-resultats]');
      el.querySelector('[data-q]').addEventListener('input', (e) => {
        const r = chercher(items, e.target.value).slice(0, 60);
        zone.innerHTML = String(
          e.target.value.trim()
            ? r.length
              ? html`<div class="carte liste">${r.map((it) => ligneItemListe(it, revs.get(it.cle), auj, true))}</div>`
              : vide('Aucun item trouvé.')
            : html`<p class="aide">Tapez un numéro d'item, un mot du titre ou une matière.</p>`
        );
      });
    },
  };
}

// ---------- Un item ----------
export async function vueItem(app, { cle }) {
  const [{ items, revs }, fiches, seances] = await Promise.all([charger(app), app.api.fiches().catch(() => []), app.api.seances().catch(() => [])]);
  const special = garde(app, items);
  if (special) return special;
  const auj = jourLocal();
  const lignes = items.filter((it) => it.cle === cle);
  if (!lignes.length) return { titre: 'EDN Tracker', html: html`<div class="page">${enTete('Item', null, '#/items')}${vide('Item introuvable.')}</div>` };
  const it = lignes[0];
  const rev = revs.get(cle);
  const k = etape(rev);
  const n = numeroPrincipal(it.numero);
  const lisa = n ? fiches.find((f) => f.cle === `lisa-${n}`) : null;
  const syntheses = n ? fiches.filter((f) => f.type === 'synthese' && f.item === n) : [];
  // QCM d'entraînement rattachés à cet item (tag « items » posé à l'import).
  const nbQcm = !numerosItem(it.numero).length ? 0 : seances.filter((x) => qcmLibre(x) && !x.annulee && qcmDeItem(x, it.numero)).length;

  const frise = rev
    ? html`<div class="frise-etapes">${ETAPES.map((e, i) => {
        const fait = rev[['j0_fait', 'j7_fait', 'j30_fait'][i]];
        const d = datePrevue(rev, i);
        const retard = i === k && d < auj;
        return html`<div class="${fait ? 'faite' : retard ? 'retard' : ''}"><b>${e}</b><span>${fait ? `faite ${quand(fait, auj)}` : d ? `${retard ? 'en retard, ' : 'prévue '}${quand(d, auj)}` : 'à venir'}</span></div>`;
      })}</div>`
    : '';

  let actions;
  if (k === null) {
    actions = html`<section class="carte pile-petite">
      <strong>Planifier ma 1re révision (J0)</strong>
      <div class="choix-dates">
        ${[0, 1, 3, 7].map((j) => html`<button class="btn contour" data-planifier="${ajouterJours(auj, j)}">${j === 0 ? "Aujourd'hui" : j === 1 ? 'Demain' : jourCourt(ajouterJours(auj, j))}</button>`)}
      </div>
      <form class="ligne-date" data-autre-date><label class="champ"><span>Autre date</span><input type="date" name="jour" min="${auj}" required></label><button class="btn contour">Planifier</button></form>
      <button class="btn lien" data-tout-de-suite>Je viens de faire ma J0</button>
    </section>`;
  } else if (k < 3) {
    const d = datePrevue(rev, k);
    actions = html`<section class="carte pile-petite">
      <button class="btn plein" data-valider>J'ai fait ma ${ETAPES[k]}</button>
      <span class="aide">${ETAPES[k]} ${d < auj ? 'en retard, prévue' : 'prévue'} ${quand(d, auj)}.</span>
      <div class="choix-dates">
        ${d <= auj ? html`<button class="btn contour" data-recaler="${ajouterJours(auj, 1)}">Recaler à demain</button>` : ''}
        <form class="ligne-date" data-autre-date><label class="champ"><span>Changer la date</span><input type="date" name="jour" min="${auj}" required value="${d >= auj ? d : ''}"></label><button class="btn contour">Valider</button></form>
      </div>
      ${k === 0 ? html`<button class="btn lien rouge" data-retirer>Retirer du planning</button>` : ''}
    </section>`;
  } else {
    actions = html`<section class="carte pile-petite">
      <strong>J0, J7 et J30 faites</strong>
      <span class="aide">${rev.supp ? `${rev.supp} révision${rev.supp > 1 ? 's' : ''} supplémentaire${rev.supp > 1 ? 's' : ''}.` : 'Vous pouvez ajouter des révisions supplémentaires.'}</span>
      <button class="btn contour" data-supp>Ajouter une révision supplémentaire</button>
    </section>`;
  }

  return {
    titre: `${it.nom} – EDN Tracker`,
    html: html`<div class="page">
      ${enTete(it.nom, null, lienMatiere(it.matiere))}
      <div class="pile-mini">
        <span class="aide">Item ${it.numero} · ${lignes.map((l) => l.matiere).join(', ')}</span>
        <span class="etiquettes-item">${etiquettesItem(it)}${it.note ? html`<span class="aide">· ${it.note}</span>` : ''}</span>
      </div>
      ${frise}
      ${actions}
      <section class="pile-petite">
        <h2 class="titre-section">Pour réviser</h2>
        <div class="carte liste">
          ${lisa ? html`<a class="ligne-doc ligne-fiche" href="#/fiche/${lisa.id}">${icones.fichier(18)}<span class="titre-fiche-liste">Fiche LiSA de l'item ${n}</span>${icones.chevron(16)}</a>` : ''}
          ${syntheses.map((f) => html`<a class="ligne-doc ligne-fiche" href="#/cartes">${icones.fichier(18)}<span class="titre-fiche-liste">Fiche synthétique : ${f.titre}</span>${icones.chevron(16)}</a>`)}
          ${nbQcm
            ? html`<a class="ligne-doc ligne-fiche" href="#/entrainement/item/${numerosItem(it.numero).join('-')}">${icones.entrainement(18)}<span class="titre-fiche-liste">${nbQcm} QCM d'entraînement sur cet item</span>${icones.chevron(16)}</a>`
            : html`<a class="ligne-doc ligne-fiche" href="#/entrainement">${icones.entrainement(18)}<span class="titre-fiche-liste">QCM d'entraînement</span>${icones.chevron(16)}</a>`}
        </div>
        ${!lisa && !syntheses.length ? html`<p class="aide">Pas encore de fiche pour cet item dans Cartes.</p>` : ''}
      </section>
    </div>`,
    monter(el) {
      const faire = async (nouvelle, message) => {
        if (await enregistrer(app, nouvelle)) {
          if (message) app.message(message);
          app.rafraichir(true);
        }
      };
      el.addEventListener('submit', (e) => {
        const f = e.target.closest('[data-autre-date]');
        if (!f) return;
        e.preventDefault();
        const jour = f.jour.value;
        if (!jour) return;
        if (k === null) faire(planifier(cle, jour), `J0 planifiée ${quand(jour, auj) === jourCourt(jour) ? 'le ' : ''}${quand(jour, auj)}.`);
        else faire(recaler(rev, jour), `${ETAPES[k]} déplacée ${quand(jour, auj) === jourCourt(jour) ? 'au ' : 'à '}${quand(jour, auj)}.`);
      });
      el.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b || b.disabled || b.closest('form')) return;
        const d = b.dataset;
        b.disabled = true;
        if (d.planifier) await faire(planifier(cle, d.planifier), `J0 planifiée ${quand(d.planifier, auj) === jourCourt(d.planifier) ? 'le ' : ''}${quand(d.planifier, auj)}.`);
        else if ('toutDeSuite' in d) await cocher(app, new Map([[cle, planifier(cle, auj)]]), cle, auj, null);
        else if ('valider' in d) await cocher(app, revs, cle, auj);
        else if (d.recaler) await faire(recaler(rev, d.recaler), `${ETAPES[k]} recalée à demain.`);
        else if ('supp' in d) await faire(ajouterSupplementaire(rev), 'Révision supplémentaire ajoutée.');
        else if ('retirer' in d) {
          try {
            await app.api.supprimerRevision(cle);
            app.rafraichir();
          } catch (err) {
            app.message(err.message, 'erreur');
          }
        }
        b.disabled = false;
      });
    },
  };
}

// Carte de l'accueil : révisions du jour (rien si pas de liste ou rien de planifié).
export async function carteRevisionsDuJour(app) {
  if (estEquipe(app.profil)) return '';
  try {
    const { items, revs } = await charger(app);
    if (!items.length) return '';
    const l = aReviser(items, revs);
    const retards = l.filter((x) => x.retard).length;
    const texte = !revs.size
      ? 'Planifiez vos révisions J0, J7 et J30 par matière'
      : l.length
        ? `${l.length} item${l.length > 1 ? 's' : ''} à revoir${retards ? `, dont ${retards} en retard` : ''}`
        : "Rien à réviser aujourd'hui";
    return html`<a class="carte lien-ligne" href="#/items"><span class="tuile-icone">${icones.tracker(18)}</span>
      <span class="pile-mini"><span class="surtitre">EDN TRACKER · RÉVISIONS DU JOUR</span><strong>${texte}</strong></span>${icones.chevron(16)}</a>`;
  } catch {
    return '';
  }
}

// Bandeau en bas d'une fiche (Cartes) : cocher la révision de l'item sans changer d'écran.
export async function bandeauTracker(app, numeroItem) {
  if (!numeroItem || estEquipe(app.profil)) return { html: '', monter() {} };
  try {
    const { items, revs } = await charger(app);
    const cle = String(numeroItem);
    if (!items.some((it) => it.cle === cle)) return { html: '', monter() {} };
    const auj = jourLocal();
    const rev = revs.get(cle);
    const k = etape(rev);
    const texte =
      k === null ? 'Item pas encore planifié' : k === 3 ? 'J0, J7 et J30 faites' : `${ETAPES[k]} ${datePrevue(rev, k) < auj ? 'en retard, prévue' : 'prévue'} ${quand(datePrevue(rev, k), auj)}`;
    const bouton = k === 3 ? '' : html`<button class="btn plein" data-tracker>${k === null ? "J'ai révisé cet item (J0)" : `J'ai fait ma ${ETAPES[k]}`}</button>`;
    return {
      html: html`<section class="carte bandeau-tracker">
        <span class="pile-mini"><span class="surtitre">EDN TRACKER</span><strong>${texte}</strong></span>
        ${bouton}<a class="btn lien" href="${lienItem(cle)}">Détails</a></section>`,
      monter(el) {
        el.querySelector('[data-tracker]')?.addEventListener('click', async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          const ok = k === null ? await cocher(app, new Map([[cle, planifier(cle, auj)]]), cle, auj, null) : await cocher(app, revs, cle, auj);
          if (!ok) b.disabled = false;
        });
      },
    };
  } catch {
    return { html: '', monter() {} };
  }
}
