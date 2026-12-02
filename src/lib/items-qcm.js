// Items EDN (numéros de l'EDN Tracker) rattachés aux QCM d'entraînement.
// Un QCM peut porter plusieurs items (« 339 », « 109/131 », « 118ex », « HC »).

// Numéros contenus dans une clé d'item : « 109/131 » → [109, 131].
export const numerosItem = (cle) => (String(cle ?? '').match(/\d+/g) || []).map(Number);

// Saisie libre (« 339, 231 ; 109/131 ») → liste propre, sans doublon.
export function lireItems(texte) {
  const vus = new Set();
  return String(texte ?? '')
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter((x) => x && !vus.has(x.toLowerCase()) && vus.add(x.toLowerCase()));
}

// Le QCM porte-t-il l'item ? Comparaison par numéros : le QCM « 131 » sort
// sur l'item « 109/131 » de l'EDN Tracker, et inversement.
export function qcmDeItem(seance, numero) {
  const voulus = new Set(numerosItem(numero));
  if (!voulus.size) return (seance.items || []).some((k) => k.toLowerCase() === String(numero).toLowerCase());
  return (seance.items || []).some((k) => numerosItem(k).some((n) => voulus.has(n)));
}

// Étiquette courte pour une tuile : « Items 339, 231 » ; au-delà de max, « +N ».
export function libelleItems(items, max = 4) {
  const l = items || [];
  if (!l.length) return '';
  const vus = l.slice(0, max).join(', ');
  return `Item${l.length > 1 ? 's' : ''} ${vus}${l.length > max ? ` +${l.length - max}` : ''}`;
}

// Mêmes items (ordre compris) : rien à mettre à jour.
export const memesItems = (a, b) => (a || []).join('|') === (b || []).join('|');
