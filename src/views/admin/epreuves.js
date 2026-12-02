// Back-office : épreuves (CCB, examens blancs), groupe par groupe.
// Une épreuve est une séance cochée « Épreuve notée » : elle apparaît aussi
// dans le planning. La même épreuve passée par plusieurs groupes à des dates
// différentes a une date par groupe (même série : même QCM, un classement) ;
// la liste les regroupe sur une seule ligne (bouton « + Groupe »).
import { html } from '../../lib/html.js';
import { CODES_PROMOS, libellePromo } from '../../lib/promos.js';
import { dateCourte, plageHoraire } from '../../lib/dates.js';
import { enteteAdmin } from './index.js';
import { vide } from '../commun.js';
import { CATEGORIES, categorieDe, qcmLibre } from '../../lib/qcm.js';
import { sansAccents } from '../../lib/stages.js';

const serieDe = (s) => s.serie || s.id;
// Auteur d'une épreuve : nom enregistré par la base à la création
// (colonne cree_par_nom) ; les épreuves plus anciennes n'en ont pas.
const auteur = (s) => (s.cree_par_nom || '').trim();

export async function vueAdminEpreuves(app) {
  const [seances, groupes] = await Promise.all([app.api.seances(), app.api.groupes()]);
  const maintenant = new Date();
  const epreuves = seances.filter((s) => s.epreuve && !qcmLibre(s));
  // QCM d'entraînement et coaching : accès libre, sans date (liste à part).
  const libres = seances.filter(qcmLibre).sort((a, b) => a.titre.localeCompare(b.titre, 'fr', { numeric: true }));
  const nomsGroupes = (s) => {
    const noms = s.groupes.map((id) => groupes.find((g) => g.id === id)?.nom).filter(Boolean);
    return noms.length ? noms.join(', ') : 'Toute la promo';
  };

  const parPromo = CODES_PROMOS.map((p) => ({ p, liste: series(epreuves.filter((s) => s.promos.includes(p))) })).filter((x) => x.liste.length);

  // Une ligne par épreuve : ses dates (une par groupe) dans l'ordre.
  function series(liste) {
    const parSerie = new Map();
    for (const s of liste) parSerie.set(serieDe(s), [...(parSerie.get(serieDe(s)) || []), s]);
    return [...parSerie.values()].sort((a, b) => a[0].debut.localeCompare(b[0].debut));
  }

  const tableau = (liste) => html`<div class="tableau-defile"><table class="tableau">
    <thead><tr><th>Groupes et dates</th><th>Épreuve</th><th>QCM</th><th>Documents</th><th>Créée par</th><th></th></tr></thead>
    <tbody>${liste.map((dates) => {
      const s = dates.find((x) => x.id === serieDe(x)) || dates[0];
      const finie = dates.every((x) => x.annulee || new Date(x.fin) <= maintenant);
      const docs = dates.reduce((n, x) => n + x._docs, 0);
      const sousTitre = categorieDe(s) === 'conference' ? s.lieu : CATEGORIES[categorieDe(s)] + ' · ' + (s.matiere || '');
      // Texte cherché : titre, matière, lieu, type, groupes et auteur.
      const cherche = sansAccents([s.titre, s.matiere, s.lieu, CATEGORIES[categorieDe(s)], auteur(s), ...dates.map(nomsGroupes)].join(' '));
      return html`<tr class="${finie ? 'passee' : ''}" data-cherche="${cherche}">
        <td><div class="pile-mini">${dates.map(
          (x) => html`<a href="#/admin/seances/${x.id}" class="lien-date"><strong>${dates.length > 1 || x.groupes.length ? nomsGroupes(x) : dateCourte(x.debut)}</strong>${dates.length > 1 || x.groupes.length ? html` · ${dateCourte(x.debut)}` : ''}<br><span class="aide">${plageHoraire(x.debut, x.fin)}${x.annulee ? ' · annulée' : ''}</span></a>`
        )}</div></td>
        <td><a href="#/admin/seances/${s.id}"><strong>${s.titre}</strong></a><br><span class="aide">${sousTitre}</span>
          ${dates.every((x) => x.annulee) ? html`<div class="etiquettes"><span class="etiquette annulee">Annulée</span></div>` : ''}</td>
        <td>${s._qcm
          ? html`<a class="lien-petit" href="#/admin/epreuves/${s.id}/qcm">${s._qcm} questions</a>`
          : html`<a class="lien-petit" href="#/admin/epreuves/${s.id}/qcm">Importer</a>`}</td>
        <td>${docs ? `${docs} support${docs > 1 ? 's' : ''}` : '–'}</td>
        <td>${auteur(s) || html`<span class="aide">Inconnu</span>`}</td>
        <td><a class="lien-petit" href="#/admin/seances/copie/${s.id}">+ Groupe</a>${s._qcm ? html`<br><a class="lien-petit" href="#/admin/epreuves/${s.id}/resultats">Résultats</a>` : ''}</td>
      </tr>`;
    })}</tbody></table></div>`;

  // Nombre de questions (un seul appel) et de supports PDF par épreuve.
  const infos = await app.api.infosQcmLot([...epreuves, ...libres].map((s) => s.id)).catch(() => ({}));
  for (const s of [...epreuves, ...libres]) s._qcm = infos[s.id]?.questions || 0;
  await Promise.all(
    epreuves.map(async (s) => {
      const docs = await app.api.documents(s.id).catch(() => []);
      // Seulement les PDF déposés sur cette date (pas ceux des autres groupes).
      s._docs = docs.filter((d) => d.seance_id === s.id).length;
    })
  );

  const tableauLibres = html`<div class="tableau-defile"><table class="tableau">
    <thead><tr><th>QCM</th><th>Promos</th><th>Questions</th><th>Créé par</th></tr></thead>
    <tbody>${libres.map((s) => html`<tr class="${s.annulee ? 'passee' : ''}" data-cherche="${sansAccents([s.titre, s.matiere, CATEGORIES[categorieDe(s)], auteur(s), ...s.promos].join(' '))}">
      <td><a href="#/admin/seances/${s.id}"><strong>${s.titre}</strong></a><br><span class="aide">${CATEGORIES[categorieDe(s)]} · ${s.matiere || 'Toutes matières'}${s.annulee ? ' · masqué' : ''}</span></td>
      <td>${s.promos.join(', ')}</td>
      <td><a class="lien-petit" href="#/admin/epreuves/${s.id}/qcm">${s._qcm ? `${s._qcm} questions` : 'Importer'}</a></td>
      <td>${auteur(s) || html`<span class="aide">Inconnu</span>`}</td>
    </tr>`)}</tbody></table></div>`;

  return {
    titre: 'Épreuves',
    html: html`<div class="page">
      ${enteteAdmin('Épreuves')}
      <p class="aide">Pour faire passer une épreuve à un autre groupe, cliquez sur « + Groupe » : même épreuve, à une autre date, avec le même QCM et un classement commun (les notes des groupes déjà passés restent). Sans groupe coché, l'épreuve concerne toute la promo.</p>
      <div class="actions"><a class="btn plein" href="#/admin/epreuves/nouvelle">+ Nouvelle épreuve</a>
        <a class="btn contour" href="#/admin/epreuves/lot">Importer des QCM d'entraînement en lot</a></div>
      ${parPromo.length || libres.length
        ? html`<label class="champ"><span class="sr">Rechercher une épreuve</span>
            <input type="search" data-recherche placeholder="Rechercher (titre, matière, lieu, groupe, créée par)" autocomplete="off"></label>
          ${parPromo.map(({ p, liste }) => html`<section class="pile-petite" data-section><h2 class="titre-section">${libellePromo(p)}</h2>${tableau(liste)}</section>`)}
          ${libres.length ? html`<section class="pile-petite" data-section><h2 class="titre-section">QCM en accès libre (${libres.length})</h2>${tableauLibres}</section>` : ''}
          <div data-aucune hidden>${vide('Aucune épreuve ne correspond à cette recherche.')}</div>`
        : vide('Aucune épreuve programmée.')}
    </div>`,
    // Recherche en direct : chaque mot tapé doit se trouver dans la ligne
    // (sans tenir compte des accents ni des majuscules).
    monter(el) {
      const recherche = el.querySelector('[data-recherche]');
      recherche?.addEventListener('input', () => {
        const mots = sansAccents(recherche.value).split(/\s+/).filter(Boolean);
        let total = 0;
        for (const section of el.querySelectorAll('[data-section]')) {
          let n = 0;
          for (const l of section.querySelectorAll('tr[data-cherche]')) n += (l.hidden = !mots.every((m) => l.dataset.cherche.includes(m))) ? 0 : 1;
          section.hidden = !n;
          total += n;
        }
        el.querySelector('[data-aucune]').hidden = total > 0;
      });
    },
  };
}
