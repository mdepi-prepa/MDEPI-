// Onglet Stages : deux sous-onglets.
// - Évaluation de stage : la liste des postes de la fac pour sa promo, avec
//   pour chaque service la note moyenne, le nombre d'avis et la date de la
//   dernière évaluation ; fiche du service avec tous les avis ; formulaire
//   pour évaluer son propre stage (anonyme pour les autres étudiants).
// - Scores : fiches récap de scores médicaux, avec calcul en direct.
import { html } from '../lib/html.js';
import { icones } from '../lib/icones.js';
import { couleurPromo, PROMOS } from '../lib/promos.js';
import { enTete, vide } from './commun.js';
import {
  LISTES_PROMO, listePourPromo, RUBRIQUES_AVIS, SATISFACTION, libelleDateAvis, syntheseAvis, avisParService,
  grouperPostes, noteAffichee, niveauNote, verifierAvis, texteRecherche, sansAccents, comparerDates, rappelEvaluation,
} from '../lib/stages.js';
import { jourLocal } from '../lib/items.js';
import { SCORES, SPECIALITES_SCORES, trouverScore, calculerScore, interpreterScore, maximumScore, calculerQTc, interpreterQTc, formuleRetenue, BORNES_QTC, calculerGrossesse, interpreterGrossesse } from '../lib/scores.js';

const ONGLETS = [
  ['evaluation', 'Évaluation de stage', '#/stages'],
  ['scores', 'Scores', '#/stages/scores'],
];
const segments = (actif) => html`<div class="segments" role="tablist">
  ${ONGLETS.map(([t, l, href]) => html`<a role="tab" href="${href}" class="segment${actif === t ? ' actif' : ''}" aria-selected="${actif === t}">${l}</a>`)}
</div>`;

const pastilleNote = (n, grand = false) =>
  html`<span class="pastille-note ${niveauNote(n)}${grand ? ' grande' : ''}" aria-label="${n == null ? 'Pas de note' : `Note ${noteAffichee(n)} sur 10`}">${noteAffichee(n)}</span>`;

const places = (p) => (p.p1 === p.p2 ? `${p.p1} place${p.p1 > 1 ? 's' : ''} par période` : `${p.p1} places en P1, ${p.p2} en P2`);

// ---------------------------------------------------------------------------
// Rappel après la fin d'un stage (Accueil et onglet Stages). « Plus tard »
// le cache sur cet appareil pour ce stage-là ; il disparaît partout dès que
// l'étudiant a fait une évaluation.
// ---------------------------------------------------------------------------
const cleMasque = (promo, r) => `mdepi-rappel-stage-${promo}-${r.fin}`;
export async function bandeauRappelStage(app) {
  const promo = app.profil?.promo;
  if (!promo || !LISTES_PROMO.some(([p]) => p === promo)) return '';
  try {
    const [liste, dates] = await Promise.all([app.api.listeStages(promo), app.api.mesDatesAvisStages()]);
    const r = rappelEvaluation(liste?.rotations, dates, jourLocal());
    if (!r) return '';
    try {
      if (localStorage.getItem(cleMasque(promo, r))) return '';
    } catch {
      /* ignoré */
    }
    return html`<section class="carte rappel-stage" data-rappel-stage="${cleMasque(promo, r)}" aria-label="Évaluer votre stage">
      <span class="rappel-stage-icone">${icones.stage(22)}</span>
      <div class="pile-mini">
        <strong>Votre stage n°${r.numero} est terminé</strong>
        <span>Il s'est fini le ${libelleDateAvis(r.fin)}. Prenez 3 minutes pour évaluer votre service : votre avis aide les promos suivantes à choisir.</span>
        <div class="actions-rappel">
          <a class="btn plein petit" href="#/stages">Évaluer mon stage</a>
          <button type="button" class="btn lien" data-rappel-plus-tard>Plus tard</button>
        </div>
      </div>
    </section>`;
  } catch {
    return ''; // jamais bloquant pour l'écran qui l'affiche
  }
}
export function monterRappelStage(el) {
  el.querySelector('[data-rappel-plus-tard]')?.addEventListener('click', () => {
    const b = el.querySelector('[data-rappel-stage]');
    try {
      localStorage.setItem(b.dataset.rappelStage, '1');
    } catch {
      /* ignoré */
    }
    b.remove();
  });
}

