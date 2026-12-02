// Scores médicaux : fiches récap avec calcul en direct (onglet Stages › Scores).
// Chaque critère est une case à cocher (points si cochée) ou un choix
// (options [libellé, points]). L'interprétation est une liste de paliers
// [minimum, niveau, texte] lus du plus haut au plus bas, ou une fonction.
// Contenu de révision : à vérifier avec le référentiel du collège.

const c = (id, libelle, points = 1, aide = '') => ({ id, type: 'case', libelle, points, aide });
const ch = (id, libelle, options, aide = '') => ({ id, type: 'choix', libelle, options, aide });

export const SPECIALITES_SCORES = ['Cardio-vasculaire', 'Neurologie', 'Infectiologie et pneumologie', 'Hépato-gastro-entérologie', 'Gynécologie et pédiatrie', 'Addictologie'];

export const SCORES = [
  {
    id: 'cha2ds2-vasc',
    nom: 'CHA₂DS₂-VASc',
    specialite: 'Cardio-vasculaire',
    usage: "Risque thrombo-embolique (AVC) dans la fibrillation atriale non valvulaire : faut-il anticoaguler ?",
    criteres: [
      c('c', 'Insuffisance cardiaque (C)', 1, 'Ou dysfonction VG'),
      c('h', 'Hypertension artérielle (H)'),
      ch('age', 'Âge', [['< 65 ans', 0], ['65 à 74 ans (A)', 1], ['≥ 75 ans (A₂)', 2]]),
      c('d', 'Diabète (D)'),
      c('s', 'AVC, AIT ou embolie artérielle (S₂)', 2),
      c('v', 'Maladie vasculaire (V)', 1, 'Infarctus, AOMI, plaque aortique'),
      c('sc', 'Sexe féminin (Sc)'),
    ],
    // Le sexe féminin seul ne compte pas : on lit le score sans lui.
    interpreter(total, r) {
      const s = total - (r.sc ? 1 : 0);
      if (s >= 2) return ['grave', 'Anticoagulation orale recommandée (AOD en 1re intention).'];
      if (s === 1) return ['moyen', "Anticoagulation orale à envisager, selon le risque hémorragique et l'avis du patient."];
      return ['ok', "Pas d'anticoagulation."];
    },
    retenir: [
      'Seuils : homme ≥ 2 ou femme ≥ 3 → anticoaguler ; homme 1 ou femme 2 → à discuter ; homme 0 ou femme 1 → rien.',
      "Ne s'applique pas à la FA valvulaire (rétrécissement mitral serré, valve mécanique) : AVK d'emblée.",
      "Les recommandations ESC 2024 retirent le critère « sexe » (score CHA₂DS₂-VA) : mêmes seuils sans ce point.",
      "Toujours évaluer le risque hémorragique en parallèle (HAS-BLED).",
    ],
  },
  {
    id: 'qtc',
    nom: 'QT corrigé (QTc)',
    specialite: 'Cardio-vasculaire',
    usage: "Corriger le QT mesuré sur l'ECG selon la fréquence cardiaque (Bazett, Fridericia, Framingham, Hodges).",
    calcul: 'qtc',
    retenir: [
      'Mesurer le QT du début du QRS à la fin de l’onde T, en D2 ou V5, sur le plus long des cycles réguliers (méthode de la tangente).',
      'Normal : QTc < 450 ms chez l’homme, < 470 ms chez la femme. QTc ≥ 500 ms (ou + 60 ms sous traitement) = risque de torsades de pointes.',
      'Bazett surcorrige quand la FC est rapide et sous-corrige quand elle est lente : au-delà de 90 /min ou sous 60 /min, préférer Fridericia.',
      'QT long acquis : hypokaliémie, hypomagnésémie, hypocalcémie, médicaments (antiarythmiques, macrolides, fluoroquinolones, antipsychotiques, méthadone, ondansétron…), bradycardie.',
      'Torsades de pointes : sulfate de magnésium IV, correction de la kaliémie, arrêt des médicaments en cause, accélérer la FC si besoin.',
      'QTc < 340 ms : QT court, faire rechercher un syndrome du QT court (avis cardiologique).',
    ],
  },
  {
    id: 'has-bled',
    nom: 'HAS-BLED',
    specialite: 'Cardio-vasculaire',
    usage: "Risque hémorragique sous anticoagulant dans la fibrillation atriale.",
    criteres: [
      c('h', 'HTA non contrôlée (PAS > 160 mmHg)'),
      c('ar', 'Insuffisance rénale (dialyse, greffe, créatinine > 200 µmol/L)'),
      c('af', 'Insuffisance hépatique (cirrhose, bilirubine > 2 N, transaminases > 3 N)'),
      c('s', "Antécédent d'AVC"),
      c('b', 'Antécédent de saignement ou prédisposition (anémie…)'),
      c('l', 'INR instable (sous AVK)'),
      c('e', 'Âge > 65 ans'),
      c('d1', 'Médicaments favorisants (antiplaquettaires, AINS)'),
      c('d2', "Alcool (≥ 8 verres par semaine)"),
    ],
    paliers: [
      [3, 'grave', 'Risque hémorragique élevé : corriger les facteurs modifiables et surveiller de près.'],
      [0, 'ok', 'Risque hémorragique faible à modéré.'],
    ],
    retenir: [
      "Un score élevé ne contre-indique pas l'anticoagulation : il oblige à corriger ce qui peut l'être (TA, AINS, alcool, INR).",
    ],
  },
  {
    id: 'wells-ep',
    nom: 'Wells (embolie pulmonaire)',
    specialite: 'Cardio-vasculaire',
    usage: "Probabilité clinique d'embolie pulmonaire, avant les examens.",
    criteres: [
      c('tvp', 'Signes cliniques de TVP', 3),
      c('diag', "Diagnostic alternatif moins probable que l'EP", 3),
      c('fc', 'Fréquence cardiaque > 100 /min', 1.5),
      c('immo', 'Immobilisation ≥ 3 jours ou chirurgie < 4 semaines', 1.5),
      c('atcd', "Antécédent de TVP ou d'EP", 1.5),
      c('hemo', 'Hémoptysie', 1),
      c('k', 'Cancer actif (traité ou palliatif < 6 mois)', 1),
    ],
    paliers: [
      [6.5, 'grave', 'Probabilité forte (> 6) : angioscanner thoracique d’emblée, pas de D-dimères.'],
      [2, 'moyen', 'Probabilité intermédiaire (2 à 6) : D-dimères, puis angioscanner s’ils sont positifs.'],
      [0, 'ok', 'Probabilité faible (< 2) : règle PERC, puis D-dimères si besoin.'],
    ],
    retenir: [
      "D-dimères : seuil ajusté à l'âge après 50 ans (âge × 10 µg/L).",
      'Patient instable (choc) : échographie cardiaque au lit, sans attendre le scanner.',
    ],
  },
  {
    id: 'geneve',
    nom: 'Genève révisé',
    specialite: 'Cardio-vasculaire',
    usage: "Probabilité clinique d'embolie pulmonaire (score sans critère subjectif).",
    criteres: [
      c('age', 'Âge > 65 ans', 1),
      c('atcd', "Antécédent de TVP ou d'EP", 3),
      c('chir', 'Chirurgie ou fracture < 1 mois', 2),
      c('k', 'Cancer actif (ou guéri < 1 an)', 2),
      c('douleur', "Douleur unilatérale d'un membre inférieur", 3),
      c('hemo', 'Hémoptysie', 2),
      ch('fc', 'Fréquence cardiaque', [['< 75 /min', 0], ['75 à 94 /min', 3], ['≥ 95 /min', 5]]),
      c('palp', 'Douleur à la palpation veineuse et œdème unilatéral du membre inférieur', 4),
    ],
    paliers: [
      [11, 'grave', 'Probabilité forte (≥ 11) : angioscanner d’emblée.'],
      [4, 'moyen', 'Probabilité intermédiaire (4 à 10) : D-dimères.'],
      [0, 'ok', 'Probabilité faible (0 à 3) : D-dimères (ou règle PERC).'],
    ],
    retenir: ['Même conduite que le score de Wells : on choisit l’un ou l’autre.'],
  },
  {
    id: 'perc',
    nom: 'Règle PERC',
    specialite: 'Cardio-vasculaire',
    usage: "Exclure une embolie pulmonaire sans D-dimères, quand la probabilité clinique est faible.",
    criteres: [
      c('age', 'Âge ≥ 50 ans'),
      c('fc', 'Fréquence cardiaque ≥ 100 /min'),
      c('sat', 'SpO₂ < 95 % en air ambiant'),
      c('hemo', 'Hémoptysie'),
      c('oestro', 'Prise d’œstrogènes'),
      c('atcd', "Antécédent de TVP ou d'EP"),
      c('oedeme', 'Œdème unilatéral d’un membre inférieur'),
      c('chir', 'Chirurgie ou traumatisme < 4 semaines (avec anesthésie générale)'),
    ],
    paliers: [
      [1, 'moyen', 'Règle positive : doser les D-dimères.'],
      [0, 'ok', 'Aucun critère : si la probabilité clinique est faible, l’EP est exclue sans D-dimères.'],
    ],
    retenir: ['Ne s’utilise que si la probabilité clinique est faible (Wells ou Genève).'],
  },
  {
    id: 'wells-tvp',
    nom: 'Wells (thrombose veineuse profonde)',
    specialite: 'Cardio-vasculaire',
    usage: 'Probabilité clinique de TVP des membres inférieurs.',
    criteres: [
      c('k', 'Cancer actif'),
      c('paral', 'Paralysie, parésie ou plâtre récent d’un membre inférieur'),
      c('alite', 'Alitement > 3 jours ou chirurgie majeure < 12 semaines'),
      c('trajet', 'Douleur sur un trajet veineux profond'),
      c('oedeme', 'Œdème de tout le membre inférieur'),
      c('mollet', 'Mollet augmenté de > 3 cm par rapport à l’autre'),
      c('godet', 'Œdème prenant le godet (du côté symptomatique)'),
      c('collat', 'Veines superficielles collatérales (non variqueuses)'),
      c('atcd', 'Antécédent de TVP'),
      c('alt', 'Diagnostic alternatif au moins aussi probable', -2),
    ],
    paliers: [
      [3, 'grave', 'Probabilité forte (≥ 3) : écho-doppler veineux d’emblée.'],
      [1, 'moyen', 'Probabilité intermédiaire (1 à 2) : D-dimères, écho-doppler s’ils sont positifs.'],
      [-99, 'ok', 'Probabilité faible (≤ 0) : D-dimères, écho-doppler s’ils sont positifs.'],
    ],
    retenir: ['D-dimères négatifs + probabilité non forte : TVP exclue.'],
  },
  {
    id: 'glasgow',
    nom: 'Glasgow (GCS)',
    specialite: 'Neurologie',
    usage: 'Profondeur d’un trouble de la conscience (de 3 à 15).',
    criteres: [
      ch('y', 'Ouverture des yeux (Y)', [['Spontanée', 4], ['À la demande (au bruit)', 3], ['À la douleur', 2], ['Aucune', 1]]),
      ch('v', 'Réponse verbale (V)', [['Orientée', 5], ['Confuse', 4], ['Mots inappropriés', 3], ['Sons incompréhensibles', 2], ['Aucune', 1]]),
      ch('m', 'Réponse motrice (M)', [['Obéit aux ordres', 6], ['Orientée à la douleur (localise)', 5], ['Évitement (retrait)', 4], ['Flexion stéréotypée (décortication)', 3], ['Extension stéréotypée (décérébration)', 2], ['Aucune', 1]]),
    ],
    paliers: [
      [15, 'ok', 'Conscience normale.'],
      [13, 'ok', 'Atteinte légère (13 à 14).'],
      [9, 'moyen', 'Atteinte modérée (9 à 12).'],
      [3, 'grave', 'Coma grave (≤ 8) : protéger les voies aériennes (intubation).'],
    ],
    retenir: [
      'Noter le détail : « Y3 V4 M6 = 13 ».',
      'Réponse motrice : on retient la meilleure réponse.',
      'Chez le traumatisé crânien, toute baisse de 2 points ou plus impose de réévaluer (scanner).',
    ],
  },
  {
    id: 'abcd2',
    nom: 'ABCD²',
    specialite: 'Neurologie',
    usage: "Risque d'AVC dans les jours qui suivent un AIT.",
    criteres: [
      c('a', 'Âge ≥ 60 ans (A)'),
      c('b', 'Pression artérielle ≥ 140/90 mmHg (B)'),
      ch('clin', 'Clinique (C)', [['Autre symptôme', 0], ['Trouble de la parole sans déficit moteur', 1], ['Déficit moteur unilatéral', 2]]),
      ch('duree', 'Durée des symptômes (D)', [['< 10 minutes', 0], ['10 à 59 minutes', 1], ['≥ 60 minutes', 2]]),
      c('diab', 'Diabète (D)'),
    ],
    paliers: [
      [6, 'grave', 'Risque élevé (6 à 7).'],
      [4, 'moyen', 'Risque modéré (4 à 5).'],
      [0, 'ok', 'Risque faible (0 à 3).'],
    ],
    retenir: [
      "Un AIT est une urgence quel que soit le score : bilan (IRM, écho-doppler des troncs supra-aortiques, ECG) dans les 24 heures, idéalement en clinique AIT.",
    ],
  },
  {
    id: 'crb-65',
    nom: 'CRB-65',
    specialite: 'Infectiologie et pneumologie',
    usage: 'Gravité d’une pneumonie aiguë communautaire : ambulatoire ou hôpital ?',
    criteres: [
      c('c', 'Confusion (C)'),
      c('r', 'Fréquence respiratoire ≥ 30 /min (R)'),
      c('b', 'PAS < 90 mmHg ou PAD ≤ 60 mmHg (B)'),
      c('age', 'Âge ≥ 65 ans (65)', 1, 'Âge physiologique plutôt que civil'),
    ],
    paliers: [
      [1, 'moyen', 'Au moins 1 critère : évaluation à l’hôpital.'],
      [0, 'ok', 'Aucun critère : traitement ambulatoire possible (en l’absence d’autre critère de gravité ou de facteur de risque).'],
    ],
    retenir: [
      'Signes de gravité (hospitaliser d’emblée) : SpO₂ < 90 %, FC > 120, troubles de conscience, sepsis, extension radiologique…',
      'CURB-65 : même score avec l’urée > 7 mmol/L en plus (utilisé à l’hôpital).',
    ],
  },
  {
    id: 'qsofa',
    nom: 'qSOFA',
    specialite: 'Infectiologie et pneumologie',
    usage: 'Repérer au lit du malade un patient infecté à risque de sepsis grave.',
    criteres: [c('fr', 'Fréquence respiratoire ≥ 22 /min'), c('pas', 'PAS ≤ 100 mmHg'), c('conf', 'Altération de la conscience (Glasgow < 15)')],
    paliers: [
      [2, 'grave', 'qSOFA ≥ 2 : suspicion de sepsis, rechercher des défaillances d’organe (SOFA, lactates) et traiter vite.'],
      [0, 'ok', 'qSOFA < 2 : n’élimine pas un sepsis, réévaluer.'],
    ],
    retenir: [
      'Sepsis = infection + défaillance d’organe (SOFA ≥ 2).',
      'Choc septique = vasopresseurs pour PAM ≥ 65 mmHg et lactates > 2 mmol/L malgré un remplissage adapté.',
    ],
  },
  {
    id: 'mcisaac',
    nom: 'Mac Isaac',
    specialite: 'Infectiologie et pneumologie',
    usage: "Angine de l'adulte (≥ 15 ans) : faire un test rapide (TDR) au streptocoque ?",
    criteres: [
      c('t', 'Température > 38 °C'),
      c('toux', 'Absence de toux'),
      c('adp', 'Adénopathies cervicales sensibles'),
      c('amyg', 'Atteinte amygdalienne (volume augmenté ou exsudat)'),
      ch('age', 'Âge', [['15 à 44 ans', 0], ['≥ 45 ans', -1]]),
    ],
    paliers: [
      [2, 'moyen', 'Score ≥ 2 : TDR ; antibiotique seulement si le TDR est positif.'],
      [-99, 'ok', 'Score < 2 : pas de TDR, pas d’antibiotique (traitement symptomatique).'],
    ],
    retenir: ['Chez l’enfant de 3 ans et plus : TDR systématique (score non utilisé). Avant 3 ans : pas de TDR (angine virale).'],
  },
  {
    id: 'child-pugh',
    nom: 'Child-Pugh',
    specialite: 'Hépato-gastro-entérologie',
    usage: 'Gravité de la cirrhose (classes A, B, C).',
    criteres: [
      ch('bili', 'Bilirubine totale', [['< 35 µmol/L', 1], ['35 à 50 µmol/L', 2], ['> 50 µmol/L', 3]]),
      ch('alb', 'Albumine', [['> 35 g/L', 1], ['28 à 35 g/L', 2], ['< 28 g/L', 3]]),
      ch('tp', 'Taux de prothrombine', [['> 50 %', 1], ['40 à 50 %', 2], ['< 40 %', 3]]),
      ch('ascite', 'Ascite', [['Absente', 1], ['Minime ou contrôlée', 2], ['Abondante ou réfractaire', 3]]),
      ch('ence', 'Encéphalopathie hépatique', [['Absente', 1], ['Confusion (grade 1 à 2)', 2], ['Coma (grade 3 à 4)', 3]]),
    ],
    paliers: [
      [10, 'grave', 'Classe C (10 à 15) : cirrhose grave, discuter la transplantation.'],
      [7, 'moyen', 'Classe B (7 à 9).'],
      [5, 'ok', 'Classe A (5 à 6).'],
    ],
    retenir: ['Le score MELD (bilirubine, INR, créatinine) sert à prioriser la greffe hépatique.'],
  },
  {
    id: 'grossesse',
    nom: 'Calendrier de grossesse',
    specialite: 'Gynécologie et pédiatrie',
    usage: 'Âge gestationnel (SA), date de début de grossesse, terme prévu et dates clés du suivi, à partir des dernières règles ou de la datation échographique.',
    calcul: 'grossesse',
    retenir: [
      'En France, on compte en semaines d’aménorrhée (SA) depuis le 1er jour des dernières règles : SA = semaines de grossesse + 2.',
      'Le terme est fixé à 41 SA (9 mois après le début de grossesse). La datation se fait à l’échographie du 1er trimestre (longueur cranio-caudale) : elle remplace la date des règles.',
      'Cycle de plus ou moins 28 jours : l’ovulation, donc le début de grossesse, est décalée d’autant.',
      'À terme de 37 SA à 41 SA + 6 j. Prématurité avant 37 SA ; terme dépassé à partir de 41 SA (surveillance rapprochée, déclenchement entre 41 et 42 SA).',
      'Patiente Rhésus négatif : RAI et prévention anti-D à 28 SA, et après tout saignement ou traumatisme.',
    ],
  },
  {
    id: 'apgar',
    nom: 'Apgar',
    specialite: 'Gynécologie et pédiatrie',
    usage: 'Adaptation du nouveau-né à la vie extra-utérine, à 1, 5 et 10 minutes.',
    criteres: [
      ch('fc', 'Fréquence cardiaque', [['Absente', 0], ['< 100 /min', 1], ['≥ 100 /min', 2]]),
      ch('resp', 'Respiration', [['Absente', 0], ['Lente, irrégulière', 1], ['Efficace, cri vigoureux', 2]]),
      ch('tonus', 'Tonus', [['Flasque', 0], ['Légère flexion des membres', 1], ['Bonne flexion, mouvements actifs', 2]]),
      ch('reac', 'Réactivité à la stimulation', [['Nulle', 0], ['Grimace', 1], ['Cri, toux, éternuement', 2]]),
      ch('coul', 'Coloration', [['Globalement bleue ou pâle', 0], ['Corps rose, extrémités bleues', 1], ['Entièrement rose', 2]]),
    ],
    paliers: [
      [7, 'ok', 'Adaptation normale (7 à 10).'],
      [4, 'moyen', 'Détresse modérée (4 à 6) : désobstruction, stimulation, ventilation.'],
      [0, 'grave', 'Détresse grave (0 à 3) : réanimation néonatale.'],
    ],
    retenir: ['Le score à 5 minutes a plus de valeur pronostique que celui à 1 minute.'],
  },
  {
    id: 'silverman',
    nom: 'Silverman',
    specialite: 'Gynécologie et pédiatrie',
    usage: 'Signes de lutte respiratoire du nouveau-né (plus le score est haut, plus la détresse est grave).',
    criteres: [
      ch('ailes', 'Battement des ailes du nez', [['Absent', 0], ['Modéré', 1], ['Intense', 2]]),
      ch('bal', 'Balancement thoraco-abdominal', [['Absent (soulèvement synchrone)', 0], ['Thorax immobile', 1], ['Respiration paradoxale', 2]]),
      ch('tirage', 'Tirage intercostal', [['Absent', 0], ['Modéré', 1], ['Intense et sus-sternal', 2]]),
      ch('xiph', 'Entonnoir xiphoïdien', [['Absent', 0], ['Modéré', 1], ['Intense', 2]]),
      ch('geign', 'Geignement expiratoire', [['Absent', 0], ['Audible au stéthoscope', 1], ['Audible à l’oreille', 2]]),
    ],
    paliers: [
      [5, 'grave', 'Détresse respiratoire sévère (≥ 5).'],
      [1, 'moyen', 'Détresse respiratoire modérée.'],
      [0, 'ok', 'Pas de signe de lutte.'],
    ],
    retenir: ['À l’inverse de l’Apgar : 0 est normal.'],
  },
  {
    id: 'bishop',
    nom: 'Bishop',
    specialite: 'Gynécologie et pédiatrie',
    usage: 'Maturité du col avant un déclenchement du travail.',
    criteres: [
      ch('dil', 'Dilatation', [['Fermé', 0], ['1 à 2 cm', 1], ['3 à 4 cm', 2], ['≥ 5 cm', 3]]),
      ch('eff', 'Effacement', [['0 à 30 %', 0], ['40 à 50 %', 1], ['60 à 70 %', 2], ['≥ 80 %', 3]]),
      ch('cons', 'Consistance', [['Ferme', 0], ['Moyenne', 1], ['Molle', 2]]),
      ch('pos', 'Position', [['Postérieure', 0], ['Centrale', 1], ['Antérieure', 2]]),
      ch('haut', 'Hauteur de la présentation', [['Mobile (−3)', 0], ['Amorcée (−2)', 1], ['Fixée (−1 ou 0)', 2], ['Engagée (+1 ou +2)', 3]]),
    ],
    paliers: [
      [6, 'ok', 'Col favorable (≥ 6) : déclenchement par ocytocine et rupture des membranes possible.'],
      [0, 'moyen', 'Col défavorable (< 6) : maturation cervicale d’abord (prostaglandines, ballonnet).'],
    ],
    retenir: [],
  },
  {
    id: 'fagerstrom',
    nom: 'Fagerström (2 questions)',
    specialite: 'Addictologie',
    usage: 'Dépendance physique à la nicotine.',
    criteres: [
      ch('delai', 'Délai entre le réveil et la 1re cigarette', [['≤ 5 minutes', 3], ['6 à 30 minutes', 2], ['31 à 60 minutes', 1], ['> 60 minutes', 0]]),
      ch('nb', 'Cigarettes par jour', [['≤ 10', 0], ['11 à 20', 1], ['21 à 30', 2], ['≥ 31', 3]]),
    ],
    paliers: [
      [4, 'grave', 'Dépendance forte (4 à 6) : substituts nicotiniques à bonne dose.'],
      [2, 'moyen', 'Dépendance modérée (2 à 3).'],
      [0, 'ok', 'Pas de dépendance physique (0 à 1).'],
    ],
    retenir: ['La version complète compte 6 questions (sur 10 points).'],
  },
  {
    id: 'deta',
    nom: 'DETA (CAGE)',
    specialite: 'Addictologie',
    usage: "Repérage d'un mésusage d'alcool.",
    criteres: [
      c('d', 'Avez-vous déjà ressenti le besoin de Diminuer votre consommation ?'),
      c('e', 'Votre Entourage vous a-t-il déjà fait des remarques sur votre consommation ?'),
      c('t', "Avez-vous déjà eu l'impression de boire Trop ?"),
      c('a', "Avez-vous déjà eu besoin d'Alcool le matin pour vous sentir en forme ?"),
    ],
    paliers: [
      [2, 'grave', '2 réponses positives ou plus : mésusage probable, à explorer (consommation, AUDIT).'],
      [0, 'ok', 'Moins de 2 réponses positives.'],
    ],
    retenir: ['L’AUDIT (10 questions) est plus complet ; l’AUDIT-C (3 questions) sert au repérage rapide.'],
  },
];

