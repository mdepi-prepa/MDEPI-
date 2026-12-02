// Back-office : séances du planning, replays et documents.
import { lireItems } from '../../lib/items-qcm.js';
import { html } from '../../lib/html.js';
import { LIEUX, CODES_PROMOS, couleurPromo } from '../../lib/promos.js';
import { MATIERES, TOUTES_MATIERES } from '../../lib/matieres.js';
import { dateCourte, plageHoraire, versChampsDate, depuisChampsDate } from '../../lib/dates.js';
import { enteteAdmin } from './index.js';
import { casesPromos } from './annonces.js';
import { etiquettes, vide } from '../commun.js';
import { CATEGORIES, categorieDe, qcmLibre } from '../../lib/qcm.js';

export async function vueAdminSeances(app) {
  const seances = (await app.api.seances()).filter((s) => !qcmLibre(s));
  const maintenant = new Date();
  const aVenir = seances.filter((s) => new Date(s.fin) > maintenant);
  const passees = seances.filter((s) => new Date(s.fin) <= maintenant).reverse();
  const tableau = (liste) =>
    liste.length
      ? html`<div class="tableau-defile"><table class="tableau">
          <thead><tr><th>Date</th><th>Séance</th><th>Promos</th><th>État</th></tr></thead>
          <tbody>${liste.map(
            (s) => html`<tr>
              <td>${dateCourte(s.debut)}<br><span class="aide">${plageHoraire(s.debut, s.fin)}</span></td>
              <td><a href="#/admin/seances/${s.id}"><strong>${s.titre}</strong></a><br><span class="aide">${s.lieu}</span></td>
              <td>${s.promos.join(', ')}${s.groupes.length ? html`<br><span class="aide">${s.groupes.length} groupe(s)</span>` : ''}</td>
              <td><div class="etiquettes">${etiquettes(s)}${new Date(s.fin) <= maintenant && !s.epreuve ? (s.replay_url ? html`<span class="etiquette">Replay</span>` : html`<span class="etiquette modifiee">Sans replay</span>`) : ''}</div></td>
            </tr>`
          )}</tbody></table></div>`
      : vide('Aucune séance.');

  return {
    titre: 'Planning',
    html: html`<div class="page">
      ${enteteAdmin('Planning et replays')}
      <a class="btn plein" href="#/admin/seances/nouvelle">+ Nouvelle séance</a>
      <h2 class="titre-section">À venir (${aVenir.length})</h2>
      ${tableau(aVenir)}
      <h2 class="titre-section">Passées (${passees.length})</h2>
      ${tableau(passees)}
    </div>`,
  };
}

const VIDE = {
  titre: '',
  matiere: '',
  debut: null,
  fin: null,
  lieu: LIEUX[0],
  presentiel: true,
  zoom_url: '',
  epreuve: false,
  annulee: false,
  promos: [],
  groupes: [],
  replay_url: '',
  replay_duree_min: null,
  modifiee_le: null,
  categorie: 'conference',
};

