// Documents remis au candidat dans les stations ECOS (demande de julien du
// 05/12/2026) : tracé d'ECG, bulletin de laboratoire, compte rendu,
// ordonnance, antibiogramme, courbe de croissance, audiogramme.
// Les données sont dans src/data/ecos/documents.js.
import { html, brut } from '../lib/html.js';
import { svgEcg } from '../lib/ecg.js';

// « 1 450 » → 1450 ; « 0,61 » → 0.61 ; null si ce n'est pas un nombre.
const nombre = (t) => {
  const m = String(t).replace(/\s/g, '').replace(',', '.').match(/^[<>]?(-?\d+(\.\d+)?)/);
  return m ? Number(m[1]) : null;
};

// Haut (H) ou bas (B) par rapport aux valeurs de référence « a-b », « < a », « > a ».
export function horsNormes(valeur, ref) {
  if (/^négati/i.test(String(ref))) return /^négati/i.test(String(valeur)) ? '' : 'H';
  const v = nombre(valeur);
  if (v === null || !ref) return '';
  const r = String(ref).replace(/\s/g, '').replace(/,/g, '.');
  let m = r.match(/^(\d+(?:\.\d+)?)[-–à](\d+(?:\.\d+)?)/);
  if (m) return v < Number(m[1]) ? 'B' : v > Number(m[2]) ? 'H' : '';
  m = r.match(/^(<|≤)(\d+(?:\.\d+)?)/);
  if (m) return v > Number(m[2]) ? 'H' : '';
  m = r.match(/^(>|≥)(\d+(?:\.\d+)?)/);
  if (m) return v < Number(m[2]) ? 'B' : '';
  return '';
}

const entete = (d, defaut) => html`<div class="doc-entete"><span>${d.titre || defaut}</span>${d.sous ? html`<small>${d.sous}</small>` : ''}</div>`;

function bio(d) {
  return html`<figure class="doc-ecos doc-bio">${entete(d, 'Résultats de laboratoire')}
    <table><thead><tr><th>Analyse</th><th>Résultat</th><th>Unité</th><th>Références</th></tr></thead><tbody>
    ${d.lignes.map(([nom, val, unite = '', ref = '', drapeau]) => {
      const f = drapeau ?? horsNormes(val, ref);
      return html`<tr class="${f ? 'hors' : ''}"><td>${nom}</td><td class="val">${val}${f === 'H' ? ' ↑' : f === 'B' ? ' ↓' : ''}</td><td>${unite}</td><td class="ref">${ref}</td></tr>`;
    })}</tbody></table>
    ${d.note ? html`<p class="doc-note">${d.note}</p>` : ''}</figure>`;
}

function cr(d) {
  return html`<figure class="doc-ecos doc-cr">${entete(d, 'Compte rendu')}
    ${(d.lignes || []).map((l) => html`<p>${l}</p>`)}
    ${d.conclusion ? html`<p class="doc-conclusion"><b>Conclusion :</b> ${d.conclusion}</p>` : ''}</figure>`;
}

function ordo(d) {
  return html`<figure class="doc-ecos doc-ordo">${entete(d, 'Ordonnance')}
    <ol>${d.lignes.map((l) => html`<li>${l}</li>`)}</ol>
    ${d.note ? html`<p class="doc-note">${d.note}</p>` : ''}</figure>`;
}

function texte(d) {
  return html`<figure class="doc-ecos doc-texte">${entete(d, 'Informations')}
    <ul>${d.lignes.map((l) => html`<li>${l}</li>`)}</ul></figure>`;
}

function atb(d) {
  return html`<figure class="doc-ecos doc-bio">${entete(d, 'Antibiogramme')}
    ${d.germe ? html`<p class="doc-note"><b>${d.germe}</b></p>` : ''}
    <table><thead><tr><th>Antibiotique</th><th>Résultat</th></tr></thead><tbody>
    ${d.lignes.map(([nom, r]) => html`<tr class="${r === 'R' ? 'hors' : ''}"><td>${nom}</td><td class="val">${r === 'R' ? 'R (résistant)' : r === 'I' ? 'I (intermédiaire)' : 'S (sensible)'}</td></tr>`)}
    </tbody></table></figure>`;
}

function ecg(d) {
  const o = d.ecg;
  return html`<figure class="doc-ecos doc-ecg">${entete(d, 'ECG 12 dérivations')}
    <div class="ecg-defile">${brut(svgEcg(o))}</div>
    <figcaption>25 mm/s · 10 mm/mV. Faites glisser pour voir tout le tracé.</figcaption></figure>`;
}