export const trouverScore = (id) => SCORES.find((s) => s.id === id) || null;

// Total à partir des réponses : { idCritere: true | indexOption }.
export function calculerScore(score, reponses = {}) {
  let total = 0;
  let complet = true;
  for (const cr of score.criteres) {
    const r = reponses[cr.id];
    if (cr.type === 'case') {
      if (r) total += cr.points;
    } else if (Number.isInteger(r) && cr.options[r]) total += cr.options[r][1];
    else complet = false;
  }
  return { total: Math.round(total * 10) / 10, complet };
}

// [niveau ('ok' | 'moyen' | 'grave'), texte]
export function interpreterScore(score, total, reponses = {}) {
  if (score.interpreter) return score.interpreter(total, reponses);
  for (const [min, niveau, texte] of score.paliers) if (total >= min) return [niveau, texte];
  const dernier = score.paliers[score.paliers.length - 1];
  return [dernier[1], dernier[2]];
}

// Bornes du score (pour l'affichage « sur … »).
export function maximumScore(score) {
  if (!score.criteres) return null;
  return score.criteres.reduce((s, cr) => s + (cr.type === 'case' ? Math.max(0, cr.points) : Math.max(...cr.options.map((o) => o[1]))), 0);
}

// ---------------------------------------------------------------------------
// QT corrigé : QT mesuré (ms) + FC (/min) ou RR (ms). RR en secondes dans les
// formules. Renvoie null si une valeur manque ou sort des bornes plausibles.
// ---------------------------------------------------------------------------
export const BORNES_QTC = { qt: [150, 800], fc: [20, 250], rr: [240, 3000] };

