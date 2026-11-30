// Épreuves (CCB, examens blancs) de l'étudiant : celles de sa promo et de
// son groupe de rotation. Une épreuve est une séance cochée « Épreuve notée ».
// En haut, la prochaine épreuve en bandeau avec un compte à rebours (ou le
// bouton « Commencer » quand elle est en cours) ; en bas, les épreuves passées
// avec la note et le rang (couleur selon le tiers de la promo).
import { html } from '../lib/html.js';
import { icones } from '../lib/icones.js';
import { dateLongue, dateCourte, plageHoraire, compteARebours, heure } from '../lib/dates.js';
import { formatNote, niveauRang } from '../lib/bareme.js';
import { estEquipe } from '../lib/acces.js';
import { enTete, etiquettes, stylePromo, vide } from './commun.js';
import { qcmLibre } from '../lib/qcm.js';

// Jours / heures / minutes avant le début.
function decompte(debut, maintenant) {
  const ms = Math.max(0, new Date(debut) - maintenant);
  return { j: Math.floor(ms / 86400000), h: Math.floor((ms % 86400000) / 3600000), m: Math.floor((ms % 3600000) / 60000) };
}

const blocsDecompte = (debut, maintenant) => {
  const { j, h, m } = decompte(debut, maintenant);
  return html`<div class="decompte-bloc"><b>${j}</b><span>${j > 1 ? 'jours' : 'jour'}</span></div>
    <div class="decompte-bloc"><b>${h}</b><span>${h > 1 ? 'heures' : 'heure'}</span></div>
    <div class="decompte-bloc"><b>${m}</b><span>min</span></div>`;
};

