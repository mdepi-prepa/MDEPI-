// Fiches MDEPi par situation de départ (onglet ECOS › SDD). Rédaction
// originale de Claude d'après les attendus officiels de chaque SDD (LiSA) et
// les recommandations ; à relire par un enseignant. « ** » = gras.
import lot1 from './fiches-1.js';
import lot2 from './fiches-2.js';
import lot3 from './fiches-3.js';
import lot4 from './fiches-4.js';
import lot5 from './fiches-5.js';
import lot6 from './fiches-6.js';
import lot7 from './fiches-7.js';
import lot8 from './fiches-8.js';

// Fiche écrite au format court (fiches-N.js) → blocs affichés.
const RUBRIQUES = [
  ['cles', 'Points clés', 'liste'],
  ['evoquer', 'Causes à évoquer', 'liste'],
  ['entretien', 'Entretien', 'liste'],
  ['examen', 'Examen clinique', 'liste'],
  ['examens', 'Examens complémentaires', 'liste'],
  ['alerte', 'Drapeaux rouges', 'alerte'],
  ['cat', 'Conduite à tenir', 'liste'],
  ['dire', 'Ce que vous dites au patient', 'liste'],
  ['pieges', 'Pièges', 'liste'],
];
const enBlocs = (f) => ({ blocs: RUBRIQUES.filter(([k]) => f[k]?.length).map(([k, t, type]) => [t, type, f[k]]) });
const depuisLots = (...lots) => Object.fromEntries(lots.flatMap((l) => Object.entries(l)).map(([n, f]) => [n, enBlocs(f)]));

// Fiches générales : pas de cas patient (demande de julien du 05/12/2026).
export const FICHES_SDD = {
  ...depuisLots(lot1, lot2, lot3, lot4, lot5, lot6, lot7, lot8),
  165: {
    blocs: [
      ['Causes à évoquer', 'liste', ['Tachycardie jonctionnelle (Bouveret), syndrome de Wolff-Parkinson-White', 'Extrasystoles (bénignes le plus souvent)', 'Fibrillation atriale, flutter', 'Tachycardie ventriculaire (cardiopathie, QT long, Brugada)', 'Causes générales : hyperthyroïdie, anémie, fièvre, excitants, grossesse, anxiété (diagnostic d\'élimination)']],
      ['Entretien', 'liste', ['Décrire une crise : début et fin brutaux ou progressifs, durée, fréquence', 'Faire taper le rythme sur la table : régulier ou irrégulier', 'Circonstances : repos ou effort, café, alcool, boissons énergisantes, tabac, drogues, manque de sommeil', "Ce qui arrête la crise ; envie d'uriner juste après", 'Signes associés : malaise, syncope, douleur thoracique, essoufflement', 'Antécédents, traitements (hormones thyroïdiennes, bronchodilatateurs, médicaments qui allongent le QT), grossesse possible', 'Famille : mort subite avant 50 ans, maladie cardiaque héréditaire']],
      ['Examen clinique', 'liste', ['Constantes : fréquence cardiaque, pression artérielle, saturation, température', 'Pouls régulier ? Auscultation cardiaque (souffle) et pulmonaire', "Signes d'insuffisance cardiaque ; palpation de la thyroïde ; pâleur"]],
      ['Examens complémentaires', 'liste', ['**ECG 12 dérivations** au cabinet : pré-excitation (PR court, onde delta), QT long, aspect de Brugada, bloc', 'Biologie : TSH, NFS, ionogramme avec potassium et magnésium, ± βhCG', "Enregistrer une crise : Holter 24-72 h si crises fréquentes, enregistreur d'événements si rares", "Échographie cardiaque si souffle, ECG anormal ou cardiopathie suspectée ; épreuve d'effort si crises à l'effort"]],
      ['Drapeaux rouges', 'alerte', ['Malaise ou syncope pendant la crise', "Palpitations déclenchées par l'effort", 'Douleur thoracique, dyspnée, signes de choc', 'Cardiopathie connue, mort subite familiale jeune', "ECG anormal ; QRS larges = tachycardie ventriculaire jusqu'à preuve du contraire"]],
      ['Si crise à QRS fins réguliers', 'texte', ["Manœuvre vagale d'abord : Valsalva modifiée (souffler 15 s, puis allongée jambes relevées)", 'Échec : adénosine IV en bolus rapide, sous scope (pas si asthme sévère)', 'Récidives : avis cardiologique, ablation par radiofréquence souvent définitive']],
      ['Ce que vous dites au patient', 'liste', ['Ces crises sont le plus souvent bénignes, mais il faut en enregistrer une', 'Lui montrer la manœuvre vagale', 'Appeler le 15 si malaise, douleur thoracique ou crise qui ne cède pas', 'Pendant une crise : se faire faire un ECG (cabinet ou urgences)']],
      ['Pièges', 'liste', ['Conclure « c\'est le stress » sans ECG', 'Oublier la mort subite familiale', "Prescrire un antiarythmique sans tracé de la crise", 'Sujet âgé, rythme irrégulier : penser fibrillation atriale et score CHA₂DS₂-VA']],
    ],
  },
};
