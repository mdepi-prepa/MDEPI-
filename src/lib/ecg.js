// Tracé d'ECG 12 dérivations dessiné par le code (SVG), pour les documents
// des stations ECOS (demande de julien du 05/12/2026 : « il manque l'ECG »).
// Ce n'est pas un vrai enregistrement : c'est un tracé d'école, construit à
// partir d'un battement modèle par dérivation, sur lequel on ajoute les
// anomalies voulues (sus-décalage de ST, QRS larges, BAV, etc.).
// Papier : 25 mm/s, 10 mm/mV ; une unité SVG = 1 mm.

export const DERIVATIONS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

// Battement normal par dérivation, en mV : onde P, Q, R, S, T.
const NORMAL = {
  I: [0.1, -0.05, 0.75, -0.1, 0.25],
  II: [0.15, -0.05, 1.15, -0.2, 0.35],
  III: [0.06, -0.06, 0.5, -0.2, 0.12],
  aVR: [-0.12, 0, 0.12, -0.85, -0.28],
  aVL: [0.05, -0.05, 0.45, -0.1, 0.1],
  aVF: [0.1, -0.05, 0.8, -0.15, 0.22],
  V1: [0.08, 0, 0.22, -0.9, 0.08],
  V2: [0.1, 0, 0.4, -1.25, 0.4],
  V3: [0.1, 0, 0.75, -0.75, 0.45],
  V4: [0.1, -0.05, 1.15, -0.4, 0.4],
  V5: [0.1, -0.08, 1.25, -0.2, 0.32],
  V6: [0.1, -0.08, 1.0, -0.1, 0.26],
};

const gauss = (t, c, s) => Math.exp(-((t - c) ** 2) / (2 * s * s));
const sig = (x) => 1 / (1 + Math.exp(-x));

// Générateur de nombres pseudo-aléatoires stable (même tracé à chaque fois).
function aleas(graine) {
  let x = graine || 1;
  return () => {
    x = (x * 16807) % 2147483647;
    return x / 2147483647;
  };
}

// Instants des ondes P et des QRS sur la durée totale.
function evenements(o, duree) {
  const r = aleas(7);
  const qrs = [];
  const p = [];
  const pr = o.pr ?? 0.16;
  if (o.rythme === 'bav3') {
    const rrP = 60 / (o.fcP || 80);
    for (let t = 0.12; t < duree + 0.3; t += rrP) p.push(t);
    const rr = 60 / o.fc;
    for (let t = 0.55; t < duree + 0.5; t += rr) qrs.push(t);
  } else if (o.rythme === 'fa') {
    let t = 0.2;
    while (t < duree + 0.5) {
      qrs.push(t);
      t += (60 / o.fc) * (0.65 + r() * 0.7);
    }
  } else {
    const rr = 60 / o.fc;
    for (let t = o.rythme === 'sinus' ? 0.3 : 0.15; t < duree + 0.5; t += rr) {
      qrs.push(t);
      if (o.rythme === 'sinus') p.push(t - pr - 0.03);
    }
  }
  return { qrs, p };
}

// Paramètres d'une dérivation pour ce tracé.
function modele(o, d) {
  let [P, Q, R, S, T] = NORMAL[d];
  const st = (o.st && o.st[d]) || 0; // en mm (positif = sus-décalage)
  if (o.hvg) {
    if (['V5', 'V6'].includes(d)) R *= 2.2;
    if (['I', 'aVL'].includes(d)) R *= 1.6;
    if (['V1', 'V2'].includes(d)) S *= 2;
    if (['V3'].includes(d)) S *= 1.5;
    if (['I', 'aVL', 'V5', 'V6'].includes(d)) T = -Math.abs(T) * 1.1;
  }
  if (o.hyperK) {
    T = T > 0 ? T * 2.6 : T;
    P *= 0.35;
  }
  if (o.qrsLarge) T = -(R + S + Q) * 0.3;
  if (st > 0) T += st * 0.06;
  if (st < 0 && !o.qrsLarge) T = Math.min(T, -0.1);
  if (o.rythme === 'bav3') P *= 1.4;
  if (o.rythme === 'fa' || o.rythme === 'tsv') P = 0;
  const osborn = o.osborn && ['II', 'III', 'aVF', 'V3', 'V4', 'V5', 'V6'].includes(d) ? 0.3 : o.osborn && d === 'aVR' ? -0.1 : 0;
  const pq = o.pqSous ? (d === 'aVR' ? 0.08 : ['V1', 'III'].includes(d) ? 0 : -0.08) : 0;
  const stSegment = o.stStrain && ['I', 'aVL', 'V5', 'V6'].includes(d) ? -0.1 : 0;
  return { P, Q, R, S, T, st: st / 10 + stSegment, osborn, pq };
}