// id : identifiant, ou « nouvelle ». copie : séance à dupliquer (même
// contenu, à poser sur une autre date ou un autre groupe). epreuve : nouvelle épreuve.
export async function vueAdminSeance(app, { id, copie, epreuve }) {
  const nouvelle = id === 'nouvelle';
  let s;
  if (copie) {
    const source = await app.api.seance(copie);
    // Une épreuve dupliquée garde le même QCM et le même classement (même série).
    s = source && { ...VIDE, ...source, id: undefined, serie: source.serie || source.id, annulee: false, modifiee_le: null, replay_url: '', replay_duree_min: null };
  } else s = nouvelle ? { ...VIDE, epreuve: !!epreuve } : await app.api.seance(id);
  if (!s) return { html: html`<div class="page">${enteteAdmin('Séance introuvable', '#/admin/seances')}</div>` };
  // Ajout d'un groupe à une épreuve : nouvelle date et nouveau groupe à choisir.
  const ajoutGroupe = !!copie && s.epreuve;
  // Toutes les dates (une par groupe) de cette épreuve : même QCM, même classement.
  const serie = s.epreuve && (copie || !nouvelle) ? await app.api.seancesSerie(copie || id) : [];
  const actives = serie.filter((x) => !x.annulee);
  const heureSource = ajoutGroupe ? versChampsDate(s.debut).heure : null;
  if (ajoutGroupe) Object.assign(s, { debut: null, groupes: [] });
  // Dates déjà passées « toute la promo » : on demande quel groupe les a passées,
  // sinon les groupes suivants verraient le sujet et la correction en avance.
  const aPreciser = ajoutGroupe ? actives.filter((x) => !x.groupes.length) : [];
  const retour = s.epreuve ? '#/admin/epreuves' : '#/admin/seances';
  const nom = s.epreuve ? 'épreuve' : 'séance';
  const [groupes, tousDocs, resultats] = await Promise.all([
    app.api.groupes(),
    nouvelle ? [] : app.api.documents(id),
    s.epreuve && !nouvelle && serie.length ? app.api.resultatsEpreuve(id).catch(() => []) : [],
  ]);
  const nomsGroupes = (x) => x.groupes.map((g) => groupes.find((y) => y.id === g)?.nom).filter(Boolean).join(', ') || 'Toute la promo';
  const copiesDe = (x) => resultats.filter((r) => r.seance_id === x.id).length;
  const etat = (x) => (x.annulee ? 'Annulée' : new Date(x.fin) <= new Date() ? 'Passée' : new Date(x.debut) <= new Date() ? 'En cours' : 'À venir');
  // Seulement les PDF déposés sur cette séance (pas ceux des autres groupes de la série).
  const docs = tousDocs.filter((d) => d.seance_id === id);
  const deb = s.debut ? versChampsDate(s.debut) : { date: '', heure: heureSource || '18:30' };
  const fin = s.fin ? versChampsDate(s.fin) : { heure: '21:30' };
  const lieuAutre = s.lieu && !LIEUX.includes(s.lieu);
  const matiereAutre = s.matiere && s.matiere !== TOUTES_MATIERES && !MATIERES.includes(s.matiere);

  const vue = html`<div class="page">
    ${enteteAdmin(ajoutGroupe ? 'Ajouter un groupe' : copie ? 'Dupliquer la séance' : nouvelle ? (s.epreuve ? 'Nouvelle épreuve' : 'Nouvelle séance') : `Modifier la ${nom}`, ajoutGroupe ? `#/admin/seances/${copie}` : retour)}
    ${ajoutGroupe
      ? html`<div class="carte pile-mini">
          <p><strong>${s.titre}</strong> : même épreuve, pas de copie. Choisissez la date du nouveau groupe et cochez-le.</p>
          <p class="aide">Même QCM, et un seul classement : les notes des groupes déjà passés restent, celles du nouveau groupe s'y ajoutent à la fin de son épreuve. Personne n'est compté absent à la date d'un autre groupe.</p>
          ${serie.length ? html`<ul class="liste-simple">${serie.map((x) => html`<li><strong>${nomsGroupes(x)}</strong> · ${dateCourte(x.debut)}, ${plageHoraire(x.debut, x.fin)}${x.annulee ? ' (annulée)' : ''}</li>`)}</ul>` : ''}
        </div>`
      : copie ? html`<p class="aide">Copie de « ${s.titre} ». Changez la date et le groupe, puis enregistrez.</p>` : ''}
    ${s.epreuve && !nouvelle && !copie
      ? html`<div class="carte ligne-info"><span class="pile-mini"><strong>QCM de l'épreuve</strong><span class="aide">Import Théia, aperçu corrigé, résultats, notes et sauvegarde des copies.</span></span>
          <a class="btn plein" href="#/admin/epreuves/${s.id}/qcm">Ouvrir</a></div>`
      : ''}
    ${s.epreuve && !nouvelle && !copie && !qcmLibre(s)
      ? html`<section class="carte pile">
          <h2 class="titre-section">Groupes et dates</h2>
          <p class="aide">Une seule épreuve pour tous les groupes : même QCM et un classement commun. Pour la faire passer à un autre groupe, ajoutez-le ici (inutile de recréer l'épreuve).</p>
          <div>${serie.map(
            (x) => html`<div class="ligne-info" style="padding-left: 0; padding-right: 0"><span class="pile-mini"><strong>${nomsGroupes(x)}</strong><span class="aide">${dateCourte(x.debut)}, ${plageHoraire(x.debut, x.fin)} · ${etat(x)}${s.epreuve && copiesDe(x) ? ` · ${copiesDe(x)} copie${copiesDe(x) > 1 ? 's' : ''}` : ''}</span></span>
              ${x.id === s.id ? html`<span class="aide">Cette date</span>` : html`<a class="lien-petit" href="#/admin/seances/${x.id}">Modifier</a>`}</div>`
          )}</div>
          ${actives.length > 1 && actives.some((x) => !x.groupes.length)
            ? html`<p class="alerte attention">Une date concerne « toute la promo » alors que l'épreuve est passée par plusieurs groupes : cochez le groupe concerné sur cette date, sinon les autres groupes voient le sujet et la correction en avance.</p>`
            : ''}
          <div class="actions"><a class="btn contour" href="#/admin/seances/copie/${s.id}">+ Ajouter un groupe</a></div>
        </section>`
      : ''}
    <form class="carte pile" id="f-seance">
      <div class="pile" ${ajoutGroupe ? 'hidden' : ''}>
      <label class="champ"><span>Titre</span><input name="titre" required value="${s.titre}" placeholder="${s.epreuve ? 'CCB n°3 · examen blanc' : 'Cardiologie : syndromes coronariens aigus'}"></label>
      <label class="champ"><span>Matière</span>
        <select name="matiere">
          <option value="" ${s.matiere ? '' : 'selected'}>Choisir…</option>
          <option ${s.matiere === TOUTES_MATIERES ? 'selected' : ''}>${TOUTES_MATIERES}</option>
          ${MATIERES.map((m) => html`<option ${s.matiere === m ? 'selected' : ''}>${m}</option>`)}
          <option value="__autre" ${matiereAutre ? 'selected' : ''}>Autre…</option>
        </select></label>
      <label class="champ" data-matiere-autre ${matiereAutre ? '' : 'hidden'}><span>Autre matière</span><input name="matiere_autre" value="${matiereAutre ? s.matiere : ''}" placeholder="Ex. Méthodologie, Lecture critique d’article"></label>
      </div>
      <p class="aide" data-libre-info ${qcmLibre(s) ? '' : 'hidden'}>QCM en accès libre : ni date ni horaire, il apparaît tout de suite dans Entraînement pour les promos cochées.</p>
      <label class="champ" data-libre-items ${qcmLibre(s) ? '' : 'hidden'}><span>Items EDN (numéros de l'EDN Tracker, séparés par des virgules)</span><input name="items" value="${(s.items || []).join(', ')}" placeholder="Ex. 339, 231" inputmode="text" autocomplete="off"></label>
      <div class="pile" data-horaire ${qcmLibre(s) ? 'hidden' : ''}>
      <div class="grille-3">
        <label class="champ"><span>Date</span><input type="date" name="date" required value="${deb.date}"></label>
        <label class="champ"><span>Début</span><input type="time" name="h_debut" required value="${deb.heure}"></label>
        <label class="champ"><span>Fin</span><input type="time" name="h_fin" required value="${fin.heure}"></label>
      </div>
      <label class="champ"><span>Lieu</span>
        <select name="lieu">
          ${LIEUX.map((l) => html`<option ${s.lieu === l ? 'selected' : ''}>${l}</option>`)}
          <option value="__autre" ${lieuAutre ? 'selected' : ''}>Autre adresse…</option>
        </select></label>
      <label class="champ" data-autre ${lieuAutre ? '' : 'hidden'}><span>Autre adresse</span><input name="lieu_autre" value="${lieuAutre ? s.lieu : ''}"></label>
      <label class="champ"><span>Lien Zoom (laisser vide si pas de Zoom)</span><input type="url" name="zoom_url" value="${s.zoom_url || ''}" placeholder="https://zoom.us/j/…"></label>
      </div>
      <div class="pile" ${ajoutGroupe ? 'hidden' : ''}>
      <div class="cases">
        <label class="case"><input type="checkbox" name="epreuve" ${s.epreuve ? 'checked' : ''}> Épreuve notée (CCB, examen blanc)</label>
        ${nouvelle ? '' : html`<label class="case"><input type="checkbox" name="annulee" ${s.annulee ? 'checked' : ''}> Séance annulée</label>`}
      </div>
      <fieldset class="cases" data-categorie ${s.epreuve ? '' : 'hidden'}><legend>Onglet dans Entraînement</legend>
        <label class="case"><input type="radio" name="categorie" value="conference" ${categorieDe(s) === 'conference' ? 'checked' : ''}> ${CATEGORIES.conference} : épreuve notée à cette date (planning, classement), rejouable une fois finie</label>
        <label class="case"><input type="radio" name="categorie" value="entrainement" ${categorieDe(s) === 'entrainement' ? 'checked' : ''}> ${CATEGORIES.entrainement} : en accès libre dans Entraînement, sans date ni horaire, avec la correction, hors planning</label>
        <label class="case"><input type="radio" name="categorie" value="coaching" ${categorieDe(s) === 'coaching' ? 'checked' : ''}> ${CATEGORIES.coaching} : idem, dans l'onglet QCM coaching</label>
      </fieldset>
      ${casesPromos('promos', s.promos)}
      </div>
      <fieldset class="cases" data-groupes ${qcmLibre(s) ? 'hidden' : ''}><legend>${ajoutGroupe ? 'Nouveau groupe' : 'Groupes de rotation (aucun coché = toute la promo)'}</legend>
        ${groupes.length
          ? groupes.filter((g) => !ajoutGroupe || s.promos.includes(g.promo)).map(
              (g) => html`<label class="case case-promo" data-promo-groupe="${g.promo}" style="--c: ${couleurPromo(g.promo)}"><input type="checkbox" name="groupes" value="${g.id}" ${s.groupes.includes(g.id) ? 'checked' : ''}> ${g.promo} · ${g.nom}</label>`
            )
          : html`<span class="aide">Aucun groupe créé (voir Comptes).</span>`}
      </fieldset>
      ${aPreciser.map(
        (x) => html`<fieldset class="cases"><legend>Quel groupe a passé l'épreuve le ${dateCourte(x.debut)} ? (elle concerne aujourd'hui toute la promo)</legend>
          ${groupes.filter((g) => x.promos.includes(g.promo)).map(
            (g) => html`<label class="case case-promo" style="--c: ${couleurPromo(g.promo)}"><input type="checkbox" name="groupes_${x.id}" value="${g.id}"> ${g.promo} · ${g.nom}</label>`
          )}
        </fieldset>`
      )}
      ${ajoutGroupe ? '' : html`<h2 class="titre-section">Replay</h2>`}
      <div class="grille-2" ${ajoutGroupe ? 'hidden' : ''}>
        <label class="champ"><span>Lien de l'enregistrement Zoom</span><input type="url" name="replay_url" value="${s.replay_url || ''}" placeholder="https://zoom.us/rec/share/…"></label>
        <label class="champ"><span>Durée (minutes)</span><input type="number" min="1" name="replay_duree_min" value="${s.replay_duree_min ?? ''}"></label>
      </div>
      <p class="erreur" role="alert" hidden></p>
      <div class="actions">
        <button class="btn plein" type="submit">${ajoutGroupe ? 'Ajouter ce groupe' : 'Enregistrer'}</button>
        ${nouvelle || s.epreuve ? '' : html`<a class="btn contour" href="#/admin/seances/copie/${s.id}">Dupliquer pour un autre groupe</a>`}
        ${nouvelle ? '' : html`<button class="btn lien rouge" type="button" data-action="supprimer">Supprimer la ${nom}</button>`}
      </div>
    </form>

    ${ajoutGroupe
      ? ''
      : nouvelle
      ? html`<p class="aide">Enregistrez la séance pour pouvoir y déposer les supports et les diapos de correction.</p>`
      : html`<section class="carte pile">
          <h2 class="titre-section">Supports (PDF)</h2>
          ${docs.length
            ? html`<div class="liste">${docs.map(
                (d) => html`<div class="ligne-info"><span>${d.titre}</span>
                  <button class="btn lien rouge" data-suppr-doc="${d.id}">Retirer</button></div>`
              )}</div>`
            : html`<p class="aide">Aucun document.</p>`}
          <form id="f-doc" class="grille-2">
            <input type="hidden" name="type" value="support">
            <label class="champ"><span>Fichier PDF</span><input type="file" name="fichier" accept="application/pdf" required></label>
            ${s.epreuve ? html`<p class="aide">Les étudiants voient le support à la fin de leur épreuve.</p>` : ''}
            <button class="btn contour" type="submit">Déposer</button>
          </form>
        </section>`}
  </div>`;

  function monter(el) {
    const form = el.querySelector('#f-seance');
    const erreur = form.querySelector('.erreur');
    const champAutre = form.querySelector('[data-autre]');
    form.lieu.addEventListener('change', () => (champAutre.hidden = form.lieu.value !== '__autre'));
    const champMatiere = form.querySelector('[data-matiere-autre]');
    form.matiere.addEventListener('change', () => {
      champMatiere.hidden = form.matiere.value !== '__autre';
      form.matiere_autre.required = !champMatiere.hidden;
      if (!champMatiere.hidden) form.matiere_autre.focus();
    });
    const champCategorie = form.querySelector('[data-categorie]');
    // QCM d'entraînement ou coaching : accès libre, ni date, ni horaire, ni lieu, ni groupe.
    const libre = () => form.epreuve.checked && (form.categorie.value || 'conference') !== 'conference';
    const basculer = () => {
      champCategorie.hidden = !form.epreuve.checked;
      const l = libre();
      form.querySelector('[data-horaire]').hidden = l;
      form.querySelector('[data-libre-info]').hidden = !l;
      form.querySelector('[data-libre-items]').hidden = !l;
      form.querySelector('[data-groupes]').hidden = l;
      for (const n of ['date', 'h_debut', 'h_fin']) form[n].required = !l;
    };
    form.epreuve.addEventListener('change', basculer);
    for (const r of form.querySelectorAll('[name=categorie]')) r.addEventListener('change', basculer);
    basculer();
    form.matiere_autre.required = !champMatiere.hidden;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const enLibre = libre();
      // Accès libre : la date sert seulement à l'ordre d'affichage (création).
      const debut = enLibre ? (!nouvelle && qcmLibre(s) ? new Date(s.debut) : new Date()) : depuisChampsDate(d.get('date'), d.get('h_debut'));
      const finD = enLibre ? new Date(debut.getTime() + 60000) : depuisChampsDate(d.get('date'), d.get('h_fin'));
      const lieu = enLibre ? 'En ligne' : d.get('lieu') === '__autre' ? String(d.get('lieu_autre')).trim() : d.get('lieu');
      const promos = d.getAll('promos').filter((p) => CODES_PROMOS.includes(p));
      erreur.hidden = true;
      const groupesCoches = enLibre ? [] : d.getAll('groupes').filter((gid) => promos.includes(groupes.find((g) => g.id === gid)?.promo));
      // Une épreuve passée par plusieurs groupes doit cibler son groupe : sinon
      // toute la promo verrait le sujet et la correction dès le premier groupe.
      const serieMultiGroupes = !enLibre && d.has('epreuve') && (copie || s.serie || actives.length > 1);
      // Groupes des dates « toute la promo » précisés dans le formulaire d'ajout.
      const precises = aPreciser.map((x) => ({ x, groupes: d.getAll(`groupes_${x.id}`) }));
      // Un groupe n'a qu'une date par épreuve (sa copie et son rang en dépendent).
      const autres = actives.filter((x) => x.id !== s.id).map((x) => precises.find((p) => p.x.id === x.id)?.groupes || x.groupes);
      const doublon = d.has('epreuve') && groupesCoches.find((g) => autres.some((l) => l.includes(g)));
      const probleme = !promos.length
        ? 'Cochez au moins une promo.'
        : finD <= debut
          ? "L'heure de fin doit être après l'heure de début."
          : serieMultiGroupes && !groupesCoches.length
            ? ajoutGroupe ? 'Cochez le nouveau groupe.' : 'Cette épreuve est passée par plusieurs groupes : cochez le groupe concerné.'
            : precises.some((p) => !p.groupes.length)
              ? `Indiquez quel groupe a passé l'épreuve du ${dateCourte(precises.find((p) => !p.groupes.length).x.debut)}`
              : doublon
                ? `Le groupe ${groupes.find((g) => g.id === doublon)?.nom} a déjà une date pour cette épreuve.`
                : '';
      if (probleme) {
        erreur.textContent = probleme;
        erreur.hidden = false;
        return;
      }
      const donnees = {
        titre: String(d.get('titre')).trim(),
        matiere: (d.get('matiere') === '__autre' ? String(d.get('matiere_autre')) : String(d.get('matiere'))).trim(),
        debut: debut.toISOString(),
        fin: finD.toISOString(),
        lieu,
        presentiel: lieu !== 'En ligne',
        zoom_url: enLibre ? null : String(d.get('zoom_url')).trim() || null,
        epreuve: d.has('epreuve'),
        categorie: d.has('epreuve') ? String(d.get('categorie') || 'conference') : 'conference',
        annulee: d.has('annulee'),
        promos,
        // Un groupe n'est gardé que si sa promo est cochée.
        groupes: groupesCoches,
        replay_url: String(d.get('replay_url')).trim() || null,
        replay_duree_min: d.get('replay_duree_min') ? Number(d.get('replay_duree_min')) : null,
      };
      // Items EDN : seulement pour un QCM en accès libre (envoyés aussi vides pour les effacer).
      if (enLibre) donnees.items = lireItems(d.get('items'));
      else if (s.items?.length) donnees.items = [];
      if (copie && donnees.epreuve) Object.assign(donnees, { serie: s.serie, correction_publiee: !!s.correction_publiee, publication: s.publication || 'cloture', publication_le: s.publication_le || null });
      // Changement de salle, d'horaire ou annulation : signalé aux étudiants.
      if (!nouvelle) {
        const change =
          new Date(s.debut).getTime() !== debut.getTime() || new Date(s.fin).getTime() !== finD.getTime() || s.lieu !== lieu || s.annulee !== donnees.annulee;
        donnees.modifiee_le = change ? new Date().toISOString() : s.modifiee_le;
        donnees.id = s.id;
      }
      try {
        const enreg = await app.api.enregistrerSeance(donnees);
        for (const p of precises) await app.api.enregistrerSeance({ id: p.x.id, groupes: p.groupes });
        if (ajoutGroupe) {
          app.message('Groupe ajouté à l’épreuve.');
          return app.naviguer(`admin/seances/${copie}`);
        }
        app.message(s.epreuve ? 'Épreuve enregistrée.' : 'Séance enregistrée.');
        app.naviguer(nouvelle ? `admin/seances/${enreg.id}` : retour.slice(2));
      } catch (err) {
        erreur.textContent = err.message;
        erreur.hidden = false;
      }
    });

    el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-action=supprimer]') && confirm(`Supprimer définitivement cette ${nom} et ses documents ?`)) {
        try {
          // La séance d'abord : la base refuse si des copies en dépendent, et
          // les documents ne sont alors pas perdus.
          await app.api.supprimerSeance(s.id);
        } catch (err) {
          return app.message(err.message, 'erreur');
        }
        for (const doc of docs) await app.api.supprimerDocument(doc).catch(() => {});
        app.naviguer(retour.slice(2));
      }
      const idDoc = e.target.closest('[data-suppr-doc]')?.dataset.supprDoc;
      if (idDoc && confirm('Retirer ce document ?')) {
        const bouton = e.target.closest('[data-suppr-doc]');
        bouton.disabled = true;
        const y = window.scrollY;
        try {
          await app.api.supprimerDocument(docs.find((x) => x.id === idDoc));
          app.message('Document retiré.');
          await app.rafraichir();
          window.scrollTo(0, y); // rester au même endroit de la page
        } catch (err) {
          bouton.disabled = false;
          app.message(err.message, 'erreur');
        }
      }
    });

    el.querySelector('#f-doc')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      const fichier = d.get('fichier');
      if (!fichier?.size) return;
      if (fichier.size > 50 * 1024 * 1024) return app.message('Fichier trop lourd (50 Mo maximum).', 'erreur');
      try {
        await app.api.ajouterDocument(s.id, d.get('type'), fichier);
        app.message('Document déposé.');
        app.rafraichir();
      } catch (err) {
        app.message(err.message, 'erreur');
      }
    });
  }

  return { html: vue, monter, titre: 'Séance' };
}
