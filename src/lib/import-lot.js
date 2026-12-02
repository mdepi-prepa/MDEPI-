// Import en lot de QCM d'entraînement (Back-office › Épreuves › Importer en lot).
// Le ZIP contient lots.json (un lot = un QCM : titre, matière, dossier) et un
// dossier par lot (export QTI 2.1 au format Théia), avec les images dans media/.
import { parsePackage, versDossiers } from './qti.js';

// Liste des lots du ZIP déjà lu (lireFichiers), ou une erreur lisible.
export async function lireLots(fichiers) {
  const brut = fichiers['lots.json'];
  if (brut === undefined) return { erreur: 'Ce ZIP ne contient pas de fichier lots.json : utilisez « Importer le QCM » de chaque épreuve pour un export Théia simple.' };
  let lots;
  try {
    lots = JSON.parse(typeof brut === 'string' ? brut : await brut.text());
  } catch {
    return { erreur: 'lots.json illisible.' };
  }
  if (!Array.isArray(lots) || !lots.every((l) => l && l.dossier && l.titre)) return { erreur: 'lots.json : chaque lot doit avoir un dossier et un titre.' };
  return { lots };
}

// Fichiers d'un lot : ses questions et les images communes.
export function fichiersDuLot(fichiers, dossier) {
  const pre = dossier.replace(/\/?$/, '/');
  return Object.fromEntries(Object.entries(fichiers).filter(([k]) => k.startsWith(pre) || k.startsWith('media/')));
}

// QCM d'un lot, prêt pour importerQcm : la matière du lot remplace celle du titre Théia.
export async function qcmDuLot(fichiers, lot) {
  const res = await parsePackage(fichiersDuLot(fichiers, lot.dossier));
  const dossiers = versDossiers(res.questions).map((d) => ({ ...d, matiere: lot.matiere || d.matiere }));
  return { dossiers, images: res.images, msgs: res.msgs, nb: dossiers.reduce((n, d) => n + d.questions.length, 0) };
}

// Séance « QCM en accès libre » d'un lot : ni date, ni horaire, ni lieu, ni groupe.
// debut ne sert qu'à l'ordre d'affichage.
export function seanceDuLot(lot, { promos, categorie = 'entrainement', debut = new Date() }) {
  return {
    titre: lot.titre,
    matiere: lot.matiere || '',
    debut: debut.toISOString(),
    fin: new Date(debut.getTime() + 60000).toISOString(),
    lieu: 'En ligne',
    presentiel: false,
    zoom_url: null,
    epreuve: true,
    categorie,
    annulee: false,
    promos,
    groupes: [],
    replay_url: null,
    replay_duree_min: null,
    items: Array.isArray(lot.items) ? lot.items.map(String) : [],
  };
}
