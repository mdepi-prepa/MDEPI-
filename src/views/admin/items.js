// Back-office : EDN Tracker. Dépôt de l'Excel « Listing items » de chaque
// promo (remplace la liste de la promo) et avancement de la promo par matière
// (chiffres globaux, sans nom d'étudiant). Les items des listes D2 et D3
// peuvent aussi être modifiés, ajoutés ou supprimés à la main, matière par matière.
import { html } from '../../lib/html.js';
import { CODES_PROMOS, couleurPromo } from '../../lib/promos.js';
import { lireXlsx, lireListing, grouperMatieres, parCle, PROMOS_IMPORT, PRIORITES, enregistrerItem, supprimerItem } from '../../lib/items.js';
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
  const modifiable = PROMOS_IMPORT.includes(promo);
  const groupes = grouperMatieres(items);
  const ouverte = groupes.find(([m]) => m === matiereOuverte[promo])?.[0] || null;
  const itemsOuverts = ouverte ? groupes.find(([m]) => m === ouverte)[1] : [];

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
        <p class="aide">Choisissez le fichier Excel « Listing items ${promo} » (.xlsx). L'app lit chaque matière et ses items avec les consignes (à faire impérativement, si possible, sur un autre collège, Été). La nouvelle liste remplace l'ancienne, y compris les modifications faites à la main plus bas ; les révisions déjà cochées par les étudiants sont gardées (elles sont rangées par n° d'item).</p>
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
              <tbody>${avancement.map((a) => html`<tr${a.m === ouverte ? ' class="ligne-choisie"' : ''}><td>${modifiable ? html`<button type="button" class="lien-matiere" data-matiere="${a.m}"><strong>${a.m}</strong></button>` : html`<strong>${a.m}</strong>`}</td><td>${a.n}</td><td>${a.imp}</td><td>${a.j0} %</td><td>${a.j30} %</td></tr>`)}</tbody>
            </table></div>`
          : vide(`Aucune liste déposée pour la ${promo}.`)}
      </section>

      ${modifiable && items.length
        ? html`<section class="pile-petite" data-edition>
            <h2 class="titre-section">Modifier les items ${promo}</h2>
            <p class="aide">Choisissez une matière pour voir ses items, les modifier, en ajouter ou en supprimer. Les révisions déjà cochées par les étudiants sont gardées tant que le n° d'item ne change pas.</p>
            <div class="puces-matieres puces-retour">${groupes.map(([m, l]) => html`<button type="button" class="puce${m === ouverte ? ' actif' : ''}" data-matiere="${m}" aria-pressed="${m === ouverte}">${m} <span>${l.length}</span></button>`)}</div>
            ${ouverte
              ? html`<div class="carte pile-petite">
                  <h3 class="titre-matiere-admin">${ouverte} <span class="aide">${itemsOuverts.length} item${itemsOuverts.length > 1 ? 's' : ''}</span></h3>
                  <ul class="liste-items-admin">${itemsOuverts.map((it) => ligneItem(it))}</ul>
                  <div data-ajout>
                    <button type="button" class="btn contour petit" data-ajouter>+ Ajouter un item en ${ouverte}</button>
                  </div>
                </div>`
              : ''}
            <datalist id="matieres-items">${groupes.map(([m]) => html`<option value="${m}"></option>`)}</datalist>
          </section>`
        : ''}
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
        const m = e.target.closest('[data-matiere]');
        if (m) {
          matiereOuverte[promo] = matiereOuverte[promo] === m.dataset.matiere && m.classList.contains('puce') ? null : m.dataset.matiere;
          app.rafraichir(true);
          if (!m.classList.contains('puce')) requestAnimationFrame(() => document.querySelector('[data-edition]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          return;
        }
        const modif = e.target.closest('[data-modifier]');
        if (modif) {
          const li = modif.closest('[data-id]');
          const it = items.find((x) => x.id === li.dataset.id);
          if (it) {
            fermerFormulaires();
            li.dataset.avant = li.innerHTML;
            li.classList.add('en-edition');
            li.innerHTML = String(formulaireItem(it));
            li.querySelector('[name=nom]').focus();
          }
          return;
        }
        if (e.target.closest('[data-ajouter]')) {
          fermerFormulaires();
          const zone = el.querySelector('[data-ajout]');
          zone.dataset.avant = zone.innerHTML;
          zone.innerHTML = String(formulaireItem({ matiere: ouverte, numero: '', nom: '', priorite: '', college: '', ete: false, note: '' }, true));
          zone.querySelector('[name=numero]').focus();
          return;
        }
        if (e.target.closest('[data-annuler]')) return fermerFormulaires();
        const suppr = e.target.closest('[data-supprimer]');
        if (suppr) {
          const it = items.find((x) => x.id === suppr.closest('[data-id]').dataset.id);
          if (!it || !confirm(`Supprimer l'item ${it.numero} « ${it.nom} » de ${it.matiere} ? Les révisions déjà cochées par les étudiants sont gardées.`)) return;
          return enregistrer(supprimerItem(items, it.id), `Item ${it.numero} supprimé de ${it.matiere}.`, suppr);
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
      // Formulaire d'un item (modification ou ajout).
      el.addEventListener('submit', (e) => {
        const f = e.target.closest('[data-form-item]');
        if (!f) return;
        e.preventDefault();
        const champs = Object.fromEntries(['numero', 'nom', 'matiere', 'priorite', 'college', 'note'].map((k) => [k, f[k].value]));
        champs.ete = f.ete.checked;
        const id = f.dataset.formItem || null;
        const r = enregistrerItem(items, id, champs);
        if (r.erreur) return app.message(r.erreur, 'erreur');
        const nouveau = r.items.find((x) => (id ? x.id === id : !x.id));
        if (nouveau.matiere !== ouverte) matiereOuverte[promo] = nouveau.matiere;
        enregistrer(r.items, id ? `Item ${nouveau.numero} enregistré.` : `Item ${nouveau.numero} ajouté en ${nouveau.matiere}.`, f.querySelector('[type=submit]'));
      });
      function fermerFormulaires() {
        el.querySelectorAll('[data-avant]').forEach((z) => {
          z.innerHTML = z.dataset.avant;
          delete z.dataset.avant;
          z.classList.remove('en-edition');
        });
      }
      async function enregistrer(liste, message, bouton) {
        if (bouton) bouton.disabled = true;
        try {
          await app.api.remplacerProgramme(promo, liste);
          app.message(message);
          app.rafraichir(true);
        } catch (err) {
          app.message(err.message, 'erreur');
          if (bouton) bouton.disabled = false;
        }
      }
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

// Matière dépliée pour la modification, par promo (gardée en changeant d'onglet).
const matiereOuverte = {};

function ligneItem(it) {
  return html`<li class="item-admin" data-id="${it.id}">
    <span class="num-item-admin">${it.numero}</span>
    <span class="pile-mini">
      <span>${it.nom}</span>
      <span class="etiquettes-item">${it.priorite ? html`<span class="prio prio-${it.priorite}">${PRIORITES[it.priorite]}</span>` : ''}${it.college ? html`<span class="aide">${it.college}</span>` : ''}${it.ete ? html`<span class="prio prio-ete">Été</span>` : ''}${it.note ? html`<span class="aide">· ${it.note}</span>` : ''}</span>
    </span>
    <span class="actions-ligne">
      <button type="button" class="btn lien" data-modifier>Modifier</button>
      <button type="button" class="btn lien rouge" data-supprimer>Supprimer</button>
    </span>
  </li>`;
}

function formulaireItem(it, nouveau = false) {
  return html`<form class="form-item-admin" data-form-item="${nouveau ? '' : it.id}">
    <div class="grille-item-admin">
      <label class="champ"><span>N° d'item</span><input name="numero" value="${it.numero}" placeholder="231 (vide = HC)" autocomplete="off"></label>
      <label class="champ"><span>Intitulé</span><input name="nom" value="${it.nom}" required autocomplete="off"></label>
      <label class="champ"><span>Matière</span><input name="matiere" value="${it.matiere}" list="matieres-items" required autocomplete="off"></label>
      <label class="champ"><span>Consigne</span><select name="priorite">
        <option value="">Aucune</option>
        ${Object.entries(PRIORITES).map(([k, v]) => html`<option value="${k}"${it.priorite === k ? ' selected' : ''}>${v}</option>`)}
      </select></label>
      <label class="champ"><span>Collège indiqué</span><input name="college" value="${it.college}" placeholder="ex. Cardio" autocomplete="off"></label>
      <label class="champ"><span>Précision</span><input name="note" value="${it.note}" placeholder="ex. partie diagnostic" autocomplete="off"></label>
    </div>
    <label class="case"><input type="checkbox" name="ete" ${it.ete ? 'checked' : ''}> À faire l'été</label>
    <div class="actions">
      <button type="button" class="btn contour petit" data-annuler>Annuler</button>
      <button type="submit" class="btn plein petit">${nouveau ? "Ajouter l'item" : 'Enregistrer'}</button>
    </div>
  </form>`;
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
