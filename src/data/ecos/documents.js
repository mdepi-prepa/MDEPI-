// Documents des stations ECOS sous forme de vrais documents (demande de julien
// du 05/12/2026 : « rajouter les doc si besoin, là il manque l'ECG »).
// Clé = id de la station (voir index.js).
// - candidat : documents remis au candidat (onglet Candidat). Ils remplacent
//   la liste « documents » de la station, qui reste visible pour l'examinateur
//   comme lecture attendue.
// - examinateur : documents à remettre seulement si le candidat les demande
//   (onglet Patient).
// Types : ecg, bio (bulletin de laboratoire), cr (compte rendu), ordo,
// atb (antibiogramme), texte, courbe (croissance), audio (audiogramme).
// Lignes de bio : [analyse, résultat, unité, références] ; la flèche ↑ ou ↓
// est calculée à partir des références.

const NFS = (lignes, titre = 'Numération formule sanguine') => ({ type: 'bio', titre, lignes });

export const DOCS_ECOS = {
  'endoc-2': { candidat: [
    { type: 'bio', titre: 'Bilan thyroïdien', lignes: [['TSH', '0,01', 'mUI/L', '0,4-4'], ['T4 libre', '38', 'pmol/L', '10-22']] },
    NFS([['Hémoglobine', '13,4', 'g/dL', '12-16'], ['Leucocytes', '6,8', 'G/L', '4-10'], ['Plaquettes', '254', 'G/L', '150-400']]),
  ] },
  'cardio-1': { candidat: [{ type: 'ecg', titre: 'ECG 12 dérivations, fait au cabinet', ecg: { fc: 92, rythme: 'sinus', st: { II: 3, III: 3.5, aVF: 3, I: -1, aVL: -2, V2: -1 } } }] },
  'hge-9': { candidat: [{ type: 'bio', titre: 'Bilan sanguin à jeun', lignes: [
    ['ALAT', '98', 'UI/L', '< 40'], ['ASAT', '62', 'UI/L', '< 40'], ['GGT', '85', 'UI/L', '< 55'], ['Phosphatases alcalines', '82', 'UI/L', '40-130'],
    ['Bilirubine totale', '11', 'µmol/L', '< 17'], ['Glycémie à jeun', '1,18', 'g/L', '0,70-1,10'], ['Triglycérides', '2,4', 'g/L', '< 1,50']] }] },
  'hge-10': { candidat: [{ type: 'bio', titre: 'Bilan aux urgences', lignes: [
    ['Lipase', '1 450', 'UI/L', '< 60'], ['ALAT', '210', 'UI/L', '< 40'], ['Bilirubine totale', '32', 'µmol/L', '< 17'],
    ['CRP', '25', 'mg/L', '< 5'], ['Créatinine', '72', 'µmol/L', '50-100']] }] },
  'rhumato-9': { candidat: [
    { type: 'bio', titre: 'Bilan phosphocalcique', lignes: [['Calcémie totale', '3,05', 'mmol/L', '2,20-2,60'], ['Albumine', '40', 'g/L', '35-50'], ['Phosphorémie', '0,65', 'mmol/L', '0,80-1,45'], ['Créatinine', '95', 'µmol/L', '60-110']] },
    { type: 'texte', titre: 'Note de l\'infirmière', lignes: ['Prend de la vitamine D en ampoules toutes les semaines « pour les os »'] },
  ] },
  'ortho-10': { candidat: [{ type: 'cr', titre: 'Radiographie de l\'épaule droite (face et profil)', lignes: ['Image lytique de 3 cm de la métaphyse humérale proximale, mal limitée, sans liseré de condensation.', 'Rupture de la corticale externe. Pas de fracture.'], conclusion: 'Lésion lytique agressive de l\'humérus proximal.' }] },
  'endoc-4': { candidat: [{ type: 'bio', titre: 'Bilan annuel du diabète', lignes: [
    ['HbA1c', '8,2', '%', 'objectif ≤ 7'], ['Créatinine', '98', 'µmol/L', '60-110'], ['DFG (CKD-EPI)', '52', 'mL/min/1,73 m²', '> 60'],
    ['Albuminurie / créatininurie', '45', 'mg/mmol', '< 3'], ['LDL-cholestérol', '1,35', 'g/L', 'selon le risque']] }] },
  'endoc-6': { candidat: [{ type: 'bio', titre: 'Bilan thyroïdien (sous lévothyroxine 75 µg/j)', lignes: [['TSH', '4,2', 'mUI/L', '0,4-4']] }] },
  'endoc-7': { candidat: [{ type: 'cr', titre: 'Échographie thyroïdienne', lignes: ['Thyroïde de taille normale.', 'Nodule lobaire droit de 22 mm, solide, hypoéchogène, à contours irréguliers. Pas d\'adénopathie cervicale suspecte.'], conclusion: 'Nodule EU-TIRADS 5.' }] },
  'endoc-9': { candidat: [{ type: 'bio', titre: 'Bilan lipidique à jeun', lignes: [['Cholestérol total', '2,80', 'g/L', '< 2,00'], ['HDL-cholestérol', '0,42', 'g/L', '> 0,40'], ['Triglycérides', '1,50', 'g/L', '< 1,50'], ['LDL-cholestérol (calculé)', '2,08', 'g/L', 'selon le risque']] }] },
  'cardio-6': { candidat: [{ type: 'ecg', ecg: { fc: 98, rythme: 'sinus', pqSous: true, st: { I: 1.5, II: 2, aVF: 1.5, aVL: 1, V2: 2, V3: 2, V4: 2, V5: 2, V6: 1.5, III: 0.5, aVR: -1.5 } } }] },
  'pneumo-2': { candidat: [{ type: 'bio', titre: 'Spirométrie après bronchodilatateur', lignes: [['VEMS', '62', '% de la théorique', '> 80'], ['CVF', '88', '% de la théorique', '> 80'], ['VEMS / CVF', '0,61', '', '> 0,70']] }] },
  'pneumo-7': { candidat: [
    { type: 'cr', titre: 'Radiographie thoracique de face', lignes: ['Opacité dense, homogène, de la base droite, effaçant la coupole, limitée en haut par une ligne concave en haut et en dedans (ligne de Damoiseau).'], conclusion: 'Épanchement pleural droit de moyenne abondance.' },
    { type: 'bio', titre: 'Ponction pleurale', note: 'Liquide citrin. Examen direct et culture : pas de germe.', lignes: [['Protides pleuraux', '42', 'g/L', ''], ['Protides sériques', '66', 'g/L', '60-80'], ['LDH pleurales', '380', 'UI/L', ''], ['LDH sériques', '220', 'UI/L', '< 250'], ['Lymphocytes', '80', '%', '']] },
    { type: 'texte', titre: 'Dossier', lignes: ['Ancien chauffagiste (amiante), ancien fumeur', 'A maigri de 6 kg'] },
  ] },
  'pneumo-10': { candidat: [
    { type: 'bio', titre: 'Gaz du sang artériel, sous O2 6 L/min au masque', lignes: [['pH', '7,25', '', '7,38-7,42'], ['PaCO2', '72', 'mmHg', '35-45'], ['PaO2', '105', 'mmHg', '80-100'], ['HCO3-', '31', 'mmol/L', '22-26']] },
    { type: 'bio', titre: 'Gaz du sang de base, il y a 1 an (air ambiant)', lignes: [['PaCO2', '50', 'mmHg', '35-45'], ['HCO3-', '30', 'mmol/L', '22-26']] },
  ] },
  'nephro-2': { candidat: [{ type: 'bio', titre: 'Bilan sanguin et urinaire', note: 'Bandelette urinaire : négative.', lignes: [['Urée', '22', 'mmol/L', '2,5-7,5'], ['Sodium urinaire', '12', 'mmol/L', '']] }] },
  'nephro-3': { candidat: [{ type: 'bio', titre: 'Bilan rénal', note: 'Bandelette urinaire : protéines +++, sang négatif.', lignes: [['Protéinurie des 24 h', '6', 'g/24 h', '< 0,15'], ['Albuminémie', '21', 'g/L', '35-50'], ['Créatinine', '85', 'µmol/L', '60-110'], ['Cholestérol total', '3,4', 'g/L', '< 2,00']] }] },
  'nephro-5': { candidat: [{ type: 'bio', titre: 'Ionogramme sanguin et urinaire', lignes: [
    ['Sodium', '121', 'mmol/L', '135-145'], ['Potassium', '3,4', 'mmol/L', '3,5-5,0'], ['Glycémie', '5,2', 'mmol/L', '4,1-6,1'], ['Protides', '68', 'g/L', '60-80'],
    ['Osmolalité plasmatique', '255', 'mOsm/kg', '285-295'], ['Sodium urinaire', '48', 'mmol/L', ''], ['Osmolalité urinaire', '410', 'mOsm/kg', '']] }] },
  'nephro-6': { candidat: [{ type: 'bio', titre: 'Gaz du sang et biochimie', lignes: [
    ['pH', '7,12', '', '7,38-7,42'], ['PaCO2', '22', 'mmHg', '35-45'], ['HCO3-', '7', 'mmol/L', '22-26'], ['Sodium', '136', 'mmol/L', '135-145'], ['Chlore', '98', 'mmol/L', '98-106'],
    ['Potassium', '5,6', 'mmol/L', '3,5-5,0'], ['Créatinine (habituelle 110)', '380', 'µmol/L', '60-110'], ['Lactates', '11', 'mmol/L', '0,5-2'], ['Glycémie', '1,6', 'g/L', '0,70-1,10'], ['Cétonémie', 'négative', '', '']] }] },
  'nephro-10': { candidat: [
    { type: 'bio', titre: 'Bilan aux urgences', lignes: [['CPK', '38 000', 'UI/L', '< 200'], ['Créatinine', '210', 'µmol/L', '60-110'], ['Potassium', '6,1', 'mmol/L', '3,5-5,0'], ['Calcémie', '1,95', 'mmol/L', '2,20-2,60'], ['Phosphorémie', '2,1', 'mmol/L', '0,80-1,45']] },
    { type: 'texte', titre: 'Observation', lignes: ['Urines foncées ; bandelette : sang +++, sans hématies à l\'examen du culot', 'Température 35,2 °C'] },
  ] },
  'geria-11': { candidat: [
    { type: 'texte', titre: 'Constantes', lignes: ['Température 32 °C (thermomètre hypothermie)', 'PA 95/60 mmHg, FC 44/min, somnolente', 'Vit seule, TSH inconnue'] },
    { type: 'ecg', ecg: { fc: 44, rythme: 'sinus', osborn: true, qtLong: 0.06 } },
    { type: 'bio', titre: 'Bilan sanguin', lignes: [['CPK', '4 500', 'UI/L', '< 200'], ['Créatinine', '140', 'µmol/L', '50-100'], ['Glycémie', '4,2', 'mmol/L', '4,1-6,1']] },
  ] },
  'cardio-14': { candidat: [
    { type: 'ecg', ecg: { fc: 38, fcP: 80, rythme: 'bav3', qrsLarge: true } },
    { type: 'bio', titre: 'Ionogramme', lignes: [['Potassium', '4,6', 'mmol/L', '3,5-5,0']] },
    { type: 'ordo', titre: 'Traitement habituel', lignes: ['Bisoprolol 2,5 mg : 1 cp le matin', 'Ramipril 5 mg : 1 cp le matin'] },
  ] },
  'cardio-15': { candidat: [{ type: 'ecg', ecg: { fc: 190, rythme: 'tsv' } }] },
  'hge-16': { candidat: [
    { type: 'texte', titre: 'À l\'arrivée', lignes: ['PA 95/60 mmHg, FC 118/min, SpO2 97 %, Glasgow 15'] },
    { type: 'cr', titre: 'Échographie FAST', lignes: ['Épanchement liquidien dans l\'espace spléno-rénal (loge de Koller).', 'Pas d\'épanchement péricardique.'] },
    { type: 'bio', titre: 'Hémoglobine', lignes: [['Hémoglobine', '11,2', 'g/dL', '13-17']] },
  ] },
  'hge-17': { candidat: [{ type: 'cr', titre: 'Compte rendu d\'anatomopathologie : colectomie sigmoïdienne', lignes: ['Sigmoïdite diverticulaire chronique avec abcès péricolique organisé et fibrose.', 'Absence de lésion tumorale. Marges saines. 12 ganglions réactionnels, non tumoraux.'] }] },
  'gyneco-19': { candidat: [{ type: 'cr', titre: 'Compte rendu d\'anatomopathologie : microbiopsie du sein droit', lignes: ['Carcinome infiltrant de type non spécifique, grade 2.', 'Récepteurs aux œstrogènes 90 %, à la progestérone 60 %. HER2 score 0. Ki67 15 %.'] }] },
  'infectio-12': { candidat: [
    { type: 'atb', germe: 'Escherichia coli (hémocultures)', lignes: [['Amoxicilline', 'R'], ['Amoxicilline + acide clavulanique', 'R'], ['Céfotaxime', 'R'], ['Ceftriaxone', 'R'], ['Pipéracilline + tazobactam', 'S'], ['Témocilline', 'S'], ['Imipénème', 'S'], ['Amikacine', 'S'], ['Ciprofloxacine', 'R'], ['Cotrimoxazole', 'S']] },
    { type: 'texte', titre: 'Traitement en cours', lignes: ['Ceftriaxone depuis 48 h, fièvre persistante'] },
  ] },
  'uro-11': { candidat: [
    { type: 'bio', titre: 'ECBU', lignes: [['Leucocytes', '5', '/mm3', '< 10'], ['Hématies', '< 10', '/mm3', '< 10'], ['Escherichia coli', '10^5', 'UFC/mL', '']] },
    { type: 'atb', germe: 'Escherichia coli', lignes: [['Amoxicilline', 'S'], ['Céfixime', 'S'], ['Nitrofurantoïne', 'S'], ['Fosfomycine', 'S'], ['Cotrimoxazole', 'S']] },
  ] },
  'nephro-11': { candidat: [
    { type: 'bio', titre: 'Bilan rénal', note: 'Sédiment : hématurie 500 000/mL avec hématies déformées et cylindres hématiques. PA 165/100 mmHg.', lignes: [['Créatinine (90 il y a 1 an)', '160', 'µmol/L', '60-110'], ['Protéinurie / créatininurie', '1,8', 'g/g', '< 0,3'], ['C3', '0,45', 'g/L', '0,9-1,8'], ['C4', '0,25', 'g/L', '0,1-0,4']] },
  ] },
  'hge-18': { candidat: [{ type: 'bio', titre: 'Bilan hépatique', lignes: [['Phosphatases alcalines', '390', 'UI/L', '40-130'], ['GGT', '275', 'UI/L', '< 55'], ['ASAT', '58', 'UI/L', '< 40'], ['ALAT', '60', 'UI/L', '< 40'], ['Bilirubine totale', '12', 'µmol/L', '< 17'], ['TP', '95', '%', '70-100'], ['Albumine', '41', 'g/L', '35-50']] }] },
  'cardio-16': { candidat: [
    { type: 'bio', titre: 'Biochimie', lignes: [['Troponine hs à H0', '85', 'ng/L', '< 14'], ['Troponine hs à H3', '92', 'ng/L', '< 14'], ['Créatinine', '180', 'µmol/L', '60-110']] },
    { type: 'ecg', ecg: { fc: 115, rythme: 'sinus' }, sous: 'Pas de différence avec un ECG ancien' },
    { type: 'texte', titre: 'Constantes', lignes: ['PA 95/55 mmHg, température 39,2 °C'] },
  ] },
  'hemato-13': { candidat: [{ type: 'bio', titre: 'Bilan sanguin', lignes: [['Ferritine', '820', 'µg/L', '30-300'], ['Coefficient de saturation de la transferrine', '32', '%', '20-45'], ['CRP', '3', 'mg/L', '< 5'], ['ASAT', '45', 'UI/L', '< 40'], ['ALAT', '68', 'UI/L', '< 40'], ['GGT', '120', 'UI/L', '< 55'], ['Glycémie à jeun', '1,18', 'g/L', '0,70-1,10'], ['Triglycérides', '2,4', 'g/L', '< 1,50']] }] },
  'hemato-14': { candidat: [{ type: 'bio', titre: 'Bilan sanguin', note: 'Électrophorèse des protéines : pic monoclonal de 28 g/L en zone des gammaglobulines.', lignes: [['Protides', '92', 'g/L', '60-80'], ['Hémoglobine', '10,1', 'g/dL', '12-16'], ['Calcémie', '2,75', 'mmol/L', '2,20-2,60'], ['Créatinine', '140', 'µmol/L', '50-100']] }] },
  'nephro-12': { candidat: [{ type: 'bio', titre: 'Bilan', note: 'Bandelette urinaire : protéines +++, sang négatif. PA normale.', lignes: [['Protides', '42', 'g/L', '60-80'], ['Albumine', '15', 'g/L', '35-50'], ['Protéinurie / créatininurie', '8', 'g/g', '< 0,2'], ['Créatinine', '35', 'µmol/L', '25-55']] }] },
  'hemato-15': { candidat: [
    NFS([['Hémoglobine', '8,9', 'g/dL', '12-16'], ['VGM', '104', 'fL', '80-100'], ['Réticulocytes', '25', 'G/L', '50-100'], ['Plaquettes', '62', 'G/L', '150-400'], ['Polynucléaires neutrophiles', '1,4', 'G/L', '1,5-7'], ['Vitamine B12 et folates', 'normaux', '', '']]),
    { type: 'cr', titre: 'Myélogramme', lignes: ['Moelle riche. Dysmyélopoïèse touchant les 3 lignées.', 'Blastes : 7 %.'] },
  ] },
  'hemato-16': { candidat: [
    NFS([['Hémoglobine', '7,8', 'g/dL', '12-16'], ['Réticulocytes', '220', 'G/L', '50-100'], ['Plaquettes', '18', 'G/L', '150-400'], ['Schizocytes (frottis)', '4', '%', '< 1']]),
    { type: 'bio', titre: 'Biochimie', note: 'Test de Coombs direct : négatif.', lignes: [['LDH', '1 850', 'UI/L', '< 250'], ['Haptoglobine', '< 0,1', 'g/L', '0,3-2'], ['Bilirubine libre', '48', 'µmol/L', '< 12'], ['Créatinine', '110', 'µmol/L', '50-100']] },
    { type: 'texte', titre: 'Observation', lignes: ['Confusion fluctuante'] },
  ] },
  'hemato-17': { candidat: [
    NFS([['Hémoglobine', '9,2', 'g/dL', '12-16'], ['VGM', '71', 'fL', '80-100'], ['Plaquettes', '420', 'G/L', '150-400']], 'NFS A : femme de 42 ans, règles abondantes'),
    NFS([['Hémoglobine', '11', 'g/dL', '13-17'], ['VGM', '90', 'fL', '80-100'], ['Lymphocytes', '18', 'G/L', '1-4'], ['Plaquettes', '210', 'G/L', '150-400']], 'NFS B : homme de 76 ans'),
    NFS([['Leucocytes', '2,1', 'G/L', '4-10'], ['Polynucléaires neutrophiles', '0,4', 'G/L', '1,5-7'], ['Hémoglobine', '14,5', 'g/dL', '13-17'], ['Plaquettes', '230', 'G/L', '150-400']], 'NFS C : homme de 30 ans avec fièvre'),
  ] },
  'hge-19': { candidat: [{ type: 'cr', titre: 'Échographie abdominale', lignes: ['Vésicule lithiasique, à paroi fine.', 'Nodule hépatique de 2 cm du segment VI, homogène, bien limité, hyperéchogène. Foie de structure normale par ailleurs.'] }] },
  'neuro-15': { candidat: [{ type: 'cr', titre: 'IRM cérébrale et des nerfs optiques', lignes: ['Multiples hypersignaux T2/FLAIR de la substance blanche, périventriculaires et juxtacorticaux, ovoïdes, perpendiculaires aux ventricules.', 'Une lésion prend le contraste après injection de gadolinium.', 'Hypersignal du nerf optique droit.'] }] },
  'sante-pub-12': { candidat: [{ type: 'bio', titre: 'Bilan', note: 'Pas d\'allergie connue. Test de grossesse : négatif.', lignes: [['Créatinine', '95', 'µmol/L', '50-100'], ['CRP', '180', 'mg/L', '< 5']] }] },
  'infectio-14': { candidat: [
    { type: 'bio', titre: 'Sérologie hépatite B du patient', lignes: [['Ag HBs', 'négatif', '', ''], ['Anticorps anti-HBc', 'négatif', '', ''], ['Anticorps anti-HBs', '4', 'UI/L', '']] },
    { type: 'bio', titre: 'Profil 2 (pour discussion)', lignes: [['Ag HBs', 'négatif', '', ''], ['Anticorps anti-HBc', 'positif', '', ''], ['Anticorps anti-HBs', '120', 'UI/L', '']] },
    { type: 'bio', titre: 'Profil 3 (pour discussion)', lignes: [['Ag HBs', 'positif', '', ''], ['Anticorps anti-HBc', 'positif', '', ''], ['Anticorps anti-HBs', 'négatif', '', '']] },
  ] },
  'geria-14': { candidat: [
    { type: 'ordo', titre: 'Ordonnances en cours', lignes: ['Ramipril', 'Amlodipine', 'Furosémide', 'Bisoprolol', 'Apixaban', 'Atorvastatine', 'Metformine', 'Gliclazide', 'Oméprazole (depuis 6 ans)', 'Zolpidem', 'Oxybutynine', 'Paracétamol'] },
    { type: 'bio', titre: 'Derniers résultats', note: 'PA couché 112/60 mmHg, debout 95/55 mmHg.', lignes: [['HbA1c', '6,1', '%', ''], ['DFG (CKD-EPI)', '38', 'mL/min/1,73 m²', '> 60']] },
  ] },
  'cardio-17': { candidat: [
    { type: 'ordo', titre: 'Traitement actuel', lignes: ['Aspirine 75 mg', 'Ticagrélor 90 mg × 2', 'Atorvastatine 80 mg', 'Bisoprolol', 'Ramipril'] },
    { type: 'bio', titre: 'Bilan à 6 mois', lignes: [['LDL-cholestérol', '0,9', 'g/L', 'objectif < 0,55'], ['HbA1c', '5,8', '%', '< 6'], ['Créatinine', '84', 'µmol/L', '60-110']] },
  ] },
  'pneumo-16': { candidat: [
    { type: 'bio', titre: 'Dernières EFR', lignes: [['VEMS / CVF', '0,58', '', '> 0,70'], ['VEMS', '52', '% de la théorique', '> 80']] },
    { type: 'ordo', titre: 'Traitement actuel', lignes: ['Bronchodilatateur anticholinergique de longue durée d\'action (LAMA) : 1 inhalation par jour'] },
  ] },
  'cardio-18': { candidat: [
    { type: 'ordo', titre: 'Traitement actuel', lignes: ['Sacubitril-valsartan', 'Bisoprolol', 'Spironolactone', 'Dapagliflozine', 'Furosémide 40 mg'] },
    { type: 'cr', titre: 'Dernière échographie cardiaque', lignes: ['FEVG à 30 %.'] },
  ] },
  'sante-pub-17': { candidat: [
    { type: 'texte', titre: 'Dossier', lignes: ['Antécédents : HTA, dyslipidémie', 'Traitement : amlodipine 5 mg, atorvastatine 20 mg', 'Souffle systolique 3/6 au foyer aortique, irradiant aux carotides', 'Deux malaises à l\'effort en 1 mois, essoufflement en montée'] },
    { type: 'ecg', ecg: { fc: 70, rythme: 'sinus', hvg: true, st: { I: -1, aVL: -1, V5: -1.5, V6: -1.5 } } },
  ] },

  // Stations qui n'avaient pas de document alors qu'il fallait en lire un.
  'endoc-13': { candidat: [{ type: 'bio', titre: 'Bilan aux urgences', lignes: [['Sodium', '128', 'mmol/L', '135-145'], ['Potassium', '4,6', 'mmol/L', '3,5-5,0'], ['Glycémie', '3,6', 'mmol/L', '4,1-6,1'], ['Créatinine', '115', 'µmol/L', '50-100']] }] },
  'hemato-12': { candidat: [NFS([
    ['Leucocytes', '85', 'G/L', '4-10'], ['Polynucléaires neutrophiles', '52', 'G/L', '1,5-7'], ['Polynucléaires basophiles', '3,4', 'G/L', '< 0,1'], ['Myélémie (myélocytes, métamyélocytes)', '18', '%', '0', 'H'],
    ['Hémoglobine', '11,5', 'g/dL', '13-17'], ['Plaquettes', '520', 'G/L', '150-400']])] },
  'gyneco-16': { candidat: [{ type: 'cr', titre: 'Échographie pelvienne (sus-pubienne et endovaginale)', lignes: ['Utérus de taille normale pour l\'âge. Endomètre fin.', 'Masse latéro-utérine droite de 7 cm, avec des parties solides et des cloisons épaisses, vascularisées au doppler.', 'Ovaire gauche normal. Épanchement liquidien péritonéal modéré (ascite).'], conclusion: 'Masse annexielle droite complexe, suspecte, avec ascite.' }] },
  'pedia-13': { candidat: [
    { type: 'courbe', titre: 'Carnet de santé : courbe de taille de Manon', mesures: [[0, 49.5], [1, 73.5], [2, 85.5], [3, 94.5], [4, 99.5], [5, 103], [6, 106], [7, 108.5]], note: 'Courbe de référence simplifiée (moyenne, ± 1 et ± 2 DS). Le poids s\'infléchit aussi depuis 3 ans.' },
  ] },
  'orl-10': { candidat: [{ type: 'audio', titre: 'Audiogramme tonal de M. R.', od: [15, 15, 20, 25, 45, 65, 75], og: [15, 20, 20, 30, 45, 65, 80], note: 'Conduction osseuse superposée à la conduction aérienne.' }] },
  'geria-4': { candidat: [{ type: 'ordo', titre: 'Ordonnances apportées (3 médecins)', lignes: ['Ramipril 5 mg', 'Amlodipine 5 mg', 'Furosémide 40 mg', 'Bisoprolol 2,5 mg', 'Atorvastatine 20 mg', 'Kardégic 75 mg', 'Oméprazole 20 mg (depuis 6 ans)', 'Lorazépam 1 mg le soir', 'Hydroxyzine 25 mg le soir', 'Tramadol 50 mg si douleur', 'Paracétamol 1 g si douleur'] }] },
  'pharmaco-4': { candidat: [
    { type: 'ordo', titre: 'Traitement actuel', lignes: ['Metformine 1 000 mg : 1 cp × 3/j', 'Gliclazide', 'Ramipril', 'Apixaban 5 mg : 1 cp × 2/j (fibrillation atriale)', 'Gabapentine 600 mg : 1 cp × 3/j', 'Ibuprofène « quand le dos fait mal »'] },
    { type: 'bio', titre: 'Dernière prise de sang', note: 'Poids 68 kg.', lignes: [['DFG (CKD-EPI)', '28', 'mL/min/1,73 m²', '> 60'], ['Potassium', '5,4', 'mmol/L', '3,5-5,0'], ['HbA1c', '7,1', '%', '']] },
  ] },
  'hemato-1': { candidat: [NFS([['Hémoglobine', '9,4', 'g/dL', '12-16'], ['VGM', '71', 'fL', '80-100'], ['Plaquettes', '420', 'G/L', '150-400'], ['Ferritine', '6', 'µg/L', '15-150']], 'Prise de sang')] },
  'hemato-2': { candidat: [NFS([['Hémoglobine', '8,9', 'g/dL', '12-16'], ['VGM', '118', 'fL', '80-100'], ['Leucocytes', '3,8', 'G/L', '4-10'], ['Plaquettes', '140', 'G/L', '150-400']])] },
  'hemato-3': { candidat: [NFS([['Hémoglobine', '13,8', 'g/dL', '12-16'], ['Leucocytes', '6,2', 'G/L', '4-10'], ['Plaquettes', '35', 'G/L', '150-400']], 'NFS pour un certificat de sport')] },
  'hemato-7': { candidat: [
    NFS([['Lymphocytes', '18', 'G/L', '1-4'], ['Hémoglobine', '14,1', 'g/dL', '13-17'], ['Plaquettes', '215', 'G/L', '150-400']]),
    { type: 'cr', titre: 'Immunophénotypage des lymphocytes du sang', lignes: ['Population B monoclonale CD5+ CD23+, score de Matutes 5/5.'], conclusion: 'Aspect de leucémie lymphoïde chronique.' },
  ] },
  'hemato-8': { candidat: [{ type: 'bio', titre: 'Bilan d\'entrée', lignes: [['Calcémie', '3,05', 'mmol/L', '2,20-2,60'], ['Créatinine', '160', 'µmol/L', '50-100'], ['Hémoglobine', '9,8', 'g/dL', '12-16'], ['Protides', '92', 'g/L', '60-80']] }] },
  'hemato-9': { candidat: [{ type: 'bio', titre: 'Bilan préopératoire', lignes: [['TCA (rapport patient / témoin)', '1,8', '', '< 1,2'], ['TP', '96', '%', '70-100'], ['Plaquettes', '245', 'G/L', '150-400']] }] },
  'endoc-3': { candidat: [{ type: 'bio', titre: 'Prise de sang', lignes: [['Glycémie à jeun (1er dosage)', '1,45', 'g/L', '0,70-1,10'], ['Glycémie à jeun (2e dosage)', '1,45', 'g/L', '0,70-1,10'], ['HbA1c', '7,6', '%', '< 6']] }] },
  'psy-8': { candidat: [{ type: 'bio', titre: 'Résultats', lignes: [['GGT', '210', 'UI/L', '< 55'], ['VGM', '102', 'fL', '80-100']] }] },
  'interne-8': { candidat: [NFS([['Leucocytes', '9,6', 'G/L', '4-10'], ['Polynucléaires éosinophiles', '1,8', 'G/L', '< 0,5'], ['Hémoglobine', '14,6', 'g/dL', '13-17'], ['Plaquettes', '260', 'G/L', '150-400']])] },
  'pneumo-9': { candidat: [{ type: 'cr', titre: 'Scanner thoracique', lignes: ['Nodule pulmonaire solide de 18 mm du lobe supérieur droit, à contours spiculés.', 'Pas d\'adénopathie médiastinale. Pas d\'épanchement.'], conclusion: 'Nodule spiculé du lobe supérieur droit, suspect.' }] },
  'endoc-16': { candidat: [{ type: 'cr', titre: 'Angioscanner des troncs supra-aortiques', lignes: ['Pas de sténose carotidienne significative.', 'Découverte fortuite d\'un nodule thyroïdien droit de 18 mm.'] }] },
  'rhumato-12': { candidat: [{ type: 'cr', titre: 'Radiographie du rachis dorso-lombaire', lignes: ['Tassement du corps vertébral de L1.', 'Déminéralisation diffuse.'] }] },
  'interne-5': { candidat: [{ type: 'cr', titre: 'Radiographie thoracique de face', lignes: ['Adénopathies hilaires bilatérales et symétriques.', 'Pas d\'atteinte du parenchyme pulmonaire visible.'] }] },
  'nephro-8': { candidat: [
    { type: 'cr', titre: 'Échographie rénale', lignes: ['Reins augmentés de taille (14 cm à droite, 13,5 cm à gauche).', 'Nombreux kystes dans les deux reins.'] },
    { type: 'bio', titre: 'Bilan', lignes: [['Créatinine', '72', 'µmol/L', '45-90']] },
  ] },
  'cardio-9': { candidat: [{ type: 'cr', titre: 'Écho-doppler veineux des membres inférieurs', lignes: ['Thrombose veineuse profonde des veines du mollet droit (veines fibulaires).', 'Veines poplitées et fémorales perméables. Membre gauche normal.'] }] },

  // Documents remis par l'examinateur si le candidat les demande.
  'nephro-1': { examinateur: [{ type: 'ecg', titre: 'ECG fait à votre demande', ecg: { fc: 50, rythme: 'sinus', hyperK: true } }] },
  'cardio-5': { examinateur: [{ type: 'ecg', ecg: { fc: 66, rythme: 'sinus', hvg: true, st: { I: -1, aVL: -1, V5: -1.5, V6: -1.5 } } }] },
  'psy-3': { examinateur: [{ type: 'ecg', ecg: { fc: 96, rythme: 'sinus' } }] },
  'mpr-7': { examinateur: [{ type: 'ecg', titre: 'ECG de repos', ecg: { fc: 58, rythme: 'sinus' } }] },
  'sante-pub-8': { examinateur: [{ type: 'ecg', titre: 'ECG de repos', ecg: { fc: 62, rythme: 'sinus' } }] },
  'nephro-7': { examinateur: [{ type: 'bio', titre: 'Bandelette urinaire', lignes: [['Sang', '+++', '', 'négatif'], ['Protéines', '++', '', 'négatif'], ['Leucocytes', 'négatif', '', 'négatif'], ['Nitrites', 'négatif', '', 'négatif']] }] },
  'uro-8': { examinateur: [{ type: 'bio', titre: 'Bandelette urinaire', lignes: [['Leucocytes', '++', '', 'négatif'], ['Nitrites', '+', '', 'négatif'], ['Sang', 'traces', '', 'négatif'], ['Protéines', 'négatif', '', 'négatif']] }] },
};