const dans = (v, [min, max]) => Number.isFinite(v) && v >= min && v <= max;

export function calculerQTc({ qt, fc, rr } = {}) {
  qt = Number(qt);
  if (!dans(qt, BORNES_QTC.qt)) return null;
  let rrS;
  if (fc != null && fc !== '') {
    fc = Number(fc);
    if (!dans(fc, BORNES_QTC.fc)) return null;
    rrS = 60 / fc;
  } else {
    rr = Number(rr);
    if (!dans(rr, BORNES_QTC.rr)) return null;
    rrS = rr / 1000;
    fc = 60 / rrS;
  }
  const r = Math.round;
  return {
    fc: r(fc),
    rr: r(rrS * 1000),
    bazett: r(qt / Math.sqrt(rrS)),
    fridericia: r(qt / Math.cbrt(rrS)),
    framingham: r(qt + 154 * (1 - rrS)),
    hodges: r(qt + 1.75 * (fc - 60)),
  };
}

// Formule retenue pour l'interprétation : Bazett entre 60 et 90 /min,
// Fridericia en dehors (Bazett y est trop imprécis).
export const formuleRetenue = (res) => (res.fc >= 60 && res.fc <= 90 ? 'bazett' : 'fridericia');

// [niveau, texte] ; sexe 'h' ou 'f' (sans sexe, seuls les extrêmes sont lus).
export function interpreterQTc(qtc, sexe) {
  if (qtc >= 500) return ['grave', 'QTc ≥ 500 ms : risque de torsades de pointes. Scope, ionogramme (K⁺, Mg²⁺, Ca²⁺), arrêt des médicaments qui allongent le QT.'];
  if (qtc < 340) return ['moyen', 'QTc < 340 ms : QT court, à confronter à la clinique (avis cardiologique).'];
  if (sexe !== 'h' && sexe !== 'f') return [null, 'Indiquez le sexe pour interpréter le résultat.'];
  const seuil = sexe === 'h' ? 450 : 470;
  if (qtc >= seuil) return ['moyen', `QT long (≥ ${seuil} ms chez ${sexe === 'h' ? "l'homme" : 'la femme'}) : chercher une cause (ionogramme, médicaments) et surveiller l'ECG.`];
  return ['ok', `QTc normal (< ${seuil} ms chez ${sexe === 'h' ? "l'homme" : 'la femme'}).`];
}

