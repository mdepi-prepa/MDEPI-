// Back-office : EDN Tracker. Dépôt de l'Excel « Listing items » de chaque
// promo (remplace la liste de la promo) et avancement de la promo par matière
// (chiffres globaux, sans nom d'étudiant).
import { html } from '../../lib/html.js';
import { CODES_PROMOS, couleurPromo } from '../../lib/promos.js';
import { lireXlsx, lireListing, grouperMatieres, parCle, PROMOS_IMPORT } from '../../lib/items.js';
import { enteteAdmin } from './index.js';
import { vide } from '../commun.js';

export async function vueAdminItems(app, { promo: choisie } = {}) {
  const promo = CODES_PROMOS.includes(choisie) ? choisie : sessionStorageLire() || 'D2';
  const [items, couv] = await Promise.all([app.api.itemsProgramme(promo), app.api.couvertureItems(promo).catch(() => ({ etudiants: 0, parCle: [] }))]);
  const parCleCouv = new Map(couv.parCle.map((c) => [c.cle, c]));

  const pourcent = (n, total) => (total ? Math.round((100 * n) / total) : 0);
  const avancement = grouperMatieres(items).map(([m, liste]) => {
    const uniques = parCle(liste);
    const j0 = uniques.reduce((s, it) => s + (parCleCouv.get(it.cle)?.j0 || 0), 0);
    const j30 = uniques.reduce((s, it) => s + (parCleCouv.get(it.cle)?.j30 || 0), 0);
    const total = uniques.length * couv.etudiants;
    return { m, n: liste.length, imp: liste.filter((it) => it.priorite === 'imp').length, j0: pourcent(j0, total), j30: pourcent(j30, total) };
  });

  let lu = null; // listing lu, en attente de confirmation

  return {
    titre: 'EDN Tracker – Back-office',
    html: html`<div class="page">
      ${enteteAdmin('EDN Tracker')}
      <div class="segments segments-4" role="tablist">
        ${CODES_PROMOS.map((p) => html`<button type="button" role="tab" class="segment${p === promo ? ' actif' : ''}" aria-selected="${p === promo}" data-promo="${p}" style="--c:${couleurPromo(p)}">${p}</button>`)}
      </div>

      ${PROMOS_IMPORT.includes(promo)
        ? ''
        : html`<section class="carte pile-petite"><h2 class="titre-section">Liste d'items ${promo}</h2>
            <p class="aide">${promo === 'D1' ? 'La D1 suit les matières Cardio et Neuro de la liste D2.' : 'La D4 suit toutes les matières des listes D2 et D3.'} Pour la changer, déposez une nouvelle liste D2 ou D3.</p></section>`}
      <form class="carte pile" data-import ${PROMOS_IMPORT.includes(promo) ? '' : 'hidden'}>
        <h2 class="titre-section">Liste d'items ${promo}</h2>
        <p class="aide">Choisissez le fichier Excel « Listing items ${promo} » (.xlsx). L'app lit chaque matière et ses items avec les consignes (à faire impérativement, si possible, sur un autre collège, Été). La nouvelle liste remplace l'ancienne ; les révisions déjà cochées par les étudiants sont gardées (elles sont rangées par n° d'item).</p>
        <label class="champ"><span>Fichier Excel (.xlsx)</span><input type="file" name="fichier" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required></label>
        <div data-apercu hidden></div>
        <div class="actions">
          <button class="btn contour" type="submit" data-lire>Lire le fichier</button>
          <button class="btn plein" type="button" data-remplacer hidden>Remplacer la liste ${promo}</button>
        </div>
      </form>

      <section class="pile-petite">
        <h2 class="titre-section">Avancement de la promo ${promo}</h2>
        <p class="aide">${items.length} items dans la liste${promo === 'D1' ? ' (Cardio et Neuro de la D2)' : promo === 'D4' ? ' (D2 et D3)' : ''} · ${couv.etudiants} étudiant${couv.etudiants > 1 ? 's' : ''} actif${couv.etudiants > 1 ? 's' : ''}. Part des révisions faites sur l'ensemble de la promo, sans détail par étudiant.</p>
        ${items.length
          ? html`<div class="carte tableau-defile"><table class="tableau">
              <thead><tr><th>Matière</th><th>Items</th><th>Impératifs</th><th>J0 faites</th><th>J30 faites</th></tr></thead>
              <tbody>${avancement.map((a) => html`<tr><td><strong>${a.m}</strong></td><td>${a.n}</td><td>${a.imp}</td><td>${a.j0} %</td><td>${a.j30} %</td></tr>`)}</tbody>
            </table></div>`
          : vide(`Aucune liste déposée pour la ${promo}.`)}
      </section>
    </div>`,
    monter(el) {
      const form = el.querySelector('[data-import]');
      const apercu = el.querySelector('[data-apercu]');
      const remplacer = el.querySelector('[data-remplacer]');
      el.addEventListener('click', async (e) => {
        const p = e.target.closest('[data-promo]');
        if (p) {
          sessionStorageEcrire(p.dataset.promo);
          return app.rafraichir();
        }
        if (!e.target.closest('[data-remplacer]') || !lu) return;
        remplacer.disabled = true;
        try {
          const n = await app.api.remplacerProgramme(promo, lu.items);
          app.message(`Liste ${promo} enregistrée : ${n} items.`);
          app.rafraichir();
        } catch (err) {
          app.message(err.message, 'erreur');
          remplacer.disabled = false;
        }
      });
      form.addEventListener('change', () => {
        lu = null;
        remplacer.hidden = true;
        apercu.hidden = true;
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fichier = form.fichier.files[0];
        if (!fichier) return;
        const bouton = form.querySelector('[data-lire]');
        bouton.disabled = true;
        try {
          const { default: JSZip } = await import('jszip');
          lu = lireListing(await lireXlsx(await fichier.arrayBuffer(), JSZip), promo);
          if (!lu.items.length) throw new Error("Aucun item trouvé dans ce fichier : vérifiez qu'il s'agit bien du listing d'items.");
          const matieres = grouperMatieres(lu.items);
          apercu.innerHTML = String(html`<div class="pile-petite">
            <strong>${lu.items.length} items dans ${matieres.length} matières (${parCle(lu.items).length} items différents)</strong>
            <div class="puces-matieres">${matieres.map(([m, l]) => html`<span class="puce">${m} <span>${l.length}</span></span>`)}</div>
            ${lu.alertes.length ? html`<ul class="liste-simple aide">${lu.alertes.map((a) => html`<li>${a}</li>`)}</ul>` : ''}
          </div>`);
          apercu.hidden = false;
          remplacer.hidden = false;
          remplacer.disabled = false;
        } catch (err) {
          lu = null;
          app.message(err.message, 'erreur');
        } finally {
          bouton.disabled = false;
        }
      });
    },
  };
}

// Promo choisie gardée le temps de la session (l'onglet reste sur la même promo).
function sessionStorageLire() {
  try {
    return sessionStorage.getItem('mdepi-admin-items-promo');
  } catch {
    return null;
  }
}
function sessionStorageEcrire(p) {
  try {
    sessionStorage.setItem('mdepi-admin-items-promo', p);
  } catch {
    /* ignoré */
  }
}
