// ECOS (demande de julien du 05/12/2026) : onglet du menu sous Entraînement,
// avec deux sous-onglets.
// - Entraînement : stations rangées par matière (ordre alphabétique, sans lots
//   depuis le 05/12/2026), à jouer en binôme
//   (consignes du candidat, script du patient pour le binôme, grille cochée par
//   l'examinateur, débriefing). Les cases cochées restent sur l'appareil.
// - SDD : les 356 situations de départ officielles, avec les items en rapport,
//   les stations qui s'y rattachent et, quand elle existe, la fiche MDEPi.
import { html } from '../lib/html.js';
import { icones } from '../lib/icones.js';
import { enTete, vide } from './commun.js';
import { MATIERES_ECOS, STATIONS, stationsDeMatiere, trouverStation, stationsDeSdd } from '../data/ecos/index.js';
import { SDD, FAMILLES_SDD } from '../data/ecos/sdd.js';
import { FICHES_SDD } from '../data/ecos/fiches-sdd.js';
import { ficheRecap, stationsCiblees } from '../data/ecos/recap.js';
import { DOCS_ECOS } from '../data/ecos/documents.js';
import { docsEcos } from './ecos-docs.js';

const CLE = 'mdepi-ecos-v1';
const DUREE_MIN = 8;

const sansAccents = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Cases cochées par station : { id: [indices cochés] }.
function lireProgres() {
  try {
    return JSON.parse(localStorage.getItem(CLE) || '{}') || {};
  } catch {
    return {};
  }
}
function ecrireProgres(id, coches) {
  const p = lireProgres();
  if (coches.length) p[id] = coches;
  else delete p[id];
  try {
    localStorage.setItem(CLE, JSON.stringify(p));
  } catch {
    /* stockage plein ou interdit : la grille marche quand même */
  }
}

export const totalGrille = (s) => s.grille.reduce((n, [, l]) => n + l.length, 0) + s.communication.length;

// Texte avec **gras** (contenu écrit dans le code, échappé quand même).
function gras(t) {
  return String(t)
    .split(/\*\*(.+?)\*\*/)
    .map((m, i) => (i % 2 ? html`<b>${m}</b>` : m));
}

const sdd = (n) => SDD.find((x) => x[0] === Number(n));
const nomItems = (items) => (items?.length ? `Items ${items.join(' · ')}` : '');

function segmentsEcos(actif) {
  return html`<div class="segments" role="tablist">
    <a role="tab" href="#/ecos" class="segment${actif === 'entrainement' ? ' actif' : ''}" aria-selected="${String(actif === 'entrainement')}">Entraînement</a>
    <a role="tab" href="#/ecos/sdd" class="segment${actif === 'sdd' ? ' actif' : ''}" aria-selected="${String(actif === 'sdd')}">SDD</a>
  </div>`;
}

// --- Entraînement : matières -------------------------------------

export function vueEcos(app) {
  const progres = lireProgres();
  const carteMatiere = ([cle, nom]) => {
    const l = stationsDeMatiere(cle);
    const faites = l.filter((s) => progres[s.id]?.length).length;
    if (!l.length) {
      return html`<div class="ligne-doc ligne-ecos inactive"><span class="ligne-ecos-corps"><span class="ligne-ecos-titre">${nom}</span>
        <span class="ligne-ecos-meta">Stations en préparation</span></span></div>`;
    }
    return html`<a class="ligne-doc ligne-ecos" href="#/ecos/matiere/${cle}">
      <span class="ligne-ecos-corps"><span class="ligne-ecos-titre">${nom}</span>
      <span class="ligne-ecos-meta">${l.length} station${l.length > 1 ? 's' : ''}${faites ? ` · ${faites} faite${faites > 1 ? 's' : ''}` : ''}</span></span>
      ${icones.chevron(16)}</a>`;
  };
  return {
    titre: 'ECOS – Entraînement',
    html: html`<div class="page page-ecos">
      ${enTete('ECOS', app.profil)}
      ${segmentsEcos('entrainement')}
      <p class="aide">${STATIONS.length} stations de ${DUREE_MIN} minutes, à jouer à deux : l'un passe la station, l'autre joue le patient puis coche la grille.</p>
      <div class="carte liste">${[...MATIERES_ECOS]
        .sort((a, b) => a[1].localeCompare(b[1], 'fr'))
        .map(carteMatiere)}</div>
    </div>`,
  };
}

