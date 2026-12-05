// Fiches MDEPi par situation de départ (onglet ECOS › SDD). Rédaction
// originale de Claude d'après les attendus officiels de chaque SDD (LiSA) et
// les recommandations ; à relire par un enseignant. « ** » = gras.
export const FICHES_SDD = {
  165: {
    station: "Consultation de médecine générale. Mme R., 29 ans, infirmière de nuit, dit que son cœur « part à toute vitesse » par moments depuis quelques mois. Elle va bien aujourd'hui.",
    blocs: [
      ['Entretien', 'liste', ['Décrire une crise : début et fin brutaux ou progressifs, durée, fréquence', 'Faire taper le rythme sur la table : régulier ou irrégulier', 'Circonstances : repos ou effort, café, alcool, boissons énergisantes, tabac, drogues, manque de sommeil', "Ce qui arrête la crise ; envie d'uriner juste après", 'Signes associés : malaise, syncope, douleur thoracique, essoufflement', 'Antécédents, traitements (hormones thyroïdiennes, bronchodilatateurs, médicaments qui allongent le QT), grossesse possible', 'Famille : mort subite avant 50 ans, maladie cardiaque héréditaire']],
      ['Examen', 'liste', ['Constantes : fréquence cardiaque, pression artérielle, saturation, température', 'Pouls régulier ? Auscultation cardiaque (souffle) et pulmonaire', "Signes d'insuffisance cardiaque ; palpation de la thyroïde ; pâleur"]],
      ['Examens', 'liste', ['**ECG 12 dérivations** au cabinet : pré-excitation (PR court, onde delta), QT long, aspect de Brugada, bloc', 'Biologie : TSH, NFS, ionogramme avec potassium et magnésium, ± βhCG', "Enregistrer une crise : Holter 24-72 h si crises fréquentes, enregistreur d'événements si rares", "Échographie cardiaque si souffle, ECG anormal ou cardiopathie suspectée ; épreuve d'effort si crises à l'effort"]],
      ['Drapeaux rouges', 'alerte', ['Malaise ou syncope pendant la crise', "Palpitations déclenchées par l'effort", 'Douleur thoracique, dyspnée, signes de choc', 'Cardiopathie connue, mort subite familiale jeune', "ECG anormal ; QRS larges = tachycardie ventriculaire jusqu'à preuve du contraire"]],
      ['Si crise à QRS fins réguliers', 'texte', ["Manœuvre vagale d'abord : Valsalva modifiée (souffler 15 s, puis allongée jambes relevées)", 'Échec : adénosine IV en bolus rapide, sous scope (pas si asthme sévère)', 'Récidives : avis cardiologique, ablation par radiofréquence souvent définitive']],
      ['Ce que vous lui dites', 'liste', ['Ces crises sont le plus souvent bénignes, mais il faut en enregistrer une', 'Lui montrer la manœuvre vagale', 'Appeler le 15 si malaise, douleur thoracique ou crise qui ne cède pas', 'Pendant une crise : se faire faire un ECG (cabinet ou urgences)']],
      ['Pièges', 'texte', ['Conclure « c\'est le stress » sans ECG', 'Oublier la mort subite familiale', "Prescrire un antiarythmique sans tracé de la crise", 'Sujet âgé, rythme irrégulier : penser fibrillation atriale et score CHA₂DS₂-VA']],
    ],
  },
};