// ---------------------------------------------------------------------------
// Calendrier de grossesse. Dates au format 'AAAA-MM-JJ', calcul en jours UTC.
// Début de grossesse = DDR + 14 j + (cycle − 28) ; ou date donnée par
// l'échographie de datation. Terme (France) = début + 273 j = 41 SA.
// ---------------------------------------------------------------------------
const JOUR = 86400000;
const enJours = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCDate() === +m[3] && d.getUTCMonth() === +m[2] - 1 ? t / JOUR : null;
};
const enIso = (j) => new Date(j * JOUR).toISOString().slice(0, 10);

// Jalons du suivi : [libellé, début en jours d'aménorrhée, fin (ou null)].
export const JALONS_GROSSESSE = [
  ['Échographie du 1er trimestre (datation, clarté nucale) + dépistage combiné de la trisomie 21', 77, 97],
  ['Déclaration de grossesse (avant la fin du 3e mois)', null, 98],
  ['Limite légale de l’IVG', null, 112],
  ['Échographie du 2e trimestre (morphologie)', 140, 175],
  ['Vaccination contre la coqueluche (dTcaP)', 140, 252],
  ['HGPO 75 g si facteurs de risque de diabète gestationnel', 168, 196],
  ['RAI et prévention anti-D si Rhésus négatif (28 SA)', 196, 196],
  ['Échographie du 3e trimestre (croissance, placenta, présentation)', 210, 245],
  ['Prélèvement vaginal (streptocoque B)', 238, 266],
  ['À terme (37 SA)', 259, null],
  ['Terme prévu (41 SA)', 287, 287],
];