export function vueEcosMatiere(app, { cle }) {
  const m = MATIERES_ECOS.find((x) => x[0] === cle);
  const l = stationsDeMatiere(cle);
  if (!m || !l.length) return { html: html`<div class="page">${enTete('ECOS', null, '#/ecos')}${vide('Matière introuvable.')}</div>` };
  const progres = lireProgres();
  return {
    titre: `ECOS – ${m[1]}`,
    html: html`<div class="page page-ecos">
      ${enTete(m[1], null, '#/ecos')}
      <div class="carte liste">
        ${l.map((s, i) => {
          const fait = progres[s.id]?.length;
          return html`<a class="ligne-doc ligne-ecos" href="#/ecos/station/${s.id}">
            <span class="num-station">${i + 1}</span>
            <span class="ligne-ecos-corps"><span class="ligne-ecos-titre">${s.titre}</span>
            <span class="ligne-ecos-meta">${s.dom.join(' · ')}</span></span>
            ${fait ? html`<span class="etiquette accent">${fait}/${totalGrille(s)}</span>` : ''}
            ${icones.chevron(16)}</a>`;
        })}
      </div>
    </div>`,
  };
}

// --- Une station ---------------------------------------------------------

export function vueEcosStation(app, { id }) {
  const s = trouverStation(id);
  if (!s) return { html: html`<div class="page">${enTete('ECOS', null, '#/ecos')}${vide('Station introuvable.')}</div>` };
  const total = totalGrille(s);
  const p = s.patient || {};
  let k = 0;
  const caseGrille = (texte) => {
    const i = k++;
    return html`<label class="critere-case ligne-grille"><input type="checkbox" data-i="${i}">
      <span class="critere-libelle">${texte}</span><span class="points">1</span></label>`;
  };
  const liste = (l) => html`<ul class="liste-ecos">${l.map((x) => html`<li>${gras(x)}</li>`)}</ul>`;
  const docs = DOCS_ECOS[s.id] || {};

  const onglets = [
    ['consignes', 'Candidat'],
    ['patient', 'Patient'],
    ['grille', 'Grille'],
    ['debrief', 'Débriefing'],
  ];

  const panneaux = {
    consignes: html`
      <div class="carte pile-petite">
        <p><b>Contexte :</b> ${s.contexte}</p>
        <p><b>Vous devez :</b></p>${liste(s.consignes)}
        ${s.interdit?.length ? html`<p><b>Vous ne devez pas :</b></p>${liste(s.interdit)}` : ''}
        ${!docs.candidat && s.documents?.length ? html`<p><b>Documents fournis :</b></p>${liste(s.documents)}` : ''}
        <p class="aide">${s.ps ? 'Station avec patient standardisé.' : 'Station sans patient standardisé.'} ${DUREE_MIN} minutes.</p>
      </div>
      ${docs.candidat ? html`<h3 class="titre-bloc-ecos">Documents fournis</h3>${docsEcos(docs.candidat)}` : ''}
      <div class="carte chrono-ecos" data-chrono>
        <span class="chrono-temps" data-temps>${DUREE_MIN}:00</span>
        <button type="button" class="btn plein" data-chrono-lancer>Lancer le chrono</button>
      </div>`,
    patient: html`
      <p class="aide">À lire par le binôme qui joue le patient (ou l'examinateur), pas par le candidat.</p>
      ${!s.ps ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">Station sans patient standardisé</h3>
        <p>L'examinateur remet au candidat les documents de l'onglet Candidat et l'écoute présenter son analyse.</p>
        ${s.documents?.length && !docs.candidat ? liste(s.documents) : ''}</div>` : ''}
      ${docs.candidat && s.documents?.length ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">Lecture attendue des documents</h3>${liste(s.documents)}</div>` : ''}
      ${docs.examinateur ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">À remettre si le candidat le demande</h3>${docsEcos(docs.examinateur)}</div>` : ''}
      ${p.profil?.length ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">Qui il ou elle est</h3>${liste(p.profil)}</div>` : ''}
      ${p.surDemande?.length ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">À dire seulement si on le demande</h3>${liste(p.surDemande)}</div>` : ''}
      ${p.examen ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">Résultats d'examen donnés par l'examinateur</h3><p>${p.examen}</p></div>` : ''}
      ${p.questions?.length ? html`<div class="carte pile-petite"><h3 class="titre-bloc-ecos">Questions à poser au candidat</h3>${liste(p.questions)}</div>` : ''}`,
    grille: html`
      <div class="carte pile-petite grille-ecos">
        ${s.grille.map(([titre, l]) => html`<h3 class="titre-bloc-ecos">${titre}</h3>${l.map(caseGrille)}`)}
        <h3 class="titre-bloc-ecos">Communication et attitudes</h3>
        ${s.communication.map(caseGrille)}
      </div>
      <div class="carte score-ecos">
        <span class="score-ecos-total"><b data-score>0</b> / ${total}</span>
        <span class="barre-ecos"><i data-barre></i></span>
        <button type="button" class="btn lien" data-effacer>Effacer</button>
      </div>`,
    debrief: html`
      <div class="carte pile-petite encart-retenir"><h3 class="titre-bloc-ecos">À retenir</h3><p>${s.retenir}</p></div>
      <div class="carte pile-petite"><h3 class="titre-bloc-ecos">Pour aller plus loin</h3>${liste(s.demarche)}</div>
      <div class="carte pile-petite"><h3 class="titre-bloc-ecos">Ce qui fait perdre des points</h3>${liste(s.pieges)}</div>`,
  };

  function monter(el) {
    // Onglets
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-onglet]');
      if (!b) return;
      for (const x of el.querySelectorAll('[data-onglet]')) {
        x.classList.toggle('actif', x === b);
        x.setAttribute('aria-selected', String(x === b));
      }
      for (const x of el.querySelectorAll('[data-panneau]')) x.hidden = x.dataset.panneau !== b.dataset.onglet;
    });

    // Grille : score en direct, cases gardées sur l'appareil.
    const cases = [...el.querySelectorAll('[data-i]')];
    const deja = new Set(lireProgres()[s.id] || []);
    for (const c of cases) c.checked = deja.has(Number(c.dataset.i));
    const maj = (enregistrer) => {
      const coches = cases.filter((c) => c.checked).map((c) => Number(c.dataset.i));
      el.querySelector('[data-score]').textContent = coches.length;
      el.querySelector('[data-barre]').style.width = `${(100 * coches.length) / total}%`;
      if (enregistrer) ecrireProgres(s.id, coches);
    };
    el.querySelector('.grille-ecos').addEventListener('change', () => maj(true));
    el.querySelector('[data-effacer]').addEventListener('click', () => {
      for (const c of cases) c.checked = false;
      maj(true);
    });
    maj(false);

    // Chrono de 8 minutes (arrêté si on quitte l'écran).
    const affichage = el.querySelector('[data-temps]');
    const bouton = el.querySelector('[data-chrono-lancer]');
    let minuteur = null;
    let fin = 0;
    const arreter = () => {
      clearInterval(minuteur);
      minuteur = null;
      bouton.textContent = 'Relancer le chrono';
    };
    const tic = () => {
      if (!document.body.contains(el)) return arreter();
      const reste = Math.max(0, Math.round((fin - Date.now()) / 1000));
      affichage.textContent = `${Math.floor(reste / 60)}:${String(reste % 60).padStart(2, '0')}`;
      affichage.classList.toggle('fini', reste === 0);
      if (!reste) arreter();
    };
    bouton.addEventListener('click', () => {
      if (minuteur) {
        arreter();
        affichage.textContent = `${DUREE_MIN}:00`;
        affichage.classList.remove('fini');
        bouton.textContent = 'Lancer le chrono';
        return;
      }
      fin = Date.now() + DUREE_MIN * 60 * 1000;
      bouton.textContent = 'Arrêter';
      minuteur = setInterval(tic, 500);
      tic();
    });
  }

  const m = MATIERES_ECOS.find((x) => x[0] === s.matiere);
  return {
    monter,
    titre: `ECOS – ${s.titre}`,
    html: html`<div class="page page-ecos">
      ${enTete(m[1], null, `#/ecos/matiere/${s.matiere}`)}
      <div class="pile-mini">
        <h2 class="titre-fiche">${s.titre}</h2>
        <div class="etiquettes">
          ${s.sdd.map((n) => html`<a class="etiquette accent" href="#/ecos/sdd/${n}">SDD ${n}</a>`)}
          ${s.items.length ? html`<span class="etiquette">${nomItems(s.items)}</span>` : ''}
          ${s.dom.map((d) => html`<span class="etiquette">${d}</span>`)}
        </div>
      </div>
      <div class="segments segments-4" role="tablist" aria-label="Parties de la station">
        ${onglets.map(([c, l], i) => html`<button type="button" role="tab" class="segment${i ? '' : ' actif'}" aria-selected="${String(!i)}" data-onglet="${c}">${l}</button>`)}
      </div>
      ${onglets.map(([c], i) => html`<div class="pile" data-panneau="${c}" ${i ? 'hidden' : ''}>${panneaux[c]}</div>`)}
      <p class="aide">Station originale MDEPi, construite sur les situations de départ officielles.</p>
    </div>`,
  };
}

// --- SDD -----------------------------------------------------------------

export function vueEcosSdd(app) {
  const ligne = ([n, titre, , items]) => {
    const nb = stationsDeSdd(n).length;
    const fiche = !!FICHES_SDD[n] || nb > 0;
    return html`<a class="ligne-doc ligne-ecos" href="#/ecos/sdd/${n}" data-cherche="${sansAccents(`${n} ${titre} ${items.join(' ')}`)}">
      <span class="num-item">${n}</span>
      <span class="ligne-ecos-corps"><span class="ligne-ecos-titre">${titre}</span>
      ${nb || fiche ? html`<span class="ligne-ecos-meta">${[fiche ? 'Fiche' : '', nb ? `${nb} station${nb > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</span>` : ''}</span>
      ${icones.chevron(16)}</a>`;
  };

  function monter(el) {
    const r = el.querySelector('[data-recherche]');
    let famille = 'toutes';
    const filtrer = () => {
      const mots = sansAccents(r.value).split(/\s+/).filter(Boolean);
      let total = 0;
      for (const sec of el.querySelectorAll('[data-famille]')) {
        let n = 0;
        if (famille === 'toutes' || sec.dataset.famille === famille) {
          for (const l of sec.querySelectorAll('[data-cherche]')) n += (l.hidden = !mots.every((m) => l.dataset.cherche.includes(m))) ? 0 : 1;
        }
        sec.hidden = !n;
        total += n;
      }
      el.querySelector('[data-aucun]').hidden = total > 0;
    };
    r.addEventListener('input', filtrer);
    el.querySelector('[data-familles]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-puce]');
      if (!b) return;
      famille = b.dataset.puce;
      for (const x of el.querySelectorAll('[data-puce]')) x.classList.toggle('actif', x === b);
      filtrer();
    });
  }

  return {
    monter,
    titre: 'ECOS – Situations de départ',
    html: html`<div class="page page-ecos">
      ${enTete('ECOS', app.profil)}
      ${segmentsEcos('sdd')}
      <p class="aide">Les ${SDD.length} situations de départ officielles des ECOS (LiSA 2026), avec les items en rapport et les stations MDEPi.</p>
      <label class="champ"><span class="sr">Rechercher une situation</span>
        <input type="search" data-recherche placeholder="Rechercher (ex. céphalée, grossesse, 339)" autocomplete="off"></label>
      <nav class="puces-matieres" data-familles aria-label="Familles de situations">
        <button type="button" class="puce actif" data-puce="toutes">Toutes</button>
        ${FAMILLES_SDD.map((f, i) => html`<button type="button" class="puce" data-puce="${i}">${f}</button>`)}
      </nav>
      ${FAMILLES_SDD.map(
        (f, i) => html`<section class="pile-petite" data-famille="${i}">
          <h2 class="surtitre">${f.toUpperCase()}</h2>
          <div class="carte liste">${SDD.filter((x) => x[2] === i).map(ligne)}</div>
        </section>`
      )}
      <div data-aucun hidden>${vide('Aucune situation ne correspond à cette recherche.')}</div>
    </div>`,
  };
}

export function vueEcosSddFiche(app, { n }) {
  const x = sdd(n);
  if (!x) return { html: html`<div class="page">${enTete('SDD', null, '#/ecos/sdd')}${vide('Situation introuvable.')}</div>` };
  const [num, titre, famille, items, lien] = x;
  const stations = stationsCiblees(num);
  const main = FICHES_SDD[num];
  const recap = main ? null : ficheRecap(num);
  const fiche = main || recap;
  const bloc = ([t, type, l]) => html`<div class="carte pile-petite${type === 'alerte' ? ' encart-alerte' : ''}">
    <h3 class="titre-bloc-ecos">${t}</h3>
    <ul class="liste-ecos">${l.map((y) => html`<li>${gras(y)}</li>`)}</ul></div>`;
  return {
    titre: `SDD ${num} – ${titre}`,
    html: html`<div class="page page-ecos">
      ${enTete(`SDD ${num}`, null, '#/ecos/sdd')}
      <div class="pile-mini">
        <h2 class="titre-fiche">${titre}</h2>
        <div class="etiquettes"><span class="etiquette">${FAMILLES_SDD[famille]}</span></div>
      </div>
      ${items.length
        ? html`<section class="pile-petite"><h2 class="surtitre">ITEMS EN RAPPORT</h2>
          <div class="etiquettes">${items.map((i) => html`<a class="etiquette accent" href="#/entrainement/item/${i}" title="S'entraîner sur l'item ${i}">Item ${i}</a>`)}</div></section>`
        : ''}
      ${fiche
        ? html`<section class="pile-petite"><h2 class="surtitre">FICHE RÉCAP MDEPI</h2>
          ${fiche.blocs.map(bloc)}
          <p class="aide">${main
            ? `Fiche générale MDEPi d'après les attendus officiels de la SDD ${num}.`
            : `Fiche provisoire tirée des stations MDEPi de cette SDD, en attendant sa fiche générale.`}</p></section>`
        : !stations.length ? vide('Fiche MDEPi en préparation pour cette situation.') : ''}
      ${stations.length
        ? html`<section class="pile-petite"><h2 class="surtitre">STATIONS MDEPI</h2>
          <div class="carte liste">${stations.map((s) => html`<a class="ligne-doc ligne-ecos" href="#/ecos/station/${s.id}"><span class="ligne-ecos-corps"><span class="ligne-ecos-titre">${s.titre}</span><span class="ligne-ecos-meta">${s.spe}</span></span>${icones.chevron(16)}</a>`)}</div></section>`
        : ''}
      <a class="btn contour" href="${lien}" target="_blank" rel="noopener">Voir les attendus officiels sur LiSA ↗</a>
    </div>`,
  };
}
