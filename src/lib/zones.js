// Questions à zone(s) à pointer (QZONE), comme aux EDN : l'étudiant place un
// ou plusieurs repères sur une image ; chaque zone juste touchée rapporte
// sa part des points.
//
// Coordonnées en pourcentage de l'image (0 à 100), en largeur (x) et en
// hauteur (y) : elles ne dépendent ni de la taille de l'écran ni de celle
// du fichier.
// Zones (correction, jamais envoyées à l'étudiant avant la correction) :
//   { id, forme: 'rect', x, y, l, h }          rectangle (coin haut gauche, largeur, hauteur)
//   { id, forme: 'ellipse', cx, cy, rx, ry }   ellipse (centre, rayons)
//   { id, forme: 'poly', points: [[x, y], …] } polygone (3 sommets ou plus)
// Réponse de l'étudiant : reponses.texte = « x,y;x,y » (une décimale).
// Même calcul que les fonctions SQL public.dans_zone et public.points_zone
// (supabase/schema.sql) : les garder identiques.
//
// Barème (règle EDN « zones touchées ÷ zones attendues ») : n repères au plus
// (n = réponses attendues, par défaut le nombre de zones) ; chaque repère ne
// compte que pour une zone, chaque zone qu'une fois ; points = zones
// touchées ÷ n (au plus 1). Aucun repère = 0 ; plus de n repères = 0.

const nombre = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
const borne = (v) => Math.min(100, Math.max(0, v));
const arrondi = (v) => Math.round(v * 10) / 10;

// « 12.5,40;60,70.2 » → [[12.5, 40], [60, 70.2]] (repères invalides ignorés).
export function lireReperes(texte) {
  return String(texte ?? '')
    .split(';')
    .map((p) => p.split(',').map((x) => Number(x)))
    .filter((p) => p.length === 2 && p.every((x) => Number.isFinite(x) && x >= 0 && x <= 100));
}

export function ecrireReperes(reperes) {
  return reperes.map(([x, y]) => `${arrondi(borne(x))},${arrondi(borne(y))}`).join(';');
}

export function dansZone([px, py], z) {
  if (!z) return false;
  if (z.forme === 'rect') {
    const [x, y, l, h] = [z.x, z.y, z.l, z.h].map(nombre);
    return px >= x && px <= x + l && py >= y && py <= y + h;
  }
  if (z.forme === 'ellipse') {
    const [cx, cy, rx, ry] = [z.cx, z.cy, z.rx, z.ry].map(nombre);
    if (!(rx > 0 && ry > 0)) return false;
    return ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1;
  }
  if (z.forme === 'poly') {
    const pts = (z.points || []).map((p) => [nombre(p[0]), nombre(p[1])]);
    if (pts.length < 3) return false;
    // Lancer de rayon horizontal.
    let dedans = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) dedans = !dedans;
    }
    return dedans;
  }
  return false;
}

export const nbZonesAttendues = (question, correction) => question?.nb_reponses || (correction?.zones || []).length || 1;

// Pour chaque repère, l'index de la zone qu'il touche (-1 : aucune).
// Repères pris dans l'ordre ; une zone déjà touchée ne compte plus.
export function zonesTouchees(reperes, zones) {
  const prises = new Set();
  return reperes.map((p) => {
    const k = (zones || []).findIndex((z, i) => !prises.has(i) && dansZone(p, z));
    if (k >= 0) prises.add(k);
    return k;
  });
}

export function pointsZone(texte, correction, question) {
  const reperes = lireReperes(texte);
  const zones = correction?.zones || [];
  const n = nbZonesAttendues(question, correction);
  if (!reperes.length || !zones.length) return 0;
  if (reperes.length > n) return 0;
  const touchees = zonesTouchees(reperes, zones).filter((k) => k >= 0).length;
  return Math.min(1, touchees / n);
}

