// Fiche récap de chaque situation de départ (demande de julien du 05/12/2026 :
// « fais une fiche récap pour chaque SDD »). Construite à partir des stations
// MDEPi rattachées à la SDD (contenu original, à relire par un enseignant) :
// l'essentiel, les repères, ce que la grille attend, la communication et les
// pièges. Une fiche écrite à la main dans fiches-sdd.js passe avant.
import { stationsDeSdd } from './index.js';

const MAX_STATIONS = 4;

// Stations de la SDD, la plus ciblée d'abord : SDD citée en premier, puis
// stations rattachées au moins de SDD.
export function stationsCiblees(n) {
  const num = Number(n);
  return stationsDeSdd(num)
    .map((s, i) => ({ s, i, rang: (s.sdd[0] === num ? 0 : 1) * 100 + s.sdd.length }))
    .sort((a, b) => a.rang - b.rang || a.i - b.i)
    .map((x) => x.s);
}

const uniques = (lignes, max) => {
  const vu = new Set();
  const out = [];
  for (const l of lignes) {
    const cle = l.toLowerCase().replace(/[^a-zà-ÿ0-9]/g, '');
    if (!cle || vu.has(cle)) continue;
    vu.add(cle);
    out.push(l);
    if (out.length >= max) break;
  }
  return out;
};

// { stations, blocs: [[titre, 'liste'|'alerte', [lignes]]] } ou null.
export function ficheRecap(n) {
  const toutes = stationsCiblees(n);
  if (!toutes.length) return null;
  const st = toutes.slice(0, MAX_STATIONS);
  const [principale] = st;
  const blocs = [];
  blocs.push([
    "L'essentiel",
    'liste',
    st.map((s) => (st.length > 1 ? `**${s.titre}** : ${s.retenir}` : s.retenir)),
  ]);
  const reperes = uniques(st.flatMap((s) => s.demarche || []), 10);
  if (reperes.length) blocs.push(['Repères', 'liste', reperes]);
  for (const [titre, lignes] of principale.grille) blocs.push([`Grille · ${titre}`, 'liste', lignes]);
  const comm = uniques(st.flatMap((s) => s.communication || []), 5);
  if (comm.length) blocs.push(['Communication', 'liste', comm]);
  const pieges = uniques(st.flatMap((s) => s.pieges || []), 8);
  if (pieges.length) blocs.push(['Pièges', 'alerte', pieges]);
  return { stations: toutes.length, principale, blocs };
}