// ---------------------------------------------------------------------------
// Liste des postes (sous-onglet Évaluation de stage)
// ---------------------------------------------------------------------------
export async function vueStages(app, { promo } = {}) {
  const cible = promo && PROMOS[promo] ? listePourPromo(promo) : listePourPromo(app.profil.promo);
  const [liste, services, avis, rappel] = await Promise.all([app.api.listeStages(cible), app.api.servicesStages(), app.api.avisStages(), bandeauRappelStage(app)]);
  const parService = avisParService(avis);
  const mesAvis = avis.filter((a) => a.moi);
  const toutesDates = avis.map((a) => a.date).filter(Boolean).sort(comparerDates);
  const derniereRecue = toutesDates[toutesDates.length - 1];

  const choixPromo = html`<div class="choix-promo" role="group" aria-label="Liste de postes">
    ${LISTES_PROMO.map(
      ([p, annee]) => html`<a href="#/stages/liste/${p}" class="puce puce-promo-liste${p === cible ? ' actif' : ''}" style="--c: ${couleurPromo(p)}" ${p === cible ? html`aria-current="true"` : ''}>${p} · ${annee}</a>`
    )}
  </div>`;

  const ligne = (p) => {
    const s = syntheseAvis(parService.get(p.cle) || []);
    const moi = (parService.get(p.cle) || []).some((a) => a.moi);
    return html`<a class="ligne-stage" href="#/stage/${p.cle}" data-cherche="${texteRecherche(p)}" data-note="${s.moyenne ?? -1}" data-date="${s.derniere || ''}" data-groupe="${p.groupe}">
      ${pastilleNote(s.moyenne)}
      <span class="ligne-stage-corps">
        <span class="ligne-stage-titre">${p.chef}${moi ? html` <span class="etiquette ok">Évalué</span>` : ''}</span>
        <span class="ligne-stage-meta">${p.specialite} · ${p.hopital}</span>
        <span class="ligne-stage-meta">${places(p)} · ${s.nombre ? `${s.nombre} avis` : 'aucun avis'}</span>
        <span class="ligne-stage-date${s.derniere ? '' : ' inconnue'}">${icones.agenda(13)} Dernière éval : ${s.nombre ? libelleDateAvis(s.derniere) : '–'}</span>
      </span>
      ${icones.chevron(16)}
    </a>`;
  };

  const groupes = liste ? grouperPostes(liste.postes) : [];
  const dansListe = new Set((liste?.postes || []).map((p) => p.cle));
  // Services évalués dans le guide de cette promo mais sans poste à ce stage.
  const horsListe = [...parService.keys()]
    .filter((cle) => !dansListe.has(cle) && services[cle]?.horsListe && parService.get(cle).some((a) => a.promo === cible))
    .map((cle) => ({ ...services[cle], groupe: 'Autres services évalués', p1: 0, p2: 0 }));

  const contenu = liste
    ? html`<div class="carte encart-liste">
        <div class="encart-liste-haut">
          <span class="surtitre">LISTE DE LA FAC</span>
          <span class="etiquette promo" style="--c: ${couleurPromo(cible)}">${cible}</span>
        </div>
        <strong>${liste.titre}</strong>
        <span class="aide">${liste.periode} · ${liste.postes.length} services · ${liste.version}</span>
        <span class="aide">${icones.agenda(13)} Dernière évaluation reçue : <strong>${libelleDateAvis(derniereRecue)}</strong></span>
      </div>
      ${mesAvis.length
        ? html`<a class="carte mes-evals" href="#/stage/${mesAvis[0].cle}">${icones.coche(18)}
            <span>Vous avez évalué ${mesAvis.length} stage${mesAvis.length > 1 ? 's' : ''}. Merci !</span>${icones.chevron(16)}</a>`
        : rappel
          ? ''
          : html`<div class="carte invitation-eval">${icones.stage(20)}<span>Votre stage se termine ? Ouvrez son service et touchez <strong>Évaluer ce stage</strong> : votre avis aide les promos suivantes.</span></div>`}
      <div class="barre-filtres">
        <label class="champ champ-flex"><span class="sr">Rechercher un service</span>
          <input type="search" data-recherche placeholder="Rechercher (chef, spécialité, hôpital)" autocomplete="off"></label>
        <label class="champ"><span class="sr">Trier</span>
          <select data-tri>
            <option value="liste">Ordre de la fac</option>
            <option value="note">Mieux notés</option>
            <option value="date">Évalués récemment</option>
          </select></label>
      </div>
      <nav class="puces-matieres" aria-label="Disciplines">
        <button type="button" class="puce actif" data-filtre="">Tout <span>${liste.postes.length}</span></button>
        ${groupes.map(([g, l]) => html`<button type="button" class="puce" data-filtre="${g}">${g} <span>${l.length}</span></button>`)}
      </nav>
      <div data-groupes>
        ${groupes.map(
          ([g, l]) => html`<section class="pile-petite" data-section="${g}">
            <h2 class="surtitre">${g.toUpperCase()} · ${l.length}</h2>
            <div class="carte liste" data-lignes>${l.map(ligne)}</div>
          </section>`
        )}
      </div>
      <section class="pile-petite" data-tries hidden><div class="carte liste" data-lignes-tries></div></section>
      ${horsListe.length
        ? html`<details class="pile-petite hors-liste" data-section="Autres services évalués">
            <summary class="surtitre">AUTRES SERVICES ÉVALUÉS (PAS DE POSTE À CE STAGE) · ${horsListe.length}</summary>
            <div class="carte liste">${horsListe.map(ligne)}</div>
          </details>`
        : ''}
      <div data-aucun hidden>${vide('Aucun service ne correspond à cette recherche.')}</div>`
    : vide('Pas encore de liste de postes pour cette promo.');

  function monter(el) {
    monterRappelStage(el);
    const recherche = el.querySelector('[data-recherche]');
    const tri = el.querySelector('[data-tri]');
    let filtre = '';
    const appliquer = () => {
      const mots = sansAccents(recherche?.value || '').split(/\s+/).filter(Boolean);
      const ok = (l) => mots.every((m) => l.dataset.cherche.includes(m)) && (!filtre || l.dataset.groupe === filtre);
      const modeTri = tri?.value || 'liste';
      const groupesEl = el.querySelector('[data-groupes]');
      const triesEl = el.querySelector('[data-tries]');
      let total = 0;
      if (modeTri === 'liste') {
        // Lignes rendues à leur section d'origine.
        for (const l of el.querySelectorAll('[data-lignes-tries] .ligne-stage')) el.querySelector(`[data-section="${CSS.escape(l.dataset.groupe)}"] [data-lignes]`)?.appendChild(l);
        for (const s of groupesEl.querySelectorAll('[data-section]')) {
          const lignes = [...s.querySelectorAll('.ligne-stage')].sort((a, b) => Number(a.dataset.ordre) - Number(b.dataset.ordre));
          lignes.forEach((l) => l.parentElement.appendChild(l));
          let n = 0;
          for (const l of lignes) n += (l.hidden = !ok(l)) ? 0 : 1;
          s.hidden = !n;
          total += n;
        }
        groupesEl.hidden = false;
        triesEl.hidden = true;
      } else {
        const conteneur = el.querySelector('[data-lignes-tries]');
        const lignes = [...el.querySelectorAll('[data-groupes] .ligne-stage, [data-lignes-tries] .ligne-stage')];
        lignes.sort((a, b) => (modeTri === 'note' ? Number(b.dataset.note) - Number(a.dataset.note) : comparerDates(b.dataset.date, a.dataset.date)));
        for (const l of lignes) {
          conteneur.appendChild(l);
          total += (l.hidden = !ok(l)) ? 0 : 1;
        }
        groupesEl.hidden = true;
        triesEl.hidden = !total;
      }
      el.querySelector('[data-aucun]').hidden = total > 0;
    };
    el.querySelectorAll('.ligne-stage').forEach((l, i) => (l.dataset.ordre = i));
    recherche?.addEventListener('input', appliquer);
    tri?.addEventListener('change', appliquer);
    el.querySelector('.puces-matieres')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-filtre]');
      if (!b) return;
      filtre = b.dataset.filtre;
      el.querySelectorAll('[data-filtre]').forEach((x) => x.classList.toggle('actif', x === b));
      appliquer();
    });
  }

  return {
    monter,
    titre: 'Stages – Évaluation de stage',
    html: html`<div class="page page-stages">
      ${enTete('Stages', app.profil)}
      ${segments('evaluation')}
      ${rappel}
      ${choixPromo}
      ${contenu}
    </div>`,
  };
}