// Valeur (mV) d'une dérivation à l'instant t.
function tension(t, ev, m, o) {
  const k = o.qrsLarge ? 2.4 : o.hyperK ? 2 : 1;
  const rr = 60 / o.fc;
  const qt = Math.min(0.48, Math.max(0.26, 0.4 * Math.sqrt(rr))) + (o.qtLong || 0);
  let v = 0;
  for (const p of ev.p) {
    if (Math.abs(t - p) < 0.25) {
      v += m.P * gauss(t, p, 0.022);
      if (m.pq) v += m.pq * sig((t - (p + 0.05)) / 0.006) * sig((p + 0.135 - t) / 0.006);
    }
  }
  for (const q of ev.qrs) {
    const dt = t - q;
    if (dt < -0.1 || dt > 0.75) continue;
    v += m.Q * gauss(dt, 0.012 * k, 0.007 * k) + m.R * gauss(dt, 0.04 * k, 0.0095 * k) + m.S * gauss(dt, 0.066 * k, 0.0105 * k);
    const j = 0.085 * k;
    const finT = qt;
    const cT = finT - 0.075;
    // T asymétrique : montée lente, descente plus rapide.
    const sT = o.hyperK ? 0.022 : dt < cT ? 0.05 : 0.032;
    v += m.T * gauss(dt, cT, sT);
    if (m.st) v += m.st * sig((dt - j) / 0.006) * sig((cT + 0.02 - dt) / 0.025);
    if (m.osborn) v += m.osborn * gauss(dt, j + 0.008, 0.012);
  }
  return v;
}

// SVG complet : 4 colonnes × 3 lignes de 2,5 s, puis DII long sur 10 s.
export function svgEcg(o) {
  const duree = 10;
  const ev = evenements(o, duree);
  const modeles = Object.fromEntries(DERIVATIONS.map((d) => [d, modele(o, d)]));
  const marge = 8;
  const largeur = marge + duree * 25 + 2;
  const hLigne = 30;
  const hauteur = hLigne * 4 + 6;
  const pas = 0.004;
  const trace = (d, t0, t1, x0, y0) => {
    let s = '';
    for (let t = t0; t <= t1 + 1e-9; t += pas) {
      const x = x0 + (t - t0) * 25;
      const y = y0 - tension(t, ev, modeles[d], o) * 10;
      s += `${s ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return `<path d="${s}"/>`;
  };
  const calib = (y0) => `<path d="M1 ${y0}h2v-10h3v10h2"/>`;
  let grille = '';
  for (let x = 0; x <= largeur; x += 1) grille += `<line x1="${x}" y1="0" x2="${x}" y2="${hauteur}" class="${x % 5 ? 'f' : 'g'}"/>`;
  for (let y = 0; y <= hauteur; y += 1) grille += `<line x1="0" y1="${y}" x2="${largeur}" y2="${y}" class="${y % 5 ? 'f' : 'g'}"/>`;
  let traces = '';
  let noms = '';
  const colonnes = [['I', 'II', 'III'], ['aVR', 'aVL', 'aVF'], ['V1', 'V2', 'V3'], ['V4', 'V5', 'V6']];
  colonnes.forEach((col, c) => {
    col.forEach((d, l) => {
      const y0 = hLigne * l + 18;
      const t0 = c * 2.5;
      traces += trace(d, t0, t0 + 2.5, marge + t0 * 25, y0);
      noms += `<text x="${marge + t0 * 25 + 1.5}" y="${y0 - 10}">${d}</text>`;
      if (c) traces += `<path d="M${marge + t0 * 25} ${y0 - 4}v8" class="sep"/>`;
    });
  });
  const yLong = hLigne * 3 + 18;
  traces += trace('II', 0, duree, marge, yLong);
  noms += `<text x="${marge + 1.5}" y="${yLong - 10}">II</text>`;
  for (let l = 0; l < 4; l++) traces += calib(hLigne * l + 18);
  return `<svg class="ecg-svg" viewBox="0 0 ${largeur} ${hauteur}" role="img" aria-label="Électrocardiogramme 12 dérivations"><g class="grille">${grille}</g><g class="trace">${traces}</g><g class="noms">${noms}</g></svg>`;
}
