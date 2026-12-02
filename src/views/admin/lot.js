// Back-office › Épreuves › Importer des QCM d'entraînement en lot.
// Un seul ZIP (lots.json + un dossier par QCM) : chaque lot devient un QCM en
// accès libre (sans date ni horaire) dans Entraînement. Un lot dont le titre
// existe déjà en accès libre est passé : on peut relancer l'import sans doublon.
import { html } from '../../lib/html.js';
import { CODES_PROMOS } from '../../lib/promos.js';
import { lireFichiers } from '../../lib/qti.js';
import { lireLots, qcmDuLot, seanceDuLot } from '../../lib/import-lot.js';
import { CATEGORIES, qcmLibre } from '../../lib/qcm.js';
import { enteteAdmin } from './index.js';

const PROMOS_PAR_DEFAUT = ['D2', 'D3', 'D4'];

export async function vueAdminLot(app) {
  let fichiers = null, lots = [], arreter = false;
  const vue = html`<div class="page">
    ${enteteAdmin("Importer des QCM d'entraînement en lot", '#/admin/epreuves')}
    <section class="carte pile">
      <p class="aide">Déposez le ZIP préparé à partir de Théia (avec son fichier lots.json). Chaque DP, KFP ou série de QI devient un QCM en accès libre dans Entraînement : pas de date, pas d'horaire, correction après chaque question. Un QCM déjà présent (même titre) n'est pas recréé.</p>
      <label class="champ"><span>ZIP des QCM</span><input type="file" data-fichier accept=".zip,application/zip"></label>
      <div data-apercu></div>
    </section>
  </div>`;

  function monter(el) {
    const apercu = el.querySelector('[data-apercu]');
    el.querySelector('[data-fichier]').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      apercu.innerHTML = '<p class="aide">Lecture du ZIP…</p>';
      try {
        fichiers = await lireFichiers([f]);
        const r = await lireLots(fichiers);
        if (r.erreur) return (apercu.innerHTML = String(html`<p class="erreur">${r.erreur}</p>`));
        const existants = new Set((await app.api.seances()).filter(qcmLibre).map((s) => s.titre));
        lots = r.lots.map((l) => ({ ...l, deja: existants.has(l.titre) }));
        const nouveaux = lots.filter((l) => !l.deja);
        const parMatiere = {};
        for (const l of nouveaux) parMatiere[l.matiere || 'Sans matière'] = (parMatiere[l.matiere || 'Sans matière'] || 0) + 1;
        apercu.innerHTML = String(html`
          <p><strong>${lots.length} QCM</strong> dans le ZIP (${lots.reduce((n, l) => n + (l.questions || 0), 0)} questions)${lots.length - nouveaux.length ? `, dont ${lots.length - nouveaux.length} déjà importés` : ''}.</p>
          <div class="tableau-defile"><table class="tableau"><thead><tr><th>Matière</th><th>QCM à créer</th></tr></thead>
            <tbody>${Object.entries(parMatiere).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([m, n]) => html`<tr><td>${m}</td><td>${n}</td></tr>`)}</tbody></table></div>
          <form class="pile" data-options>
            <fieldset class="cases"><legend>Promos qui verront ces QCM</legend>
              ${CODES_PROMOS.map((c) => html`<label class="case"><input type="checkbox" name="promos" value="${c}" ${PROMOS_PAR_DEFAUT.includes(c) ? 'checked' : ''}> ${c}</label>`)}</fieldset>
            <fieldset class="cases"><legend>Onglet dans Entraînement</legend>
              <label class="case"><input type="radio" name="categorie" value="entrainement" checked> ${CATEGORIES.entrainement}</label>
              <label class="case"><input type="radio" name="categorie" value="coaching"> ${CATEGORIES.coaching}</label></fieldset>
            <div class="actions">${nouveaux.length
              ? html`<button class="btn plein" type="submit">Importer ${nouveaux.length} QCM</button>`
              : html`<span class="aide">Tout est déjà importé.</span>`}</div>
          </form>
          <div data-progres></div>`);
        apercu.querySelector('[data-options]').addEventListener('submit', importer);
      } catch (err) {
        apercu.innerHTML = String(html`<p class="erreur">Lecture impossible : ${err.message}</p>`);
      }
    });

    async function importer(e) {
      e.preventDefault();
      const d = new FormData(e.target);
      const promos = d.getAll('promos').filter((p) => CODES_PROMOS.includes(p));
      if (!promos.length) return app.message('Cochez au moins une promo.', 'erreur');
      const categorie = d.get('categorie') === 'coaching' ? 'coaching' : 'entrainement';
      const aFaire = lots.filter((l) => !l.deja);
      const progres = apercu.querySelector('[data-progres]');
      e.target.querySelector('button').disabled = true;
      arreter = false;
      const erreurs = [];
      let faits = 0;
      const base = Date.now();
      const afficher = (enCours) => {
        progres.innerHTML = String(html`<div class="pile-mini">
          <p><strong>${faits} / ${aFaire.length}</strong> QCM importés${enCours ? html` · en cours : ${enCours}` : ''}</p>
          <progress max="${aFaire.length}" value="${faits}" style="width: 100%"></progress>
          ${enCours ? html`<button class="btn contour" type="button" data-arreter>Arrêter après ce QCM</button><p class="aide">Gardez cette page ouverte pendant l'import.</p>` : ''}
          ${erreurs.length ? html`<ul class="rapport">${erreurs.map((m) => html`<li class="r-e">${m}</li>`)}</ul>` : ''}
        </div>`);
        progres.querySelector('[data-arreter]')?.addEventListener('click', () => (arreter = true));
      };
      for (const [k, lot] of aFaire.entries()) {
        if (arreter) break;
        afficher(lot.titre);
        let seance = null;
        try {
          const qcm = await qcmDuLot(fichiers, lot);
          if (!qcm.nb) throw new Error('aucune question importable');
          // Le premier lot du ZIP est le plus récent : il s'affiche en tête dans Entraînement.
          seance = await app.api.enregistrerSeance(seanceDuLot(lot, { promos, categorie, debut: new Date(base - k * 1000) }));
          await app.api.importerQcm(seance.id, qcm.dossiers, qcm.images);
          lot.deja = true;
          faits++;
        } catch (err) {
          erreurs.push(`${lot.titre} : ${err.message}`);
          if (seance) await app.api.supprimerSeance(seance.id).catch(() => {});
        }
      }
      afficher(null);
      app.message(`${faits} QCM importé${faits > 1 ? 's' : ''}${erreurs.length ? `, ${erreurs.length} en erreur` : ''}.`, erreurs.length ? 'erreur' : undefined);
    }
  }

  return { titre: 'Import en lot', html: vue, monter };
}