// ---------------------------------------------------------------------------
// Fiche d'un service : synthèse et avis
// ---------------------------------------------------------------------------
function carteAvis(a, ouvert) {
  const rubriques = RUBRIQUES_AVIS.filter(([k]) => a.champs?.[k]);
  const resume = String(a.champs?.avis || '').split('\n')[0];
  const source = a.source === 'app' ? `Évaluation ${a.promo ? `d'un étudiant ${a.promo}` : 'dans l’app'}` : a.source;
  return html`<details class="carte avis-stage${a.moi ? ' mien' : ''}" ${ouvert ? 'open' : ''}>
    <summary>
      ${pastilleNote(a.note)}
      <span class="avis-entete">
        <span class="avis-titre">${a.moi ? 'Votre évaluation' : a.unite || source}</span>
        <span class="aide">${libelleDateAvis(a.date)}${a.unite && !a.moi ? ` · ${source}` : ''}${a.periode ? ` · stage terminé en ${libelleDateAvis(a.periode)}` : ''}</span>
        ${resume ? html`<span class="avis-resume">${resume}</span>` : ''}
      </span>
    </summary>
    <dl class="rubriques-avis">
      ${rubriques.map(([k, l]) => html`<div><dt>${l}</dt><dd>${a.champs[k]}</dd></div>`)}
      ${a.champs?.note_texte && a.source !== 'app' ? html`<div><dt>Note dans le guide</dt><dd>${a.champs.note_texte}</dd></div>` : ''}
    </dl>
  </details>`;
}