export function calculerGrossesse({ ddr, cycle = 28, debut, jour } = {}) {
  let dg;
  if (debut) dg = enJours(debut);
  else {
    const d = enJours(ddr);
    cycle = Number(cycle) || 28;
    if (d == null || cycle < 20 || cycle > 45) return null;
    dg = d + 14 + (cycle - 28);
  }
  const auj = enJours(jour);
  if (dg == null || auj == null) return null;
  const ddrTheo = dg - 14; // DDR « corrigée » (cycle de 28 jours)
  const ja = auj - ddrTheo; // jours d'aménorrhée
  return {
    ddrTheorique: enIso(ddrTheo),
    debut: enIso(dg),
    terme: enIso(dg + 273),
    congeDebut: enIso(dg + 273 - 42), // congé prénatal : 6 semaines avant le terme (1er ou 2e enfant)
    congeFin: enIso(dg + 273 + 70), // congé postnatal : 10 semaines
    joursAmenorrhee: ja,
    sa: ja >= 0 ? { semaines: Math.floor(ja / 7), jours: ja % 7 } : null,
    jalons: JALONS_GROSSESSE.map(([libelle, du, au]) => ({
      libelle,
      du: du == null ? null : enIso(ddrTheo + du),
      au: au == null ? null : enIso(ddrTheo + au),
      etat: au != null && ja > au ? 'passe' : du == null || ja >= du ? 'encours' : 'avenir',
    })),
  };
}

// [niveau, texte] selon les jours d'aménorrhée.
export function interpreterGrossesse(ja) {
  if (ja < 0) return [null, 'La date du jour est avant les dernières règles : vérifiez les dates.'];
  if (ja < 14) return [null, 'Avant l’ovulation théorique : pas encore de grossesse.'];
  if (ja >= 294) return ['grave', 'Au-delà de 42 SA : grossesse prolongée, la naissance doit être organisée.'];
  if (ja >= 287) return ['moyen', 'Terme dépassé (≥ 41 SA) : surveillance rapprochée, déclenchement à discuter avant 42 SA.'];
  if (ja >= 259) return ['ok', 'À terme (37 à 41 SA).'];
  const tri = ja < 105 ? '1er trimestre' : ja < 196 ? '2e trimestre' : '3e trimestre';
  return ['ok', ja < 154 ? tri : `${tri} · prématurité si naissance avant 37 SA.`];
}
