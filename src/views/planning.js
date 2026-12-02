// Planning : séances à venir et séances passées (replay Zoom et support mis en avant).
import { html, urlSure } from '../lib/html.js';
import { icones } from '../lib/icones.js';
import { grouperParMois, dateCourte, duree } from '../lib/dates.js';
import { enTete, ligneSeance, stylePromo, vide } from './commun.js';
import { qcmLibre } from '../lib/qcm.js';

const CLE_MATIERE = 'planning-matiere';
const AUTRE = 'Autre';

export async function vuePlanning(app, { onglet = 'avenir' } = {}) {
  const seances = (await app.api.seances()).filter((s) => !qcmLibre(s));
  const maintenant = new Date();
  // Une séance du jour (épreuve en cours ou juste finie comprise) reste dans
  // « À venir » jusqu'à minuit.
  const minuit = new Date(maintenant);
  minuit.setHours(0, 0, 0, 0);
  const aVenir = seances.filter((s) => new Date(s.fin) > minuit);
  const passees = seances.filter((s) => new Date(s.fin) <= maintenant && !s.annulee).reverse();
  // Supports PDF des séances passées (seulement si l'onglet est ouvert).
  const docs = onglet === 'replays'
    ? await Promise.all(passees.map((s) => app.api.documents(s.id).catch(() => [])))
    : [];
  // Tous les PDF de la séance (support, diapos de correction, sujet) servent de support une fois la séance passée.
  const supportsDe = new Map(passees.map((s, i) => [s.id, docs[i] || []]));

  const selecteur = html`<div class="segments" role="tablist">
    <a role="tab" href="#/planning" class="segment${onglet === 'avenir' ? ' actif' : ''}" aria-selected="${onglet === 'avenir'}">À venir</a>
    <a role="tab" href="#/planning/replays" class="segment${onglet === 'replays' ? ' actif' : ''}" aria-selected="${onglet === 'replays'}">Passées</a>
  </div>`;

  // Filtre par matière : une pastille par matière présente dans le planning de
  // l'étudiant (à venir et passées), « Autre » pour les séances sans matière.
  // Le choix est gardé en passant d'un onglet à l'autre.
  const matieres = [...new Set(seances.map((s) => s.matiere).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (seances.some((s) => !s.matiere) && matieres.length) matieres.push(AUTRE);
  const filtre = matieres.length >= 2
    ? html`<div class="puces-matieres puces-planning" role="group" aria-label="Filtrer par matière">
        ${['', ...matieres].map((m) => html`<button type="button" class="puce" data-puce="${m}" aria-pressed="false">${m || 'Toutes'}</button>`)}
      </div>`
    : '';
  const videFiltre = html`<div class="vide" data-vide-filtre hidden></div>`;

  const contenuAVenir = aVenir.length
    ? grouperParMois(aVenir).map(
        (g) => html`<section class="pile-petite"><h2 class="surtitre">${g.mois}</h2>${g.elements.map(ligneSeance)}</section>`
      )
    : vide('Aucune séance à venir.');

  // Support et diapos de correction s'affichent tous deux comme « Support » (numérotés s'il y en a plusieurs).
  const libelleDoc = (d, liste) => (liste.length > 1 ? `Support ${liste.indexOf(d) + 1}` : 'Support');

  const cartePassee = (s) => {
    const replay = urlSure(s.replay_url);
    const supports = supportsDe.get(s.id) || [];
    return html`<div class="carte carte-passee teinte-promo" style="${stylePromo(s.promos)}" data-matiere="${s.matiere || ''}">
      <a class="ligne-corps" href="#/seance/${s.id}">
        <span class="ligne-titre">${s.titre}</span>
        <span class="ligne-meta">${dateCourte(s.debut)}${s.replay_duree_min ? ` · replay de ${duree(s.replay_duree_min)}` : ''}</span>
      </a>
      <div class="actions-passee">
        ${replay
          ? html`<a class="btn plein" href="${replay}" target="_blank" rel="noopener">${icones.lecture(16)} Replay Zoom</a>`
          : html`<span class="btn inactif">${icones.video(16)} Replay à venir</span>`}
        ${supports.map(
          (d) => html`<button class="btn contour" data-doc="${d.chemin}" title="${d.titre}">${icones.fichier(16)} ${libelleDoc(d, supports)}</button>`
        )}
        ${!supports.length ? html`<span class="btn inactif">${icones.fichier(16)} Support à venir</span>` : ''}
        ${s.epreuve ? html`<a class="btn contour" href="#/seance/${s.id}">${icones.epreuve(16)} Voir l'épreuve</a>` : ''}
      </div>
    </div>`;
  };

  const contenuPassees = passees.length
    ? grouperParMois(passees).map(
        (g) => html`<section class="pile-petite"><h2 class="surtitre">${g.mois}</h2>${g.elements.map(cartePassee)}</section>`
      )
    : vide('Aucune séance passée pour le moment.');

  function monter(el) {
    let matiere = '';
    try {
      matiere = sessionStorage.getItem(CLE_MATIERE) || '';
    } catch {
      /* ignoré */
    }
    if (!matieres.includes(matiere)) matiere = '';
    const filtrer = () => {
      el.querySelectorAll('[data-puce]').forEach((p) => {
        p.classList.toggle('actif', p.dataset.puce === matiere);
        p.setAttribute('aria-pressed', String(p.dataset.puce === matiere));
      });
      let n = 0;
      el.querySelectorAll('section.pile-petite').forEach((sec) => {
        let k = 0;
        sec.querySelectorAll('[data-matiere]').forEach((c) => {
          const m = c.dataset.matiere || AUTRE;
          c.hidden = !!matiere && m !== matiere;
          if (!c.hidden) k++;
        });
        sec.hidden = k === 0;
        n += k;
      });
      const v = el.querySelector('[data-vide-filtre]');
      v.hidden = !matiere || n > 0 || !el.querySelector('section.pile-petite');
      v.textContent = `Aucune séance ${onglet === 'replays' ? 'passée' : 'à venir'} en ${matiere}.`;
    };
    filtrer();
    // Pastille choisie visible sans faire défiler la rangée (téléphone).
    const rangee = el.querySelector('.puces-matieres');
    const active = rangee?.querySelector('.puce.actif');
    if (active && matiere) rangee.scrollLeft = active.offsetLeft - rangee.offsetLeft - 16;
    el.addEventListener('click', async (e) => {
      const p = e.target.closest('[data-puce]');
      if (p) {
        matiere = p.dataset.puce;
        try {
          sessionStorage.setItem(CLE_MATIERE, matiere);
        } catch {
          /* ignoré */
        }
        return filtrer();
      }
      const doc = e.target.closest('[data-doc]');
      if (!doc) return;
      // Ouvre la fenêtre tout de suite (sinon bloquée par Safari), puis y charge le lien temporaire.
      const fen = window.open('', '_blank');
      try {
        const url = await app.api.urlDocument(doc.dataset.doc);
        if (fen) fen.location = url;
        else location.href = url;
      } catch (err) {
        fen?.close();
        app.message(err.message, 'erreur');
      }
    });
  }

  return {
    monter,
    titre: 'Planning',
    html: html`<div class="page">
      ${enTete('Planning', app.profil)}
      ${selecteur}
      ${filtre}
      ${videFiltre}
      ${onglet === 'replays' ? contenuPassees : contenuAVenir}
    </div>`,
  };
}
