// Onglet Stages › Évaluation de stage : listes de postes de la fac (par
// promo) et avis des étudiants sur chaque service (guides des stages MDEPi
// D2 et D3, puis évaluations faites dans l'app).

// Liste de postes montrée à chaque promo : DFASM1 (D2), DFASM2 (D3),
// DFASM3 (D4). La D1 n'a pas de liste : elle voit celle des D2.
export const LISTES_PROMO = [
  ['D2', 'DFASM1'],
  ['D3', 'DFASM2'],
  ['D4', 'DFASM3'],
];
export const listePourPromo = (promo) => (LISTES_PROMO.some(([p]) => p === promo) ? promo : 'D2');

// Rubriques d'un avis, dans l'ordre d'affichage.
export const RUBRIQUES_AVIS = [
  ['avis', 'Avis général'],
  ['premier_jour', 'Premier jour'],
  ['lieu', 'Lieu'],
  ['horaires', 'Horaires'],
  ['effectif', 'Effectif'],
  ['pathologies', 'Pathologies rencontrées'],
  ['gestes', 'Gestes réalisés'],
  ['semiologie', 'Apprentissage de la sémiologie'],
  ['paraclinique', 'Apprentissage de la paraclinique'],
  ['cours', 'Cours'],
  ['presentations', 'Présentations, exposés'],
  ['ecos', 'ECOS, épreuve de fin de stage'],
  ['visites', 'Visites'],
  ['blocs', 'Blocs'],
  ['repartition', 'Répartition dans les unités'],
  ['presence', 'Présence, congés'],
  ['gardes', 'Gardes'],
  ['astreintes', 'Astreintes'],
  ['ete', 'Été'],
];

// Réponses proposées pour la sémiologie et la paraclinique (formulaire).
export const SATISFACTION = ['Très satisfait', 'Plutôt satisfait', 'Plutôt insatisfait', 'Pas satisfait'];

const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// Dates d'avis : « 2025 », « 2025-06 » (guides) ou « 2026-11-12 » (app).
export function libelleDateAvis(d) {
  if (!d) return 'date inconnue';
  const [a, m, j] = String(d).split('-');
  if (!m) return a;
  const mois = MOIS[Number(m) - 1] || '';
  return j ? `${Number(j)} ${mois} ${a}` : `${mois} ${a}`;
}

// Tri des dates partielles : « 2025 » compte comme fin 2025 ? Non : comme
// début (on ne sait pas), donc « 2025-03 » passe devant « 2025 ».
const cleDate = (d) => (d ? String(d).padEnd(10, String(d).length === 4 ? '-00-00' : '-00') : '');
export const comparerDates = (a, b) => cleDate(a).localeCompare(cleDate(b));

// Note moyenne (sur les avis notés), nombre d'avis et date du dernier.
export function syntheseAvis(avis) {
  const notes = avis.map((a) => a.note).filter((n) => typeof n === 'number' && n >= 0 && n <= 10);
  const dates = avis.map((a) => a.date).filter(Boolean).sort(comparerDates);
  return {
    nombre: avis.length,
    moyenne: notes.length ? Math.round((notes.reduce((s, n) => s + n, 0) / notes.length) * 10) / 10 : null,
    nbNotes: notes.length,
    derniere: dates.length ? dates[dates.length - 1] : null,
  };
}

// Avis rangés par service (clé), du plus récent au plus ancien.
export function avisParService(avis) {
  const m = new Map();
  for (const a of avis) {
    if (!m.has(a.cle)) m.set(a.cle, []);
    m.get(a.cle).push(a);
  }
  for (const l of m.values()) l.sort((a, b) => comparerDates(b.date, a.date) || String(b.cree_le || '').localeCompare(String(a.cree_le || '')));
  return m;
}

// Postes regroupés par discipline (ordre de la liste de la fac).
export function grouperPostes(postes) {
  const groupes = new Map();
  for (const p of postes) {
    if (!groupes.has(p.groupe)) groupes.set(p.groupe, []);
    groupes.get(p.groupe).push(p);
  }
  return [...groupes];
}

export const noteAffichee = (n) => (n == null ? '–' : String(n).replace('.', ','));

// Couleur de la pastille de note.
export const niveauNote = (n) => (n == null ? 'aucune' : n >= 8 ? 'bonne' : n >= 6 ? 'moyenne' : 'basse');

// Contrôle du formulaire d'évaluation. Renvoie le message d'erreur ou ''.
export function verifierAvis(a) {
  if (!a.cle) return 'Service manquant.';
  if (!(typeof a.note === 'number' && a.note >= 0 && a.note <= 10)) return 'Choisissez une note de 0 à 10.';
  if (!/^\d{4}-\d{2}$/.test(a.periode || '')) return 'Indiquez le mois de fin du stage.';
  if (!String(a.champs?.avis || '').trim()) return 'Écrivez au moins quelques mots dans « Avis général ».';
  return '';
}

// Rappel d'évaluation : pendant 3 jours (décision de julien du 30/11/2026) après la fin d'un stage, tant que
// l'étudiant n'a fait aucune évaluation depuis le début de ce stage.
export const DUREE_RAPPEL_JOURS = 3;
export function rappelEvaluation(rotations, datesMesAvis, aujourdhui) {
  const finies = (rotations || []).filter((r) => r.fin < aujourdhui).sort((a, b) => a.fin.localeCompare(b.fin));
  const r = finies[finies.length - 1];
  if (!r) return null;
  if ((Date.parse(aujourdhui) - Date.parse(r.fin)) / 86400000 > DUREE_RAPPEL_JOURS) return null;
  if ((datesMesAvis || []).some((d) => d && d >= r.debut)) return null;
  return r;
}

const sansAccents = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const texteRecherche = (p) => sansAccents(`${p.chef} ${p.specialite} ${p.hopital} ${p.groupe || ''}`);
export { sansAccents };
