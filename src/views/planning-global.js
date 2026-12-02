// Accueil › Planning global : la semaine des épreuves de toutes les promos et
// de tous les groupes, rangée par salle, pour voir d'un coup d'œil quelle salle
// est prise et laquelle est libre. Les épreuves en ligne ne sont pas affichées.
import { html } from '../lib/html.js';
import { cleJour, plageHoraire, dateLongue } from '../lib/dates.js';
import { couleurPromo, stylePromo, CODES_PROMOS, LIEUX } from '../lib/promos.js';
import { icones } from '../lib/icones.js';

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const EN_LIGNE = 'En ligne';
const SANS_SALLE = 'Lieu non précisé';
const SALLES = LIEUX.filter((l) => l !== EN_LIGNE);

// Les jours sont manipulés comme des clés « AAAA-MM-JJ » (jour de Paris).
const versDate = (k) => new Date(`${k}T00:00:00Z`);
const versCle = (d) => d.toISOString().slice(0, 10);
const ajouter = (k, n) => versCle(new Date(versDate(k).getTime() + n * 86400000));
const lundiDe = (k) => ajouter(k, -((versDate(k).getUTCDay() + 6) % 7));
const numero = (k) => versDate(k).getUTCDate();
const moisCourt = (k) => MOIS_COURTS[versDate(k).getUTCMonth()];

export function estEnLigne(salle) {
  return /^\s*en ligne\s*$/i.test(salle || '');
}

// Salles à afficher : les trois adresses habituelles, puis toute autre salle
// utilisée cette semaine (jamais « En ligne »).
export function sallesDeLaSemaine(liste) {
  const autres = [];
  for (const e of liste) {
    const s = (e.salle || '').trim() || SANS_SALLE;
    if (estEnLigne(s) || SALLES.includes(s) || autres.includes(s)) continue;
    autres.push(s);
  }
  return [...SALLES, ...autres.sort((a, b) => (a === SANS_SALLE) - (b === SANS_SALLE) || a.localeCompare(b))];
}

const salleDe = (e) => (e.salle || '').trim() || SANS_SALLE;

function libellePromos(e, court) {
  const p = e.promos || [];
  if (!p.length) return '';
  if (CODES_PROMOS.every((c) => p.includes(c))) return 'Toutes promos';
  const g = e.groupes || 'tous les groupes';
  return `${p.join(', ')} · ${court ? g.replace(/Groupe /g, 'gr. ').replace('tous les groupes', 'tous') : g}`;
}

function bloc(e, court = false) {
  return html`<div class="ps-bloc" style="${stylePromo(e.promos || [])}">
    <span class="ps-heure">${plageHoraire(e.debut, e.fin)}</span>
    <strong>${e.titre}</strong>
    <span class="ps-promo">${libellePromos(e, court)}</span>
  </div>`;
}

export function sectionPlanningGlobal() {
  return html`<section class="pile-petite" aria-label="Planning global des épreuves">
    <div class="ligne-haut"><h2 class="titre-section">Planning global</h2><span class="aide">Occupation des salles</span></div>
    <div class="carte planning-salles" data-calendrier><p class="aide">Chargement…</p></div>
  </section>`;
}