export async function vueStage(app, { cle }) {
  const [services, avis] = await Promise.all([app.api.servicesStages(), app.api.avisStages()]);
  const service = services[cle];
  if (!service) return { html: html`<div class="page">${enTete('Stage', null, '#/stages')}${vide('Service introuvable.')}</div>` };
  const ceux = avisParService(avis).get(cle) || [];
  const s = syntheseAvis(ceux);
  const mien = ceux.find((a) => a.moi);
  const listes = await Promise.all(LISTES_PROMO.map(async ([p]) => [p, await app.api.listeStages(p)]));
  const postes = listes.flatMap(([p, l]) => (l?.postes || []).filter((x) => x.cle === cle).map((x) => ({ ...x, promo: p })));
  // Les siens d'abord, puis du plus récent au plus ancien.
  const tries = [...ceux].sort((a, b) => (b.moi === true) - (a.moi === true));

  return {
    titre: `${service.chef} – Stages`,
    html: html`<div class="page page-stages">
      ${enTete(service.chef, null, '#/stages')}
      <p class="sous-titre-stage">${service.specialite} · ${service.hopital || 'Hôpital non précisé'}</p>
      <div class="carte synthese-stage">
        <div class="synthese-note">${pastilleNote(s.moyenne, true)}<span class="aide">${s.nbNotes ? `moyenne sur ${s.nbNotes} note${s.nbNotes > 1 ? 's' : ''}` : 'pas encore de note'}</span></div>
        <dl class="note-details">
          <div><dt>Avis</dt><dd>${s.nombre}</dd></div>
          <div><dt>Dernière éval</dt><dd>${s.nombre ? libelleDateAvis(s.derniere) : '–'}</dd></div>
          ${postes.map((p) => html`<div><dt>Postes ${p.promo}</dt><dd>${p.p1 === p.p2 ? p.p1 : `${p.p1} / ${p.p2}`}</dd></div>`)}
        </dl>
      </div>
      <a class="btn plein" href="#/stage/${cle}/evaluer">${icones.stage(18)} ${mien ? 'Modifier mon évaluation' : 'Évaluer ce stage'}</a>
      ${postes.length ? '' : html`<p class="aide">Ce service n'a pas de poste ouvert au stage n°1 dans les listes de la fac.</p>`}
      <h2 class="surtitre">CE QU'EN DISENT LES ÉTUDIANTS · ${s.nombre}</h2>
      ${tries.length ? tries.map((a, i) => carteAvis(a, i === 0)) : vide('Pas encore d’avis sur ce service. Soyez le premier à l’évaluer !')}
      <p class="aide">Les avis sont anonymes : les autres étudiants ne voient que la promo et la date. Les avis plus anciens viennent des guides des stages MDEPi D2 et D3.</p>
    </div>`,
  };
}

// ---------------------------------------------------------------------------
// Formulaire d'évaluation (une évaluation par étudiant et par service)
// ---------------------------------------------------------------------------
const CHAMPS_FORMULAIRE = [
  ['avis', 'Avis général *', 'Ambiance, encadrement, ce que vous avez appris, à qui le conseilleriez-vous…', 4],
  ['premier_jour', 'Premier jour', 'Heure, étage, à qui se présenter, tenue', 2],
  ['horaires', 'Horaires habituels', 'Ex. 8h30-17h, HDJ le matin seulement', 2],
  ['pathologies', 'Pathologies rencontrées', '', 2],
  ['gestes', 'Gestes réalisés', 'Ex. PL, gazo, ECG, sutures', 2],
  ['presentations', 'Présentations, cours, ECOS de fin de stage', '', 2],
  ['gardes', 'Gardes et astreintes', 'Nombre, organisation', 2],
  ['presence', 'Présence, congés, été', 'Faut-il venir tous les jours ? Possibilité de tourner ?', 2],
];

export async function vueStageEvaluer(app, { cle }) {
  const [services, avis] = await Promise.all([app.api.servicesStages(), app.api.avisStages()]);
  const service = services[cle];
  if (!service) return { html: html`<div class="page">${enTete('Évaluer', null, '#/stages')}${vide('Service introuvable.')}</div>` };
  const mien = avis.find((a) => a.moi && a.cle === cle);
  const v = mien?.champs || {};
  const moisCourant = new Date().toISOString().slice(0, 7);
  const choixSatisfaction = (nom, libelle) => html`<fieldset class="cases cases-satisfaction"><legend>${libelle}</legend>
    ${SATISFACTION.map((t) => html`<label class="choix-pilule"><input type="radio" name="${nom}" value="${t}" ${v[nom] === t ? 'checked' : ''}><span>${t}</span></label>`)}
  </fieldset>`;

  const formulaire = html`<form class="pile formulaire-eval" novalidate>
    <div class="carte pile-petite">
      <fieldset class="cases notes-10"><legend>Note globale sur 10 *</legend>
        ${Array.from({ length: 11 }, (_, n) => html`<label class="choix-pilule note"><input type="radio" name="note" value="${n}" ${mien?.note === n ? 'checked' : ''}><span>${n}</span></label>`)}
      </fieldset>
      <label class="champ">Mois de fin du stage *
        <input type="month" name="periode" value="${mien?.periode || moisCourant}" max="${moisCourant}" required></label>
    </div>
    <div class="carte pile-petite">
      ${choixSatisfaction('semiologie', 'Apprentissage de la sémiologie')}
      ${choixSatisfaction('paraclinique', 'Apprentissage de la paraclinique')}
    </div>
    <div class="carte pile-petite">
      ${CHAMPS_FORMULAIRE.map(([k, l, ph, lignes]) => html`<label class="champ">${l}<textarea name="${k}" rows="${lignes}" placeholder="${ph}" maxlength="3000">${v[k] || ''}</textarea></label>`)}
    </div>
    <p class="aide">${icones.reglages(14)} Votre évaluation est enregistrée sur votre compte. Elle est anonyme pour les autres étudiants : ils voient seulement votre promo et la date.</p>
    <p class="erreur" data-erreur hidden></p>
    <div class="actions">
      <button class="btn plein" type="submit">${mien ? 'Enregistrer les modifications' : 'Envoyer mon évaluation'}</button>
      ${mien ? html`<button class="btn lien rouge" type="button" data-supprimer>Retirer mon évaluation</button>` : ''}
    </div>
  </form>`;

  function monter(el) {
    const f = el.querySelector('form');
    const erreur = el.querySelector('[data-erreur]');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(f);
      const champs = {};
      for (const [k] of CHAMPS_FORMULAIRE) if (String(d.get(k) || '').trim()) champs[k] = String(d.get(k)).trim();
      for (const k of ['semiologie', 'paraclinique']) if (d.get(k)) champs[k] = String(d.get(k));
      const a = { cle, note: d.get('note') == null ? null : Number(d.get('note')), periode: String(d.get('periode') || ''), champs };
      const msg = verifierAvis(a);
      erreur.hidden = !msg;
      erreur.textContent = msg;
      if (msg) return erreur.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const b = f.querySelector('[type=submit]');
      b.disabled = true;
      try {
        await app.api.enregistrerAvisStage(a);
        app.message('Merci, votre évaluation est enregistrée.');
        app.naviguer(`stage/${cle}`);
      } catch (err) {
        app.message(err.message, 'erreur');
        b.disabled = false;
      }
    });
    el.querySelector('[data-supprimer]')?.addEventListener('click', async () => {
      if (!confirm('Retirer votre évaluation de ce service ?')) return;
      await app.api.supprimerAvisStage(cle);
      app.message('Évaluation retirée.');
      app.naviguer(`stage/${cle}`);
    });
  }

  return {
    monter,
    titre: 'Évaluer un stage',
    html: html`<div class="page page-stages">
      ${enTete('Évaluer ce stage', null, `#/stage/${cle}`)}
      <p class="sous-titre-stage"><strong>${service.chef}</strong> · ${service.specialite} · ${service.hopital}</p>
      ${formulaire}
    </div>`,
  };
}

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------
export async function vueScores(app) {
  const ligne = (s) => html`<a class="ligne-doc ligne-score" href="#/score/${s.id}" data-cherche="${sansAccents(`${s.nom} ${s.usage} ${s.specialite}`)}">
    <span class="icone-score">${icones.calcul(18)}</span>
    <span class="ligne-stage-corps"><span class="ligne-stage-titre">${s.nom}</span><span class="ligne-stage-meta">${s.usage}</span></span>
    ${icones.chevron(16)}</a>`;
  const groupes = SPECIALITES_SCORES.map((sp) => [sp, SCORES.filter((s) => s.specialite === sp)]).filter(([, l]) => l.length);

  function monter(el) {
    const r = el.querySelector('[data-recherche]');
    r.addEventListener('input', () => {
      const mots = sansAccents(r.value).split(/\s+/).filter(Boolean);
      let total = 0;
      for (const sec of el.querySelectorAll('[data-specialite]')) {
        let n = 0;
        for (const l of sec.querySelectorAll('[data-cherche]')) n += (l.hidden = !mots.every((m) => l.dataset.cherche.includes(m))) ? 0 : 1;
        sec.hidden = !n;
        total += n;
      }
      el.querySelector('[data-aucun]').hidden = total > 0;
    });
  }

  return {
    monter,
    titre: 'Stages – Scores',
    html: html`<div class="page page-stages">
      ${enTete('Stages', app.profil)}
      ${segments('scores')}
      <p class="aide">${SCORES.length} fiches récap, avec le calcul en direct : cochez les critères (ou saisissez les valeurs), le résultat et sa conduite à tenir s'affichent.</p>
      <label class="champ"><span class="sr">Rechercher un score</span>
        <input type="search" data-recherche placeholder="Rechercher (ex. embolie, cirrhose, QT)" autocomplete="off"></label>
      <div class="grille-scores">
        ${groupes.map(
          ([sp, l]) => html`<section class="pile-petite" data-specialite>
            <h2 class="surtitre">${sp.toUpperCase()} · ${l.length}</h2>
            <div class="carte liste">${l.map(ligne)}</div>
          </section>`
        )}
      </div>
      <div data-aucun hidden>${vide('Aucun score ne correspond à cette recherche.')}</div>
    </div>`,
  };
}

export async function vueScore(app, { id }) {
  const s = trouverScore(id);
  if (!s) return { html: html`<div class="page">${enTete('Score', null, '#/stages/scores')}${vide('Score introuvable.')}</div>` };
  if (s.calcul === 'qtc') return vueQTc(s);
  if (s.calcul === 'grossesse') return vueGrossesse(s);
  const max = maximumScore(s);

  const critere = (cr) =>
    cr.type === 'case'
      ? html`<label class="critere-case"><input type="checkbox" name="${cr.id}">
          <span class="critere-libelle">${cr.libelle}${cr.aide ? html`<small>${cr.aide}</small>` : ''}</span>
          <span class="points">${cr.points > 0 ? '+' : ''}${String(cr.points).replace('.', ',')}</span></label>`
      : html`<fieldset class="critere-choix"><legend>${cr.libelle}${cr.aide ? html` <small>${cr.aide}</small>` : ''}</legend>
          ${cr.options.map(
            ([l, pts], i) => html`<label class="choix-pilule"><input type="radio" name="${cr.id}" value="${i}"><span>${l} <b>${pts > 0 ? '+' : ''}${pts}</b></span></label>`
          )}</fieldset>`;

  function monter(el) {
    const f = el.querySelector('form');
    const maj = () => {
      const rep = {};
      for (const cr of s.criteres) {
        if (cr.type === 'case') rep[cr.id] = f.elements[cr.id].checked;
        else {
          const v = f.querySelector(`[name="${cr.id}"]:checked`);
          if (v) rep[cr.id] = Number(v.value);
        }
      }
      const { total, complet } = calculerScore(s, rep);
      const [niveau, texte] = interpreterScore(s, total, rep);
      const res = el.querySelector('[data-resultat]');
      res.className = `resultat-score ${complet ? niveau : 'attente'}`;
      res.querySelector('[data-total]').textContent = String(total).replace('.', ',');
      res.querySelector('[data-texte]').textContent = complet ? texte : 'Répondez à chaque ligne pour obtenir le résultat.';
    };
    f.addEventListener('change', maj);
    el.querySelector('[data-raz]').addEventListener('click', () => {
      f.reset();
      maj();
    });
    maj();
  }

  return {
    monter,
    titre: `${s.nom} – Scores`,
    html: html`<div class="page page-stages page-score">
      ${enTete(s.nom, null, '#/stages/scores')}
      <p class="sous-titre-stage"><span class="etiquette">${s.specialite}</span> ${s.usage}</p>
      <div class="colonnes-score">
        <div class="resultat-score" data-resultat aria-live="polite">
          <span class="total-score"><span data-total>0</span><small> / ${String(max).replace('.', ',')}</small></span>
          <span data-texte></span>
        </div>
        <form class="carte pile-petite calcul-score">${s.criteres.map(critere)}</form>
        <div class="pile-petite colonne-resultat">
          <button type="button" class="btn contour" data-raz>Tout décocher</button>
          ${s.retenir.length
            ? html`<div class="carte pile-petite"><h2 class="surtitre">À RETENIR</h2><ul class="liste-simple">${s.retenir.map((t) => html`<li>${t}</li>`)}</ul></div>`
            : ''}
          <p class="aide">Fiche de révision MDEPi, d'après les référentiels des collèges. En cas de doute, le référentiel fait foi.</p>
        </div>
      </div>
    </div>`,
  };
}


// Calculateur du QT corrigé : saisie de valeurs au lieu de critères à cocher.
const FORMULES_QTC = [
  ['bazett', 'Bazett', 'QT / √RR'],
  ['fridericia', 'Fridericia', 'QT / ∛RR'],
  ['framingham', 'Framingham', 'QT + 154 × (1 − RR)'],
  ['hodges', 'Hodges', 'QT + 1,75 × (FC − 60)'],
];

function vueQTc(s) {
  const nombre = (nom, libelle, unite, [min, max], aide = '') => html`<label class="champ champ-mesure">
      <span>${libelle}${aide ? html` <small>${aide}</small>` : ''}</span>
      <span class="saisie-unite"><input type="number" name="${nom}" inputmode="numeric" min="${min}" max="${max}" step="1" autocomplete="off"><span>${unite}</span></span>
    </label>`;

  function monter(el) {
    const f = el.querySelector('form');
    const res = el.querySelector('[data-resultat]');
    const maj = () => {
      const mode = f.querySelector('[name="mode"]:checked').value;
      f.querySelector('[data-mode="fc"]').hidden = mode !== 'fc';
      f.querySelector('[data-mode="rr"]').hidden = mode !== 'rr';
      const sexe = f.querySelector('[name="sexe"]:checked')?.value;
      const qt = f.elements.qt.value;
      const v = f.elements[mode].value;
      const r = qt && v ? calculerQTc(mode === 'fc' ? { qt, fc: v } : { qt, rr: v }) : null;
      const tableau = el.querySelector('[data-formules]');
      if (!r) {
        res.className = 'resultat-score attente';
        res.querySelector('[data-total]').textContent = '–';
        res.querySelector('[data-formule]').textContent = '';
        res.querySelector('[data-texte]').textContent = qt && v
          ? `Valeur hors limites : QT entre ${BORNES_QTC.qt[0]} et ${BORNES_QTC.qt[1]} ms, FC entre ${BORNES_QTC.fc[0]} et ${BORNES_QTC.fc[1]} /min, RR entre ${BORNES_QTC.rr[0]} et ${BORNES_QTC.rr[1]} ms.`
          : 'Saisissez le QT et la fréquence cardiaque (ou le RR).';
        for (const td of tableau.querySelectorAll('[data-val]')) td.textContent = '–';
        for (const tr of tableau.querySelectorAll('tr[data-f]')) tr.classList.remove('retenue');
        el.querySelector('[data-conversion]').textContent = '';
        return;
      }
      const cle = formuleRetenue(r);
      const [niveau, texte] = interpreterQTc(r[cle], sexe);
      res.className = `resultat-score ${niveau || 'attente'}`;
      res.querySelector('[data-total]').textContent = r[cle];
      res.querySelector('[data-formule]').textContent = cle === 'bazett' ? 'ms · Bazett' : `ms · Fridericia (FC ${r.fc < 60 ? '< 60' : '> 90'} /min)`;
      res.querySelector('[data-texte]').textContent = texte;
      for (const tr of tableau.querySelectorAll('tr[data-f]')) {
        tr.classList.toggle('retenue', tr.dataset.f === cle);
        tr.querySelector('[data-val]').textContent = `${r[tr.dataset.f]} ms`;
      }
      el.querySelector('[data-conversion]').textContent = mode === 'fc' ? `soit RR = ${r.rr} ms` : `soit FC = ${r.fc} /min`;
    };
    f.addEventListener('submit', (e) => e.preventDefault());
    f.addEventListener('input', maj);
    f.addEventListener('change', maj);
    el.querySelector('[data-raz]').addEventListener('click', () => {
      f.reset();
      maj();
    });
    maj();
  }

  return {
    monter,
    titre: `${s.nom} – Scores`,
    html: html`<div class="page page-stages page-score">
      ${enTete(s.nom, null, '#/stages/scores')}
      <p class="sous-titre-stage"><span class="etiquette">${s.specialite}</span> ${s.usage}</p>
      <div class="colonnes-score">
        <div class="resultat-score attente" data-resultat aria-live="polite">
          <span class="total-score"><span data-total>–</span><small data-formule></small></span>
          <span data-texte></span>
        </div>
        <form class="carte pile-petite calcul-score calcul-qtc">
          ${nombre('qt', 'QT mesuré', 'ms', BORNES_QTC.qt, 'du début du QRS à la fin de T')}
          <fieldset class="critere-choix"><legend>Fréquence</legend>
            <label class="choix-pilule"><input type="radio" name="mode" value="fc" checked><span>Fréquence cardiaque</span></label>
            <label class="choix-pilule"><input type="radio" name="mode" value="rr"><span>Intervalle RR</span></label>
          </fieldset>
          <div data-mode="fc">${nombre('fc', 'Fréquence cardiaque', '/min', BORNES_QTC.fc)}</div>
          <div data-mode="rr" hidden>${nombre('rr', 'Intervalle RR', 'ms', BORNES_QTC.rr, '1 grand carreau = 200 ms à 25 mm/s')}</div>
          <p class="aide" data-conversion></p>
          <fieldset class="critere-choix"><legend>Sexe <small>(les seuils diffèrent)</small></legend>
            <label class="choix-pilule"><input type="radio" name="sexe" value="h"><span>Homme</span></label>
            <label class="choix-pilule"><input type="radio" name="sexe" value="f"><span>Femme</span></label>
          </fieldset>
          <table class="tableau-qtc" data-formules>
            <caption class="surtitre">QTC SELON LA FORMULE</caption>
            <tbody>${FORMULES_QTC.map(([cle, nom, formule]) => html`<tr data-f="${cle}"><th scope="row">${nom}<small>${formule}</small></th><td data-val>–</td></tr>`)}</tbody>
          </table>
        </form>
        <div class="pile-petite colonne-resultat">
          <button type="button" class="btn contour" data-raz>Tout effacer</button>
          <div class="carte pile-petite"><h2 class="surtitre">À RETENIR</h2><ul class="liste-simple">${s.retenir.map((t) => html`<li>${t}</li>`)}</ul></div>
          <p class="aide">Fiche de révision MDEPi, d'après les référentiels des collèges. RR en secondes dans les formules. En cas de doute, le référentiel fait foi.</p>
        </div>
      </div>
    </div>`,
  };
}

// Calendrier de grossesse : dates saisies, âge gestationnel et dates clés.
const fDateG = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const dateG = (iso) => fDateG.format(new Date(`${iso}T12:00:00`));
const periodeG = (j) => (j.du && j.du === j.au ? `le ${dateG(j.du)}` : j.du && j.au ? `du ${dateG(j.du)} au ${dateG(j.au)}` : j.au ? `avant le ${dateG(j.au)}` : `à partir du ${dateG(j.du)}`);

function vueGrossesse(s) {
  const champDate = (nom, libelle, aide = '', valeur = '') => html`<label class="champ champ-mesure">
      <span>${libelle}${aide ? html` <small>${aide}</small>` : ''}</span>
      <span class="saisie-unite"><input type="date" name="${nom}" value="${valeur}"></span>
    </label>`;

  function monter(el) {
    const f = el.querySelector('form');
    const res = el.querySelector('[data-resultat]');
    const zone = el.querySelector('[data-dates]');
    const maj = () => {
      const mode = f.querySelector('[name="mode"]:checked').value;
      f.querySelector('[data-mode="ddr"]').hidden = mode !== 'ddr';
      f.querySelector('[data-mode="debut"]').hidden = mode !== 'debut';
      const r = calculerGrossesse({
        ddr: mode === 'ddr' ? f.elements.ddr.value : null,
        cycle: f.elements.cycle.value,
        debut: mode === 'debut' ? f.elements.debut.value : null,
        jour: f.elements.jour.value,
      });
      if (!r) {
        res.className = 'resultat-score attente';
        res.querySelector('[data-total]').textContent = '–';
        res.querySelector('[data-formule]').textContent = '';
        res.querySelector('[data-texte]').textContent = mode === 'ddr'
          ? 'Saisissez la date des dernières règles (cycle entre 20 et 45 jours).'
          : 'Saisissez la date de début de grossesse donnée par l’échographie.';
        zone.hidden = true;
        return;
      }
      const [niveau, texte] = interpreterGrossesse(r.joursAmenorrhee);
      res.className = `resultat-score ${niveau || 'attente'}`;
      res.querySelector('[data-total]').textContent = r.sa ? `${r.sa.semaines} SA${r.sa.jours ? ` + ${r.sa.jours} j` : ''}` : '–';
      res.querySelector('[data-formule]').textContent = '';
      const sg = r.joursAmenorrhee >= 14 ? Math.floor((r.joursAmenorrhee - 14) / 7) : null;
      res.querySelector('[data-texte]').textContent = sg != null ? `Soit ${sg} semaine${sg > 1 ? 's' : ''} de grossesse · ${texte}` : texte;
      zone.hidden = false;
      zone.querySelector('[data-cles]').innerHTML = html`
        <tr><th scope="row">Début de grossesse</th><td>${dateG(r.debut)}</td></tr>
        ${mode === 'debut' ? html`<tr><th scope="row">Dernières règles théoriques</th><td>${dateG(r.ddrTheorique)}</td></tr>` : ''}
        <tr class="retenue"><th scope="row">Terme prévu (41 SA)</th><td>${dateG(r.terme)}</td></tr>
        <tr><th scope="row">Congé maternité<small>1er ou 2e enfant : 6 semaines avant, 10 après</small></th><td>du ${dateG(r.congeDebut)}<br>au ${dateG(r.congeFin)}</td></tr>`;
      zone.querySelector('[data-jalons]').innerHTML = html`${r.jalons.map(
        (j) => html`<li class="jalon ${j.etat}"><span class="jalon-point" aria-hidden="true"></span><span class="jalon-corps"><b>${j.libelle}</b><span>${periodeG(j)}${j.etat === 'encours' ? ' · maintenant' : j.etat === 'passe' ? ' · passé' : ''}</span></span></li>`
      )}`;
    };
    f.addEventListener('submit', (e) => e.preventDefault());
    f.addEventListener('input', maj);
    f.addEventListener('change', maj);
    el.querySelector('[data-raz]').addEventListener('click', () => {
      f.reset();
      f.elements.jour.value = jourLocal();
      maj();
    });
    maj();
  }

  return {
    monter,
    titre: `${s.nom} – Scores`,
    html: html`<div class="page page-stages page-score">
      ${enTete(s.nom, null, '#/stages/scores')}
      <p class="sous-titre-stage"><span class="etiquette">${s.specialite}</span> ${s.usage}</p>
      <div class="colonnes-score">
        <div class="resultat-score attente" data-resultat aria-live="polite">
          <span class="total-score"><span data-total>–</span><small data-formule></small></span>
          <span data-texte></span>
        </div>
        <form class="carte pile-petite calcul-score calcul-qtc">
          <fieldset class="critere-choix"><legend>Calculer à partir de</legend>
            <label class="choix-pilule"><input type="radio" name="mode" value="ddr" checked><span>Dernières règles</span></label>
            <label class="choix-pilule"><input type="radio" name="mode" value="debut"><span>Échographie de datation</span></label>
          </fieldset>
          <div data-mode="ddr">
            ${champDate('ddr', 'Premier jour des dernières règles')}
            <label class="champ champ-mesure"><span>Durée habituelle du cycle</span>
              <span class="saisie-unite"><input type="number" name="cycle" inputmode="numeric" min="20" max="45" step="1" value="28"><span>jours</span></span></label>
          </div>
          <div data-mode="debut" hidden>${champDate('debut', 'Date de début de grossesse', 'donnée par l’échographie du 1er trimestre')}</div>
          ${champDate('jour', 'Date du calcul', '(aujourd’hui par défaut)', jourLocal())}
          <div class="pile-petite" data-dates hidden>
            <table class="tableau-qtc tableau-grossesse"><caption class="surtitre">DATES CLÉS</caption><tbody data-cles></tbody></table>
            <h2 class="surtitre">SUIVI DE LA GROSSESSE</h2>
            <ul class="jalons" data-jalons></ul>
          </div>
        </form>
        <div class="pile-petite colonne-resultat">
          <button type="button" class="btn contour" data-raz>Tout effacer</button>
          <div class="carte pile-petite"><h2 class="surtitre">À RETENIR</h2><ul class="liste-simple">${s.retenir.map((t) => html`<li>${t}</li>`)}</ul></div>
          <p class="aide">Fiche de révision MDEPi, d'après les référentiels des collèges. Dates indicatives : le suivi réel suit le calendrier de la sage-femme ou de l'obstétricien.</p>
        </div>
      </div>
    </div>`,
  };
}
