// ECOS MDEPi : stations d'entraînement rangées par matière, en 4 lots de
// spécialités. Stations originales (pas de reprise d'ouvrages du commerce),
// construites sur les situations de départ officielles. Une station a un
// identifiant stable « <matière>-<n° dans la matière> » : on ajoute de
// nouvelles stations à la fin d'une matière, sans réordonner.
import lot1 from './lot1.js';
import lot2 from './lot2.js';
import lot1a from './m-lot1a.js';
import lot1b from './m-lot1b.js';
import lot2a from './m-lot2a.js';
import lot2b from './m-lot2b.js';
import lot3a from './m-lot3a.js';
import lot3b from './m-lot3b.js';
import lot4a from './m-lot4a.js';
import lot4b from './m-lot4b.js';
import sdd1 from './s-sdd1.js';
import sdd2 from './s-sdd2.js';
import sdd3 from './s-sdd3.js';
import sdd4 from './s-sdd4.js';
import sdd5 from './s-sdd5.js';

export const LOTS_ECOS = [
  [1, 'Hépato-gastro · rhumato · ortho · MPR · endocrino · gynéco-obstétrique'],
  [2, 'Cardio · pneumo · néphro · uro · pédiatrie · gériatrie · palliatifs'],
  [3, 'Dermato · infectio · médecine interne · pharmaco · santé publique'],
  [4, 'Neuro · psychiatrie · hémato · ophtalmo · ORL · maxillo-facial'],
];

// [identifiant, nom, lot]
export const MATIERES_ECOS = [
  ['hge', 'Hépato-gastro-entérologie', 1],
  ['rhumato', 'Rhumatologie', 1],
  ['ortho', 'Orthopédie', 1],
  ['mpr', 'Médecine physique et réadaptation', 1],
  ['endoc', 'Endocrinologie', 1],
  ['gyneco', 'Gynécologie-obstétrique', 1],
  ['cardio', 'Cardiologie', 2],
  ['pneumo', 'Pneumologie', 2],
  ['nephro', 'Néphrologie', 2],
  ['uro', 'Urologie', 2],
  ['pedia', 'Pédiatrie', 2],
  ['geria', 'Gériatrie', 2],
  ['pallia', 'Soins palliatifs', 2],
  ['dermato', 'Dermatologie', 3],
  ['infectio', 'Maladies infectieuses', 3],
  ['interne', 'Médecine interne', 3],
  ['pharmaco', 'Pharmacologie', 3],
  ['sante-pub', 'Santé publique', 3],
  ['neuro', 'Neurologie', 4],
  ['psy', 'Psychiatrie', 4],
  ['hemato', 'Hématologie', 4],
  ['ophtalmo', 'Ophtalmologie', 4],
  ['orl', 'ORL', 4],
  ['cmf', 'Chirurgie maxillo-faciale', 4],
];

// Noms de spécialité tolérés dans les fichiers de stations.
const ALIAS = { Gynécologie: 'Gynécologie-obstétrique', Obstétrique: 'Gynécologie-obstétrique' };

function construire(listes) {
  const parNom = new Map(MATIERES_ECOS.map(([cle, nom]) => [nom, cle]));
  const compte = {};
  const stations = [];
  for (const s of listes.flat()) {
    const nom = ALIAS[s.spe] || s.spe;
    const cle = parNom.get(nom);
    if (!cle) throw new Error(`Matière ECOS inconnue : ${s.spe}`);
    compte[cle] = (compte[cle] || 0) + 1;
    stations.push({ ...s, spe: nom, matiere: cle, id: `${cle}-${compte[cle]}` });
  }
  return stations;
}

export const STATIONS = construire([lot1, lot2, lot1a, lot1b, lot2a, lot2b, lot3a, lot3b, lot4a, lot4b, sdd1, sdd2, sdd3, sdd4, sdd5]);

export const stationsDeMatiere = (cle) => STATIONS.filter((s) => s.matiere === cle);
export const trouverStation = (id) => STATIONS.find((s) => s.id === id) || null;
export const stationsDeSdd = (n) => STATIONS.filter((s) => s.sdd.includes(Number(n)));