// Zone valide (formes et nombres corrects), recadrée dans l'image.
export function zoneValide(z) {
  if (!z || typeof z !== 'object') return null;
  const id = String(z.id || '');
  if (z.forme === 'rect') {
    let [x, y, l, h] = [z.x, z.y, z.l, z.h].map(nombre);
    if ([x, y, l, h].some(Number.isNaN)) return null;
    if (l < 0) [x, l] = [x + l, -l];
    if (h < 0) [y, h] = [y + h, -h];
    return l >= 0.5 && h >= 0.5 ? { id, forme: 'rect', x: arrondi(x), y: arrondi(y), l: arrondi(l), h: arrondi(h) } : null;
  }
  if (z.forme === 'ellipse') {
    const [cx, cy, rx, ry] = [z.cx, z.cy, z.rx, z.ry].map(nombre);
    if ([cx, cy, rx, ry].some(Number.isNaN)) return null;
    return Math.abs(rx) >= 0.3 && Math.abs(ry) >= 0.3 ? { id, forme: 'ellipse', cx: arrondi(cx), cy: arrondi(cy), rx: arrondi(Math.abs(rx)), ry: arrondi(Math.abs(ry)) } : null;
  }
  if (z.forme === 'poly') {
    const points = (z.points || []).map((p) => [nombre(p?.[0]), nombre(p?.[1])]).filter((p) => !p.some(Number.isNaN)).map((p) => p.map(arrondi));
    return points.length >= 3 ? { id, forme: 'poly', points } : null;
  }
  return null;
}

// Forme SVG d'une zone (repère 0-100 × 0-100, étiré sur l'image).
export function svgZone(z, classe = '') {
  const c = classe ? ` class="${classe}"` : '';
  if (z.forme === 'rect') return `<rect${c} x="${z.x}" y="${z.y}" width="${z.l}" height="${z.h}"/>`;
  if (z.forme === 'ellipse') return `<ellipse${c} cx="${z.cx}" cy="${z.cy}" rx="${z.rx}" ry="${z.ry}"/>`;
  if (z.forme === 'poly') return `<polygon${c} points="${z.points.map((p) => p.join(',')).join(' ')}"/>`;
  return '';
}

// Centre approximatif d'une zone (numéro affiché dessus).
export function centreZone(z) {
  if (z.forme === 'rect') return [z.x + z.l / 2, z.y + z.h / 2];
  if (z.forme === 'ellipse') return [z.cx, z.cy];
  const pts = z.points || [];
  return [pts.reduce((t, p) => t + p[0], 0) / (pts.length || 1), pts.reduce((t, p) => t + p[1], 0) / (pts.length || 1)];
}

// ---------- Import QTI (hotspotInteraction / selectPointInteraction) ----------
// Coordonnées QTI en pixels de l'image (largeur l, hauteur h) → pourcentages.
//   rect : x1,y1,x2,y2 · circle : cx,cy,r · ellipse : cx,cy,rx,ry · poly : x1,y1,x2,y2,…
export function zoneDepuisQti(forme, coords, l, h, id = '') {
  const v = String(coords || '').split(/[\s,]+/).filter(Boolean).map(Number);
  if (!(l > 0 && h > 0) || v.some((x) => !Number.isFinite(x))) return null;
  const px = (x) => (100 * x) / l;
  const py = (y) => (100 * y) / h;
  const f = String(forme || '').toLowerCase();
  if (f === 'rect' && v.length >= 4) return zoneValide({ id, forme: 'rect', x: px(v[0]), y: py(v[1]), l: px(v[2] - v[0]), h: py(v[3] - v[1]) });
  if (f === 'circle' && v.length >= 3) return zoneValide({ id, forme: 'ellipse', cx: px(v[0]), cy: py(v[1]), rx: px(v[2]), ry: py(v[2]) });
  if (f === 'ellipse' && v.length >= 4) return zoneValide({ id, forme: 'ellipse', cx: px(v[0]), cy: py(v[1]), rx: px(v[2]), ry: py(v[3]) });
  if (f === 'poly' && v.length >= 6) {
    const points = [];
    for (let i = 0; i + 1 < v.length; i += 2) points.push([px(v[i]), py(v[i + 1])]);
    // Le premier sommet est souvent répété à la fin : inutile ici.
    const [a, b] = [points[0], points[points.length - 1]];
    if (points.length > 3 && a[0] === b[0] && a[1] === b[1]) points.pop();
    return zoneValide({ id, forme: 'poly', points });
  }
  return null;
}
