// Back-office : suivi des étudiants, une section par promo. Pour chaque
// étudiant (ordre alphabétique du nom) : classement moyen dans sa promo
// d'après les épreuves qu'il a composées, note moyenne et nombre d'absences
// (épreuve terminée de sa promo et de son groupe, sans copie). Les QCM
// d'entraînement et de coaching ne comptent pas. Calcul : suivi_etudiants
// (supabase/schema.sql).
import { html } from '../../lib/html.js';
import { CODES_PROMOS, libellePromo, couleurPromo } from '../../lib/promos.js';
import { formatNote } from '../../lib/bareme.js';
import { versCsv, telecharger } from '../../lib/qcm.js';
import { comparerNoms } from '../../lib/suivi.js';
import { enteteAdmin } from './index.js';
import { vide } from '../commun.js';

const virgule = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

export async function vueAdminSuivi(app) {
  const lignes = (await app.api.suiviEtudiants()).sort((a, b) => a.promo.localeCompare(b.promo) || comparerNoms(a, b));
  const parPromo = CODES_PROMOS.map((p) => ({ p, liste: lignes.filter((l) => l.promo === p) })).filter((x) => x.liste.length);

  const classement = (l) =>
    l.rang_moyen === null
      ? html`<span class="aide">–</span>`
      : html`<strong>${formatNote(l.rang_moyen)}<sup>${l.rang_moyen === 1 ? 'er' : 'e'}</sup></strong> <span class="aide">sur ${l.effectif_moyen}</span>`;
  const absences = (l) =>
    l.absences ? html`<span class="etiquette annulee">${l.absences} absence${l.absences > 1 ? 's' : ''}</span>` : html`<span class="aide">0</span>`;

  const section = ({ p, liste }) => {
    const nbEpreuves = Math.max(0, ...liste.map((l) => l.epreuves));
    const totalAbsences = liste.reduce((a, l) => a + l.absences, 0);
    return html`<section class="pile-petite" style="--c: ${couleurPromo(p)}">
      <h2 class="titre-section titre-promo"><span class="puce-promo"></span>${libellePromo(p)}
        <span class="aide">${liste.length} étudiant${liste.length > 1 ? 's' : ''} · ${nbEpreuves} épreuve${nbEpreuves > 1 ? 's' : ''} terminée${nbEpreuves > 1 ? 's' : ''} · ${totalAbsences} absence${totalAbsences > 1 ? 's' : ''}</span></h2>
      <div class="tableau-defile teinte-promo"><table class="tableau tableau-suivi">
        <thead><tr><th>Étudiant</th><th>Classement moyen</th><th>Absences</th><th>Note moyenne</th><th>Composées</th><th>Groupe</th></tr></thead>
        <tbody>${liste.map(
          (l) => html`<tr class="${l.compte ? '' : 'inactif'}">
            <td><strong>${l.nom.toUpperCase()}</strong> ${l.prenom}${l.compte ? '' : html`<br><span class="aide">Jamais connecté</span>`}</td>
            <td>${classement(l)}</td>
            <td>${absences(l)}</td>
            <td>${l.note_moyenne === null ? html`<span class="aide">–</span>` : html`${formatNote(l.note_moyenne)} <span class="aide">/ 20</span>`}</td>
            <td>${l.composees} / ${l.epreuves}</td>
            <td>${l.groupe || html`<span class="aide">–</span>`}</td>
          </tr>`
        )}</tbody></table></div>
    </section>`;
  };

  const vue = html`<div class="page">
    ${enteteAdmin('Suivi étudiants')}
    <p class="aide">Classement moyen : moyenne du rang de l'étudiant dans sa promo, sur les épreuves qu'il a composées. Absence : épreuve terminée de sa promo (ou de son groupe) sans copie de sa part. Seules comptent les épreuves notées terminées qui ont un QCM ; les QCM d'entraînement et de coaching ne comptent pas.</p>
    ${lignes.length ? html`<div class="actions"><button class="btn contour" data-export="suivi">Télécharger le tableau (CSV)</button></div>` : ''}
    ${parPromo.length ? parPromo.map(section) : vide('Aucun étudiant inscrit pour le moment.')}
  </div>`;

  function monter(el) {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-export]')?.dataset.export !== 'suivi') return;
      const csv = versCsv([
        ['Promo', 'Nom', 'Prénom', 'E-mail', 'Groupe', 'Classement moyen', 'Effectif moyen', 'Note moyenne /20', 'Épreuves composées', 'Épreuves concernées', 'Absences'],
        ...lignes.map((l) => [l.promo, l.nom, l.prenom, l.email, l.groupe || '', virgule(l.rang_moyen), virgule(l.effectif_moyen), virgule(l.note_moyenne), l.composees, l.epreuves, l.absences]),
      ]);
      telecharger(`suivi-etudiants-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    });
  }
  return { titre: 'Suivi étudiants', html: vue, monter };
}