// Courbe de taille (fille ou garçon) : moyenne et ± 1 et 2 DS, simplifiées.
const TAILLE_MOY = [[0, 50], [1, 74], [2, 86], [3, 95], [4, 102], [5, 109], [6, 115], [7, 121], [8, 127], [9, 132], [10, 138]];
const DS = (age) => 1.8 + age * 0.45;
function courbe(d) {
  const L = 320, H = 220, g = 34, b = 26;
  const x = (a) => g + (a / 10) * (L - g - 8);
  const y = (t) => H - b - ((t - 45) / (155 - 45)) * (H - b - 8);
  const ligne = (k) => TAILLE_MOY.map(([a, t], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(t + k * DS(a)).toFixed(1)}`).join('');
  let s = '';
  for (let a = 0; a <= 10; a++) s += `<line x1="${x(a)}" y1="8" x2="${x(a)}" y2="${H - b}" class="ax"/><text x="${x(a)}" y="${H - b + 12}" text-anchor="middle">${a}</text>`;
  for (let t = 50; t <= 150; t += 10) s += `<line x1="${g}" y1="${y(t)}" x2="${L - 8}" y2="${y(t)}" class="ax"/><text x="${g - 4}" y="${y(t) + 3}" text-anchor="end">${t}</text>`;
  for (const k of [-2, -1, 1, 2]) s += `<path d="${ligne(k)}" class="ds"/>`;
  s += `<path d="${ligne(0)}" class="moy"/>`;
  [2, 1, 0, -1, -2].forEach((k) => (s += `<text x="${L - 6}" y="${y(138 + k * DS(10)) + 3}" class="lg">${k > 0 ? '+' : ''}${k ? k + ' DS' : 'M'}</text>`));
  s += `<path d="${d.mesures.map(([a, t], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(t).toFixed(1)}`).join('')}" class="pt-ligne"/>`;
  s += d.mesures.map(([a, t]) => `<circle cx="${x(a).toFixed(1)}" cy="${y(t).toFixed(1)}" r="3" class="pt"/>`).join('');
  s += `<text x="${(g + L) / 2}" y="${H - 2}" text-anchor="middle">Âge (ans)</text><text x="10" y="${H / 2}" transform="rotate(-90 10 ${H / 2})" text-anchor="middle">Taille (cm)</text>`;
  return html`<figure class="doc-ecos doc-courbe">${entete(d, 'Courbe de croissance')}
    ${brut(`<svg viewBox="0 0 ${L + 24} ${H}" class="courbe-svg" role="img" aria-label="Courbe de taille">${s}</svg>`)}
    ${d.note ? html`<p class="doc-note">${d.note}</p>` : ''}</figure>`;
}

// Audiogramme tonal : OD rond rouge, OG croix bleue (conduction aérienne).
const FREQ = [125, 250, 500, 1000, 2000, 4000, 8000];
function audio(d) {
  const L = 320, H = 230, g = 36, h = 18;
  const x = (i) => g + (i / (FREQ.length - 1)) * (L - g - 12);
  const y = (db) => h + ((db + 10) / 130) * (H - h - 14);
  let s = '';
  FREQ.forEach((f, i) => (s += `<line x1="${x(i)}" y1="${h}" x2="${x(i)}" y2="${y(120)}" class="ax"/><text x="${x(i)}" y="${h - 5}" text-anchor="middle">${f >= 1000 ? f / 1000 + 'k' : f}</text>`));
  for (let db = -10; db <= 120; db += 10) s += `<line x1="${g}" y1="${y(db)}" x2="${x(FREQ.length - 1)}" y2="${y(db)}" class="ax${db === 20 ? ' seuil' : ''}"/><text x="${g - 4}" y="${y(db) + 3}" text-anchor="end">${db}</text>`;
  const trace = (v, cls, sym) => `<path d="${v.map((db, i) => `${i ? 'L' : 'M'}${x(i)} ${y(db)}`).join('')}" class="${cls}"/>` + v.map((db, i) => sym(x(i), y(db))).join('');
  s += trace(d.od, 'od', (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="4" class="od-pt"/>`);
  s += trace(d.og, 'og', (cx, cy) => `<path d="M${cx - 4} ${cy - 4}l8 8M${cx + 4} ${cy - 4}l-8 8" class="og-pt"/>`);
  s += `<text x="${L - 20}" y="${H - 2}" text-anchor="end">Fréquence (Hz) en haut · perte en dB HL à gauche</text>`;
  return html`<figure class="doc-ecos doc-audio">${entete(d, 'Audiogramme tonal')}
    ${brut(`<svg viewBox="0 0 ${L} ${H}" class="audio-svg" role="img" aria-label="Audiogramme">${s}</svg>`)}
    <p class="doc-note"><span class="leg-od">○ oreille droite</span> · <span class="leg-og">✕ oreille gauche</span> (conduction aérienne).${d.note ? ' ' + d.note : ''}</p></figure>`;
}

const RENDUS = { bio, cr, ordo, texte, atb, ecg, courbe, audio };

export const docEcos = (d) => (RENDUS[d.type] || texte)(d);
export const docsEcos = (l) => html`<div class="docs-ecos">${l.map(docEcos)}</div>`;
