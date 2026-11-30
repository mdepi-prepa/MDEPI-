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
import { CATEGORIES, categorieDe } from '../../lib/qcm.js';

const serieDe = (s) => s.serie || s.id;

export async function vueAdminEpreuves(app) {
  const [seances, groupes] = await Promise.all([app.api.seances(), app.api.groupes()]);
  const maintenant = new Date();
  const epreuves = seances.filter((s) => s.epreuve);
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
    <thead><tr><th>Groupes et dates</th><th>Épreuve</th><th>QCM</th><th>Documents</th><th></th></tr></thead>
    <tbody>${liste.map((dates) => {
      const s = dates.find((x) => x.id === serieDe(x)) || dates[0];
      const finie = dates.every((x) => x.annulee || new Date(x.fin) <= maintenant);
      const docs = dates.reduce((n, x) => n + x._docs, 0);
      return html`<tr class="${finie ? 'passee' : ''}">
        <td><div class="pile-mini">${dates.map(
          (x) => html`<a href="#/admin/seances/${x.id}" class="lien-date"><strong>${dates.length > 1 || x.groupes.length ? nomsGroupes(x) : dateCourte(x.debut)}</strong>${dates.length > 1 || x.groupes.length ? html` · ${dateCourte(x.debut)}` : ''}<br><span class="aide">${plageHoraire(x.debut, x.fin)}${x.annulee ? ' · annulée' : ''}</span></a>`
        )}</div></td>
        <td><a href="#/admin/seances/${s.id}"><strong>${s.titre}</strong></a><br><span class="aide">${categorieDe(s) === 'conference' ? s.lieu : CATEGORIES[categorieDe(s)] + ' · ' + (s.matiere || '')}</span>
          ${dates.every((x) => x.annulee) ? html`<div class="etiquettes"><span class="etiquette annulee">Annulée</span></div>` : ''}</td>
        <td>${s._qcm
          ? html`<a class="lien-petit" href="#/admin/epreuves/${s.id}/qcm">${s._qcm} questions</a>`
          : html`<a class="lien-petit" href="#/admin/epreuves/${s.id}/qcm">Importer</a>`}</td>
        <td>${docs ? `${docs} support${docs > 1 ? 's' : ''}` : '–'}</td>
        <td><a class="lien-petit" href="#/admin/seances/copie/${s.id}">+ Groupe</a>${s._qcm ? html`<br><a class="lien-petit" href="#/admin/epreuves/${s.id}/resultats">Résultats</a>` : ''}</td>
      </tr>`;
    })}</tbody></table></div>`;

  // Nombre de supports PDF par épreuve.
  await Promise.all(
    epreuves.map(async (s) => {
      const [docs, infos] = await Promise.all([app.api.documents(s.id).catch(() => []), app.api.infosQcm(s.id).catch(() => null)]);
      s._qcm = infos?.questions || 0;
      // Seulement les PDF déposés sur cette date (pas ceux des autres groupes).
      s._docs = docs.filter((d) => d.seance_id === s.id).length;
    })
  );

  return {
    titre: 'Épreuves',
    html: html`<div class="page">
      ${enteteAdmin('Épreuves')}
      <p class="aide">Pour faire passer une épreuve à un autre groupe, cliquez sur « + Groupe » : même épreuve, à une autre date, avec le même QCM et un classement commun (les notes des groupes déjà passés restent). Sans groupe coché, l'épreuve concerne toute la promo.</p>
      <a class="btn plein" href="#/admin/epreuves/nouvelle">+ Nouvelle épreuve</a>
      ${parPromo.length
        ? parPromo.map(({ p, liste }) => html`<section class="pile-petite"><h2 class="titre-section">${libellePromo(p)}</h2>${tableau(liste)}</section>`)
        : vide('Aucune épreuve programmée.')}
    </div>`,
  };
}