export function monterPlanningGlobal(el, app) {
  const zone = el.querySelector('[data-calendrier]');
  if (!zone) return;
  const aujourdhui = cleJour(new Date());
  let lundi = lundiDe(aujourdhui);
  let choisi = aujourdhui;
  let filtre = null; // null = toutes les promos
  const cache = new Map();

  async function charger() {
    if (!cache.has(lundi)) {
      // Large d'un jour de chaque côté : les jours sont comptés à l'heure de Paris.
      const debut = new Date(versDate(lundi).getTime() - 86400000).toISOString();
      const fin = new Date(versDate(lundi).getTime() + 8 * 86400000).toISOString();
      cache.set(lundi, await app.api.planningGlobal(debut, fin).catch(() => null));
    }
    return cache.get(lundi);
  }

  function dessiner(liste) {
    const jours = Array.from({ length: 7 }, (_, i) => ajouter(lundi, i));
    const dimanche = jours[6];
    const visibles = (liste || []).filter(
      (e) => !estEnLigne(e.salle) && jours.includes(cleJour(e.debut)) && (!filtre || (e.promos || []).includes(filtre))
    );
    const salles = sallesDeLaSemaine(visibles);
    const du = (jour, salle) => visibles.filter((e) => cleJour(e.debut) === jour && (salle == null || salleDe(e) === salle));
    const memeMois = moisCourt(lundi) === moisCourt(dimanche);
    const debutSem = `${numero(lundi)}${memeMois ? '' : ' ' + moisCourt(lundi)}`;
    const finSem = `${numero(dimanche)} ${moisCourt(dimanche)}`;
    const nomSalle = (s) => {
      const m = s.match(/^(.*?)\s+(Sainte-Cécile)$/);
      return m ? html`${m[1]}<small>${m[2]}</small>` : s;
    };

    zone.innerHTML = String(html`
      <div class="ps-haut">
        <strong class="ps-titre"><span class="ps-long">Semaine du </span>${debutSem}<span class="ps-long"> au </span><span class="ps-court"> – </span>${finSem}</strong>
        <div class="ps-nav">
          ${lundi !== lundiDe(aujourdhui) ? html`<button class="ps-auj" data-ps="auj">Cette semaine</button>` : ''}
          <button class="btn-icone" data-ps="prec" aria-label="Semaine précédente">‹</button>
          <button class="btn-icone" data-ps="suiv" aria-label="Semaine suivante">›</button>
        </div>
      </div>
      <div class="ps-filtres" role="group" aria-label="Filtrer par promo">
        <button class="ps-f${filtre ? '' : ' actif'}" data-filtre="" aria-pressed="${!filtre}">Toutes</button>
        ${CODES_PROMOS.map((p) => html`<button class="ps-f${filtre === p ? ' actif' : ''}" data-filtre="${p}" aria-pressed="${filtre === p}" style="--c: ${couleurPromo(p)}"><i></i>${p}</button>`)}
      </div>
      ${liste === null ? html`<p class="alerte attention">Planning indisponible pour le moment.</p>` : ''}

      <div class="ps-tableau" style="--n: ${jours.length}">
        <span class="ps-coin"></span>
        ${jours.map((j, i) => html`<span class="ps-jour${j === aujourdhui ? ' auj' : ''}"><small>${JOURS[i]}</small><b>${numero(j)}</b></span>`)}
        ${salles.map((s) => html`
          <span class="ps-salle">${icones.lieu(14)}<span>${nomSalle(s)}</span></span>
          ${jours.map((j) => html`<span class="ps-case${j === aujourdhui ? ' auj' : ''}">${du(j, s).map((e) => bloc(e, true))}</span>`)}`)}
      </div>
      <p class="ps-legende ps-ordi"><span class="ps-libre"></span> case vide = salle libre</p>

      <div class="ps-telephone">
        <div class="ps-bande">
          ${jours.map((j, i) => html`<button class="ps-bj${j === choisi ? ' choisi' : ''}${j === aujourdhui ? ' auj' : ''}" data-jour="${j}" aria-pressed="${j === choisi}" aria-label="${dateLongue(j + 'T12:00:00Z')}, ${du(j).length} épreuve${du(j).length > 1 ? 's' : ''}">
            <small>${JOURS[i]}</small><b>${numero(j)}</b>
            <span class="ps-barres">${du(j).map((e) => html`<i style="background: ${(e.promos || []).length === 1 ? couleurPromo(e.promos[0]) : '#3d4f5c'}"></i>`)}</span>
          </button>`)}
        </div>
        <p class="ps-date">${dateLongue(choisi + 'T12:00:00Z')}${choisi === aujourdhui ? html` <span>· aujourd'hui</span>` : ''}</p>
        <ul class="ps-salles">
          ${salles.map((s) => {
            const ev = du(choisi, s);
            return html`<li><div class="ps-nom">${icones.lieu(14)}<strong>${s}</strong>${ev.length ? '' : html`<span class="ps-libre-t">Libre</span>`}</div>${ev.map((e) => bloc(e))}</li>`;
          })}
        </ul>
      </div>`);
  }

  async function rafraichir() {
    dessiner(await charger());
  }

  zone.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ps],[data-jour],[data-filtre]');
    if (!b) return;
    if (b.dataset.jour) {
      choisi = b.dataset.jour;
      return dessiner(cache.get(lundi));
    }
    if (b.dataset.filtre !== undefined) {
      filtre = b.dataset.filtre || null;
      return dessiner(cache.get(lundi));
    }
    const action = b.dataset.ps;
    lundi = action === 'auj' ? lundiDe(aujourdhui) : ajouter(lundi, action === 'suiv' ? 7 : -7);
    choisi = lundi === lundiDe(aujourdhui) ? aujourdhui : lundi;
    rafraichir();
  });
  rafraichir();
}