export async function vueEpreuves(app) {
  const [seances, groupes] = await Promise.all([app.api.seances(), app.api.groupes().catch(() => [])]);
  const maintenant = new Date();
  const epreuves = seances.filter((s) => s.epreuve && !qcmLibre(s));
  const aVenir = epreuves.filter((s) => new Date(s.fin) > maintenant);
  const passees = epreuves.filter((s) => new Date(s.fin) <= maintenant).reverse();
  const nomsGroupes = (s) => s.groupes.map((id) => groupes.find((g) => g.id === id)?.nom).filter(Boolean);
  const monGroupe = groupes.find((g) => g.id === app.profil.groupe_id);
  const equipe = estEquipe(app.profil);
  // Note et rang de l'étudiant (null si pas encore publiés ou pas de copie).
  const resultats = equipe ? [] : await Promise.all(passees.map((s) => (s.annulee ? null : app.api.monResultat(s.id).catch(() => null))));

  const cible = (s) => {
    const noms = nomsGroupes(s);
    return `${s.promos.join(', ')}${noms.length ? ' · ' + noms.join(', ') : ' · toute la promo'}`;
  };

  // Bandeau : la prochaine épreuve non annulée.
  const prochaine = aVenir.find((s) => !s.annulee);
  const ensuite = aVenir.filter((s) => s !== prochaine);

  const bandeau = (s) => {
    const enCours = new Date(s.debut) <= maintenant;
    return html`<a class="bandeau-epreuve${enCours ? ' en-cours' : ''}" href="#/seance/${s.id}">
      <div class="bandeau-texte">
        <span class="bandeau-sur">${enCours ? 'En cours' : 'Prochaine épreuve'}</span>
        <span class="bandeau-titre">${s.titre}</span>
        <span class="bandeau-infos">${dateLongue(s.debut)} · ${plageHoraire(s.debut, s.fin)} · ${s.lieu}</span>
        ${equipe ? html`<span class="bandeau-infos">${cible(s)}</span>` : ''}
      </div>
      <div class="bandeau-action">
        ${enCours
          ? html`<span class="bandeau-bouton">${equipe ? "Voir l'épreuve" : "Commencer l'épreuve"} ${icones.chevron(16)}</span><span class="bandeau-fin">Fin à ${heure(s.fin)}</span>`
          : html`<div class="decompte" data-debut="${s.debut}" aria-label="Commence ${compteARebours(s.debut, s.fin, maintenant).toLowerCase()}">${blocsDecompte(s.debut, maintenant)}</div>`}
      </div>
    </a>`;
  };

  const ligneEnsuite = (s) => html`<a class="ligne-info teinte-promo${s.annulee ? ' est-annulee' : ''}" style="${stylePromo(s.promos)}" href="#/seance/${s.id}">
    <span class="pile-mini"><strong>${s.titre}</strong><span class="aide">${dateLongue(s.debut)} · ${plageHoraire(s.debut, s.fin)}${equipe ? ` · ${cible(s)}` : ''}</span></span>
    ${s.annulee ? html`<span class="etiquette annulee">Annulée</span>` : html`<span class="etiquette accent">${compteARebours(s.debut, s.fin, maintenant)}</span>`}
  </a>`;

  // Équipe : liste simple. Étudiant : tableau Ma note / Moyenne / Rang.
  const lignePassee = (s) => html`<a class="ligne-info teinte-promo${s.annulee ? ' est-annulee' : ''}" style="${stylePromo(s.promos)}" href="#/seance/${s.id}">
    <span class="pile-mini"><strong>${s.titre}</strong><span class="aide">${dateCourte(s.debut)}${s.matiere ? ' · ' + s.matiere : ''} · ${cible(s)}</span></span>
    <span class="lien-accent">Résultats ${icones.chevron(14)}</span>
  </a>`;

  const ligneResultat = (s, r) => html`<a class="tableau-resultats-ligne teinte-promo${s.annulee ? ' est-annulee' : ''}" style="${stylePromo(s.promos)}" href="#/seance/${s.id}">
    <span class="pile-mini"><strong>${s.titre}</strong><span class="aide">${dateCourte(s.debut)}${s.matiere ? ' · ' + s.matiere : ''}</span></span>
    ${s.annulee
      ? html`<span class="resultat-attente"><span class="etiquette annulee">Annulée</span></span>`
      : r
        ? html`<span class="resultat-note" data-libelle="Ma note"><strong>${formatNote(r.note20)}</strong>/20</span>
            <span class="resultat-moyenne" data-libelle="Moyenne">${r.moyenne != null ? formatNote(r.moyenne) : '–'}</span>
            <span class="resultat-rang"><span class="pastille-classement classement-${niveauRang(r.rang, r.effectif)}">${r.rang}<sup>${Number(r.rang) === 1 ? 'er' : 'e'}</sup> / ${r.effectif}</span></span>`
        : html`<span class="resultat-attente aide">Note à venir</span>`}
    <span class="resultat-chevron">${icones.chevron(14)}</span>
  </a>`;

  const tableauResultats = () => html`<div class="carte tableau-resultats">
    <div class="tableau-resultats-entete" aria-hidden="true"><span>Épreuve</span><span>Ma note</span><span>Moyenne</span><span>Rang</span><span></span></div>
    ${passees.map((s, i) => ligneResultat(s, resultats[i]))}
  </div>`;

  return {
    titre: 'Épreuves',
    html: html`<div class="page">
      ${enTete('Épreuves', app.profil)}
      ${!equipe && monGroupe ? html`<p class="aide">Épreuves de votre promo et de votre groupe (${monGroupe.nom}).</p>` : ''}
      ${prochaine ? bandeau(prochaine) : ''}
      ${!aVenir.length ? html`<div class="carte">${vide('Aucune épreuve programmée.')}</div>` : ''}
      ${ensuite.length
        ? html`<section class="pile-petite">
            <h2 class="titre-section">${prochaine ? 'Ensuite' : 'À venir'}</h2>
            <div class="carte liste">${ensuite.map(ligneEnsuite)}</div>
          </section>`
        : ''}
      <section class="pile-petite">
        <h2 class="titre-section">${equipe ? 'Passées' : 'Mes résultats'}</h2>
        ${!passees.length ? html`<div class="carte">${vide('Aucune épreuve passée.')}</div>` : equipe ? html`<div class="carte liste">${passees.map(lignePassee)}</div>` : tableauResultats()}
      </section>
    </div>`,
    // Compte à rebours mis à jour chaque minute, arrêté quand on quitte l'écran.
    monter(el) {
      const zone = el.querySelector('.decompte');
      if (!zone) return;
      const minuteur = setInterval(() => {
        if (!zone.isConnected) return clearInterval(minuteur);
        const maintenant = new Date();
        if (maintenant >= new Date(zone.dataset.debut)) {
          clearInterval(minuteur);
          if (location.hash.startsWith('#/epreuves')) window.dispatchEvent(new HashChangeEvent('hashchange'));
          return;
        }
        zone.innerHTML = String(blocsDecompte(zone.dataset.debut, maintenant));
      }, 30000);
    },
  };
}
