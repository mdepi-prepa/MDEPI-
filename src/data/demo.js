// Mode démo : mêmes fonctions que supabase.js, avec des données fictives
// gardées dans le navigateur. Sert à essayer l'app sans base de données
// (préview, développement). Code de connexion : 123456.
import { peutVoirSeance, peutVoirAnnonce, peutVoirFiche, estAdmin, estEquipe } from '../lib/acces.js';
import { serieDe, noterCopie, imagesUtilisees, renommerImages, qrocACorriger } from '../lib/qcm.js';
import { corrigerQroc, cle } from '../lib/qroc.js';
import { lireReperes, centreZone } from '../lib/zones.js';
import { propositionsDemo, ranger, DECISIONS } from '../lib/qroc-ia.js';
import { QCM_DEMO } from './demo-qcm.js';
import { ZONES_DEMO, IMAGES_DEMO } from './demo-zones.js';
import { calculerSuivi } from '../lib/suivi.js';
import { cleAppareil, empreinteAppareil, libelleAppareil, controleAppareil, MESSAGES_APPAREIL } from '../lib/appareil.js';
import { jourLocal, ajouterJours, planifier, valider, parCle, programmePour } from '../lib/items.js';

const CLE = 'mdepi-demo-v10';
const DEJA_COMMENCE = 'Des étudiants ont déjà commencé cette épreuve : on ne peut plus ajouter ni retirer de question (les corrections restent modifiables).';
export const CODE_DEMO = '123456';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

// Date à J+n, à h:m heure de Paris (approximation UTC+1 en hiver suffisante pour la démo).
function jour(n, h, m = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  d.setUTCHours(h - 1, m, 0, 0);
  return d.toISOString();
}

// Il y a / dans n minutes.
const minutes = (n) => new Date(Date.now() + n * 60000).toISOString();

// Générateur pseudo-aléatoire reproductible (copies fictives de la démo).
function hasard(graine) {
  let x = graine;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}

// Réponses variées des copies fictives (justes, fautes de frappe, fausses).
const REPONSES_QROC_DEMO = {
  DEMO_KFP2_Q1: ['TDM AP injecté', 'scanner abdomino-pelvien injecté', 'Scanner abdominopelvien avec injection', 'TDM abdomino-pelvienne', 'IRM abdominale', 'Échographie abdominale', 'tdm ap injecté', 'Scaner abdomino-pelvien injecté'],
  DEMO_KFP2_Q2: ['Diverticulite', 'diveticulite aigue', 'Sigmoïdite', 'diverticulose', 'Diverticulite sigmoïdienne aiguë', 'Colite', 'diverticulite', 'Diverticulites'],
};

// Avis « de Claude » simulés en démo pour les réponses des copies fictives.
const AVIS_CLAUDE_DEMO = {
  'IRM abdominale': { decision: 'fausse', raison: "L'IRM n'est pas l'examen de première intention attendu : c'est le scanner abdomino-pelvien injecté." },
  'Échographie abdominale': { decision: 'fausse', raison: "L'échographie n'est pas l'examen de première intention attendu ici." },
  'TDM abdomino-pelvienne': { decision: 'partielle', raison: "Bon examen, mais l'injection de produit de contraste n'est pas précisée." },
  'Sigmoïdite': { decision: 'juste', raison: 'Sigmoïdite diverticulaire : même diagnostic que la diverticulite sigmoïdienne.' },
  'diverticulose': { decision: 'fausse', raison: "La diverticulose (présence de diverticules) n'est pas la diverticulite (leur inflammation)." },
  'Colite': { decision: 'fausse', raison: 'Trop vague : ne nomme pas la diverticulite.' },
  'diveticulite aigue': { decision: 'juste', raison: 'Faute de frappe sur « diverticulite » ; « aiguë » ne change pas le sens.' },
};

function donneesInitiales() {
  const gA = 'grp-d2-a';
  const gB = 'grp-d2-b';
  const groupes = [
    { id: gA, promo: 'D2', nom: 'Groupe A' },
    { id: gB, promo: 'D2', nom: 'Groupe B' },
    { id: 'grp-d3-1', promo: 'D3', nom: 'Groupe 1' },
  ];
  const inscrits = [
    { email: 'camille.martin@exemple.fr', prenom: 'Camille', nom: 'Martin', role: 'etudiant', promo: 'D2', groupe_id: gA, actif: true },
    { email: 'leo.bernard@exemple.fr', prenom: 'Léo', nom: 'Bernard', role: 'etudiant', promo: 'D2', groupe_id: gB, actif: true },
    { email: 'ines.roux@exemple.fr', prenom: 'Inès', nom: 'Roux', role: 'etudiant', promo: 'D3', groupe_id: 'grp-d3-1', actif: true },
    ...[['Emma', 'Garcia', gA], ['Lucas', 'Moreau', gA], ['Chloé', 'Fournier', gB], ['Nathan', 'Girard', gB], ['Manon', 'Lambert', gA], ['Théo', 'Bonnet', gB]].map(
      ([prenom, nom, groupe_id]) => ({ email: `${prenom}.${nom}@exemple.fr`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), prenom, nom, role: 'etudiant', promo: 'D2', groupe_id, actif: true })
    ),
    { email: 'hugo.petit@exemple.fr', prenom: 'Hugo', nom: 'Petit', role: 'etudiant', promo: 'D1', groupe_id: null, actif: true },
    { email: 'sarah.leroy@exemple.fr', prenom: 'Sarah', nom: 'Leroy', role: 'etudiant', promo: 'D4', groupe_id: null, actif: true },
    { email: 'dr.durand@exemple.fr', prenom: 'Paul', nom: 'Durand', role: 'enseignant', promo: null, groupe_id: null, actif: true },
    { email: 'equipe@exemple.fr', prenom: 'Julien', nom: 'MDEPi', role: 'admin', promo: null, groupe_id: null, actif: true },
  ];
  const s = (titre, matiere, debut, fin, lieu, extra = {}) => ({
    id: uid(),
    titre,
    matiere,
    debut,
    fin,
    lieu,
    presentiel: lieu !== 'En ligne',
    zoom_url: 'https://zoom.us/j/0000000000',
    epreuve: false,
    annulee: false,
    promos: ['D2'],
    groupes: [],
    replay_url: null,
    replay_duree_min: null,
    modifiee_le: null,
    serie: null,
    correction_publiee: false,
    publication: 'cloture',
    publication_le: null,
    categorie: 'conference',
    ...extra,
  });
  const seances = [
    s('Cardiologie : syndromes coronariens aigus', 'Cardiologie', jour(4, 18, 30), jour(4, 21, 30), '94 rue Sainte-Cécile'),
    s('Pneumologie : BPCO et asthme', 'Pneumologie', jour(6, 18, 30), jour(6, 21, 30), 'En ligne'),
    s('Néphrologie : insuffisance rénale aiguë', 'Néphrologie', jour(8, 9), jour(8, 12), '90 rue Sainte-Cécile', {
      groupes: [gA],
      modifiee_le: jour(-1, 10),
    }),
    s('Gastro-entérologie : hémorragies digestives', 'Gastro-entérologie', jour(11, 18, 30), jour(11, 21, 30), '94 rue Sainte-Cécile', {
      groupes: [gB],
    }),
    s('CCB n°3 · examen blanc', 'Toutes matières', jour(15, 9), jour(15, 12), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null, groupes: [gA] }),
    s('CCB n°3 · examen blanc', 'Toutes matières', jour(16, 9), jour(16, 12), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null, groupes: [gB] }),
    s('CCB n°2 · hépato-gastro', 'Gastro-entérologie', jour(-10, 9), jour(-10, 12), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null }),
    s('Partiel blanc · hépato-biliaire', 'Gastro-entérologie', jour(-2, 9), jour(-2, 11), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null, groupes: [gA] }),
    s('Partiel blanc · hépato-biliaire', 'Gastro-entérologie', jour(2, 9), jour(2, 11), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null, groupes: [gB] }),
    s('Épreuve en ligne · HGE', 'Gastro-entérologie', minutes(-20), minutes(100), 'En ligne', { epreuve: true, zoom_url: null }),
    s('Hématologie : anémies', 'Hématologie', jour(18, 18, 30), jour(18, 21, 30), '94 rue Sainte-Cécile', { annulee: true, modifiee_le: jour(0, 8) }),
    s('Endocrinologie : diabète de type 2', 'Endocrinologie', jour(-3, 18, 30), jour(-3, 21, 22), '94 rue Sainte-Cécile', {
      replay_url: 'https://zoom.us/rec/share/demo',
      replay_duree_min: 172,
    }),
    s('Infectiologie : sepsis et choc septique', 'Infectiologie', jour(-8, 18, 30), jour(-8, 21, 10), 'En ligne', {
      replay_url: 'https://zoom.us/rec/share/demo',
      replay_duree_min: 160,
    }),
    s('Neurologie : AVC et AIT', 'Neurologie', jour(-13, 18, 30), jour(-13, 21, 35), '94 rue Sainte-Cécile', {
      replay_url: 'https://zoom.us/rec/share/demo',
      replay_duree_min: 185,
    }),
    s('Rhumatologie : polyarthrite rhumatoïde', 'Rhumatologie', jour(5, 18, 30), jour(5, 21, 30), '94 rue Sainte-Cécile', { promos: ['D3'] }),
    s('Pédiatrie : bronchiolite', 'Pédiatrie', jour(-6, 18, 30), jour(-6, 21, 0), 'En ligne', {
      promos: ['D3'],
      replay_url: 'https://zoom.us/rec/share/demo',
      replay_duree_min: 150,
    }),
    s('Sémiologie cardiaque', 'Cardiologie', jour(3, 18, 30), jour(3, 20, 30), '90 rue Sainte-Cécile', { promos: ['D1'] }),
    s('Gynécologie : grossesse extra-utérine', 'Gynécologie Obstétrique', jour(2, 18, 30), jour(2, 21, 30), '94 rue Sainte-Cécile', { promos: ['D4'] }),
    // Épreuves des autres promos : remplissent le Planning global (salles occupées).
    s('Conf Réa', 'Réanimation', jour(0, 18, 45), jour(0, 20, 15), '90 rue Sainte-Cécile', { epreuve: true, zoom_url: null, promos: ['D3'], groupes: [] }),
    s('Conf Neuro 1', 'Neurologie', jour(1, 18, 45), jour(1, 20, 15), '90 rue Sainte-Cécile', { epreuve: true, zoom_url: null, promos: ['D3'], groupes: ['grp-d3-1'] }),
    s('Conf Gynéco 1', 'Gynécologie Obstétrique', jour(2, 18, 30), jour(2, 20, 0), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null, promos: ['D4'] }),
    s('CCB n°1 · examen blanc', 'Toutes matières', jour(3, 9), jour(3, 12), '106 rue Sainte-Cécile', { epreuve: true, zoom_url: null, promos: ['D1'] }),
    // QCM rangés directement dans Entraînement (hors planning).
    s("QCM d'entraînement · cholestase", 'Gastro-entérologie', jour(-4, 8), jour(-4, 10), 'En ligne', { epreuve: true, zoom_url: null, categorie: 'entrainement', items: ['277', '278'] }),
    s('QCM coaching · méthode des DP', 'Transversale', jour(-1, 8), jour(-1, 10), 'En ligne', { epreuve: true, zoom_url: null, categorie: 'coaching' }),
  ];
  const par = (debutTitre) => seances.find((x) => x.titre.startsWith(debutTitre));
  // CCB n°3 : même épreuve pour les groupes A et B (une série, un classement).
  const [ccb3A, ccb3B] = seances.filter((x) => x.titre.startsWith('CCB n°3'));
  ccb3B.serie = ccb3A.id;
  // Partiel blanc : le groupe A l'a passé, le groupe B le passe dans deux jours.
  const [partielA, partielB] = seances.filter((x) => x.titre.startsWith('Partiel blanc'));
  partielB.serie = partielA.id;
  // Auteurs des épreuves (les plus anciennes n'en ont pas : « Inconnu »).
  for (const x of [ccb3A, ccb3B, partielA, partielB, par('Épreuve en ligne')]) x.cree_par_nom = 'Julien MDEPi';
  for (const x of [par("QCM d'entraînement"), par('QCM coaching')]) x.cree_par_nom = 'Paul Durand';
  const documents = [
    { id: uid(), seance_id: par('Endocrino').id, type: 'support', titre: 'Diabète de type 2 – support', chemin: 'demo/support.pdf' },
    { id: uid(), seance_id: par('Endocrino').id, type: 'correction', titre: 'Diabète de type 2 – diapos de correction', chemin: 'demo/correction.pdf' },
    { id: uid(), seance_id: par('Infectio').id, type: 'support', titre: 'Sepsis – support', chemin: 'demo/support2.pdf' },
    { id: uid(), seance_id: par('CCB n°2').id, type: 'correction', titre: 'CCB n°2 – diapos de correction', chemin: 'demo/ccb2-correction.pdf' },
  ];
  const fiche = (type, titre, matiere, item, promos = ['D1', 'D2', 'D3', 'D4']) =>
    ({ id: uid(), type, titre, matiere, item, promos, chemin: `demo/fiches/${uid()}.pdf`, created_at: jour(-3, 9) });
  const fiches = [
    fiche('synthese', 'Diabète de type 2', 'Endocrinologie', 247, ['D2']),
    fiche('synthese', 'Insuffisance cardiaque', 'Cardiologie', 234, ['D2', 'D3']),
    fiche('synthese', 'Sepsis et choc septique', 'Infectiologie', 157, ['D2']),
    fiche('synthese', 'Asthme de l’adulte', 'Pneumologie', 188, ['D2']),
  ];
  const annonces = [
    { id: uid(), texte: 'CCB n°3 dans deux semaines, au 106 rue Sainte-Cécile. Arrivez 15 minutes en avance.', promos: ['D2'], publiee_le: jour(0, 8) },
    { id: uid(), texte: 'La conférence d’hématologie est annulée et sera reprogrammée.', promos: ['D2'], publiee_le: jour(0, 9) },
    { id: uid(), texte: 'Replay de la conférence d’endocrinologie en ligne.', promos: ['D2'], publiee_le: jour(-2, 10) },
    { id: uid(), texte: 'Bienvenue sur l’app MDEPi ! Ajoutez-la à votre écran d’accueil pour la retrouver facilement.', promos: ['D1', 'D2', 'D3', 'D4'], publiee_le: jour(-5, 9) },
  ];
  const qcm = { dossiers: [], questions: [], corrections: {}, copies: [], images: { ...IMAGES_DEMO } };
  const poser = (seance, dossiers) => importer(qcm, seance.id, dossiers);
  poser(par('CCB n°2'), [...QCM_DEMO.kfp1, ...QCM_DEMO.dp4, ...QCM_DEMO.kfp2, ...ZONES_DEMO]);
  poser(par('Épreuve en ligne'), [...QCM_DEMO.dp4, ...QCM_DEMO.kfp2, ...ZONES_DEMO]);
  poser(ccb3A, QCM_DEMO.dp4);

  poser(partielA, [...QCM_DEMO.dp4, ...QCM_DEMO.kfp2]);
  poser(par("QCM d'entraînement"), [...QCM_DEMO.kfp2, ...ZONES_DEMO]);
  poser(par('QCM coaching'), QCM_DEMO.dp4);

  // Copies fictives (réponses plus ou moins justes) des étudiants concernés.
  const semer = (seance, j, graine, absents = []) => {
    const questions = qcm.questions.filter((q) => q.serie_id === seance.id);
    inscrits
      .filter((i) => i.promo === 'D2' && (!seance.groupes.length || seance.groupes.includes(i.groupe_id)) && !absents.includes(i.nom))
      .forEach((i, n) => {
        const alea = hasard(n + graine);
        const niveau = 0.8 + 0.18 * alea();
        const reponses = {};
        for (const q of questions) {
          const c = qcm.corrections[q.id];
          const choix = q.propositions.filter((p) => (alea() < niveau) === c.bonnes.includes(p.id)).map((p) => p.id);
          const variantes = REPONSES_QROC_DEMO[q.qti_id] || [];
          const texte = q.type === 'QROC'
            ? variantes[Math.floor(alea() * variantes.length)] || ''
            : q.type === 'QZONE'
              ? c.zones.slice(0, q.nb_reponses || 1).map((z) => (alea() < niveau ? centreZone(z) : [alea() * 100, alea() * 100])).map((p) => p.map((v) => Math.round(v * 10) / 10).join(',')).join(';')
              : '';
          reponses[q.id] = { question_id: q.id, choix: q.type === 'QRU' ? choix.slice(0, 1) : choix, texte, validee: true, modifiee_le: jour(j, 10) };
        }
        qcm.copies.push({ id: uid(), seance_id: seance.id, user_id: i.email, commencee_le: jour(j, 9, 2), rendue_le: jour(j, 10, 50 - n * 3), reponses });
      });
  };
  semer(par('CCB n°2'), -10, 7, ['Girard']);
  // Partiel blanc : réponses acceptées réduites à celles d'un export Théia
  // (2 par QROC), pour qu'il reste des réponses à corriger (Claude, équipe).
  for (const q of qcm.questions.filter((x) => x.serie_id === partielA.id && x.type === 'QROC')) {
    qcm.corrections[q.id].reponses_qroc = qcm.corrections[q.id].reponses_qroc.slice(0, 2);
  }
  semer(partielA, -2, 5, ['Lambert']);
  // CCB n°2 : QROC déjà corrigées par l'équipe (réponses proches confirmées,
  // les autres refusées). Le partiel blanc garde des réponses à corriger.
  for (const q of qcm.questions.filter((x) => x.serie_id === par('CCB n°2').id && x.type === 'QROC')) {
    const c = qcm.corrections[q.id];
    for (const cp of qcm.copies) {
      const t = cp.reponses[q.id]?.texte;
      const m = t && corrigerQroc(t, c.reponses_qroc, c.refusees_qroc, c.partielles_qroc).mode;
      if (m === 'approche') c.reponses_qroc.push(t);
      if (m === 'faux') c.refusees_qroc.push(t);
    }
  }

  return { groupes, inscrits, seances, documents, fiches, annonces, lues: {}, session: null, entrainements: [], appareils: appareilsDemo(), ...qcm };
}

// Appareils de démo : Léo a déjà ses 3 appareils (sa connexion est refusée
// ici, jusqu'à la remise à zéro dans Back-office › Comptes), Camille un seul.
function appareilsDemo() {
  const il = (j) => new Date(Date.now() - j * 86400000).toISOString();
  const app = (libelle, j) => ({ cle: uid(), empreinte: 'demo-' + uid(), libelle, cree_le: il(j), vu_le: il(Math.max(0, j - 20)) });
  return {
    'leo.bernard@exemple.fr': { appareils: [app('iPhone', 60), app('Mac · Chrome', 45), app('PC Windows · Edge', 21)], session: null },
    'camille.martin@exemple.fr': { appareils: [app('iPhone', 30)], session: null },
  };
}


// EDN Tracker de démo : quelques semaines de révisions déjà faites (J0, J7,
// J30), deux en retard et quelques-unes prévues aujourd'hui.
function revisionsDemo(items, graine) {
  const r = hasard(graine);
  const auj = jourLocal();
  const out = {};
  let forcees = 0;
  for (const it of parCle(items)) {
    if (!(it.priorite === 'imp' || r() < 0.3) || r() > 0.45) continue;
    const debut = forcees < 4 && r() < 0.15 ? [0, -7, -30, -2][forcees++] : Math.round(-45 + r() * 52);
    let rev = planifier(it.cle, ajouterJours(auj, debut));
    for (const ecart of [0, 7, 30]) {
      const d = ajouterJours(auj, debut + ecart);
      if (d >= auj || (debut + ecart > -4 && r() < 0.35)) break;
      rev = valider(rev, d);
    }
    out[it.cle] = rev;
  }
  return out;
}

// Range un QCM (dossiers issus de l'import) dans la base de démo.
function importer(db, serie, dossiers) {
  const anciens = new Set(db.questions.filter((q) => q.serie_id === serie).map((q) => q.id));
  db.questions = db.questions.filter((q) => q.serie_id !== serie);
  db.dossiers = db.dossiers.filter((d) => d.serie_id !== serie);
  anciens.forEach((id) => delete db.corrections[id]);
  dossiers.forEach((d, di) => {
    const dossier = { id: uid(), serie_id: serie, titre: d.titre, matiere: d.matiere || '', contexte: d.contexte || '', ordre: di };
    db.dossiers.push(dossier);
    d.questions.forEach((q, qi) => {
      const id = uid();
      db.questions.push({ id, serie_id: serie, dossier_id: dossier.id, qti_id: q.qti_id, ordre: di * 1000 + qi, type: q.type, enonce: q.enonce, propositions: q.propositions, nb_reponses: q.nb_reponses || null, coefficient: q.coefficient || 1, statut: 'normale', image_zone: q.image_zone || null });
      db.corrections[id] = { question_id: id, refusees_qroc: [], partielles_qroc: [], indispensables: [], inacceptables: [], zones: [], ...q.correction };
    });
  });
}

function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) {
      const db = JSON.parse(brut);
      // Démo enregistrée avant l'arrivée des fiches : on ajoute celles d'exemple.
      db.fiches ??= donneesInitiales().fiches;
      db.appareils ??= appareilsDemo();
      return db;
    }
  } catch {
    /* stockage indisponible : on repart des données de démo */
  }
  return donneesInitiales();
}

export function creerBackendDemo() {
  let db = charger();
  const ecouteurs = [];
  const sauver = () => {
    try {
      localStorage.setItem(CLE, JSON.stringify(db));
    } catch {
      /* ignoré */
    }
  };
  const pause = () => new Promise((r) => setTimeout(r, 120));
  const profil = () => {
    if (!db.session) return null;
    const i = db.inscrits.find((x) => x.email === db.session);
    return i ? { id: i.email, ...i } : null;
  };
  const exiger = (test) => {
    if (!test(profil())) throw new Error("Vous n'avez pas les droits pour cette action.");
  };
  const notifier = (evt) => ecouteurs.forEach((cb) => cb(evt));
  // Fiches LiSA : titres des 367 items chargés à la première ouverture de
  // Cartes ; leur contenu reste en mémoire (trop gros pour le stockage du
  // navigateur), seuls quelques exemples sont fournis.
  const contenus = new Map();
  let lisaCharge = null;
  const chargerLisa = () =>
    (lisaCharge ??= import('./demo-lisa.js').then(({ ITEMS_LISA, CONTENUS_LISA }) => {
      for (const [n, c] of Object.entries(CONTENUS_LISA)) if (!contenus.has(`lisa-${n}`)) contenus.set(`lisa-${n}`, c);
      if (db.lisaDemo) return;
      db.fiches = db.fiches.filter((f) => f.type !== 'lisa');
      for (const [item, titre, matiere] of ITEMS_LISA) {
        db.fiches.push({ id: uid(), type: 'lisa', cle: `lisa-${item}`, item, titre, matiere, promos: ['D1', 'D2', 'D3', 'D4'], chemin: null, created_at: jour(-1, 9) });
      }
      db.lisaDemo = true;
      sauver();
    }));
  // EDN Tracker : listes d'items D2 et D3 chargées à la première ouverture.
  let itemsCharges = null;
  const chargerItems = () =>
    (itemsCharges ??= import('./demo-items.js').then(({ PROGRAMME_DEMO }) => {
      db.revisions ??= {};
      if (db.itemsProgramme) return;
      db.itemsProgramme = [];
      for (const [promo, lignes] of Object.entries(PROGRAMME_DEMO)) {
        lignes.forEach(([matiere, numero, cle, nom, priorite, college, ete, note], ordre) =>
          db.itemsProgramme.push({ id: uid(), promo, matiere, ordre, numero, cle, nom, priorite, college, ete: !!ete, note })
        );
      }
      sauver();
    }));
  // Stages : listes de postes et avis des guides chargés à la première
  // ouverture ; les évaluations faites dans l'app sont gardées dans db.avisStages.
  let stagesCharges = null;
  const chargerStages = () =>
    (stagesCharges ??= import('./demo-stages.js').then(({ STAGES_DEMO }) => {
      if (!db.avisStages) {
        // Quelques évaluations d'exemple, faites « dans l'app » par d'autres étudiants.
        const ex = (cle, promo, note, jours, champs) => ({ id: uid(), cle, promo, note, date: jour(-jours, 12).slice(0, 10), periode: jour(-jours, 12).slice(0, 7), user_id: 'autre@exemple.fr', champs });
        db.avisStages = [
          ex('attarian-timone', 'D2', 9, 18, { avis: 'Très bon stage, internes disponibles, on voit beaucoup de neuropathies et de myasthénies. On fait toutes les entrées.', horaires: '9h-17h30 en conventionnel, HDJ le matin', gestes: 'PL, ECG, gazo', presentations: 'Présentation à la visite du jeudi, 1 ECOS de fin de stage', gardes: 'Aucune', astreintes: '1 samedi matin', semiologie: 'Très satisfait', paraclinique: 'Plutôt satisfait' }),
          ex('suissa-timone', 'D2', 8, 23, { avis: 'Stage AVC très formateur, NIHSS tous les jours. Ambiance top.', horaires: '8h15 aux soins intensifs, fin vers 17h', semiologie: 'Très satisfait', paraclinique: 'Très satisfait' }),
          ex('gainnier-timone', 'D3', 9.5, 9, { avis: 'Le meilleur stage de réa : beaucoup de gestes encadrés, cours tous les jeudis.', gestes: 'KTA, échographie, PL', gardes: '2 gardes de 12 h' , semiologie: 'Très satisfait', paraclinique: 'Très satisfait' }),
          ex('medecine-generale', 'D3', 10, 30, { avis: 'Cabinet du Dr Breton : très pédagogue, on consulte seul dès la 2e semaine.', horaires: '8h30-17h, vendredi 12h', semiologie: 'Très satisfait', paraclinique: 'Plutôt satisfait' }),
        ];
        sauver();
      }
      return STAGES_DEMO;
    }));
  const mesRevs = () => {
    const p = profil();
    if (!p) throw new Error('Connectez-vous.');
    if (!db.revisions[p.email]) {
      // Révisions d'exemple pour Camille (D2) et Inès (D3).
      const graine = { 'camille.martin@exemple.fr': 7, 'ines.roux@exemple.fr': 11 }[p.email];
      db.revisions[p.email] = graine ? revisionsDemo(programmePour(p.promo, db.itemsProgramme), graine) : {};
      sauver();
    }
    return db.revisions[p.email];
  };
  const ouverte = (s) => s.epreuve && !s.annulee && new Date(s.debut) <= new Date() && new Date() <= new Date(new Date(s.fin).getTime() + 2 * 60000);
  const serieVisible = (serie, test) => estEquipe(profil()) || db.seances.some((x) => serieDe(x) === serie && peutVoirSeance(profil(), x) && test(x));
  const voirSujet = (serie) => serieVisible(serie, (x) => !x.annulee && new Date(x.debut) <= new Date());
  // Même règle que peut_voir_correction (schema.sql) : dès la fin de sa propre séance, ou publication anticipée.
  const groupesRestants = (serie) => db.seances.filter((x) => serieDe(x) === serie && !x.annulee && new Date(x.fin) > new Date()).length;
  // Même règle que resultats_publies (schema.sql) : jamais, dès la fin, ou à partir d'une date.
  const finie = (x) => new Date() > new Date(new Date(x.fin).getTime() + 2 * 60000);
  const publies = (x) => finie(x) && ((x.publication || 'cloture') === 'cloture' || (x.publication === 'date' && !!x.publication_le && new Date() >= new Date(x.publication_le)));
  const voirCorrection = (serie) =>
    serieVisible(serie, (x) => !x.annulee && (x.correction_publiee || publies(x) || ((x.categorie || 'conference') !== 'conference' && new Date(x.debut) <= new Date())));
  // Seulement les copies des groupes qui ont fini : un groupe en train de
  // composer ne doit pas faire disparaître les notes de ceux qui ont terminé.
  const qrocEnAttente = (serie) => {
    const ids = new Set(db.seances.filter((x) => serieDe(x) === serie && !x.annulee && finie(x)).map((x) => x.id));
    return qrocACorriger(db.questions.filter((q) => q.serie_id === serie), db.corrections, db.copies.filter((c) => ids.has(c.seance_id)).map((c) => ({ reponses: Object.values(c.reponses) })));
  };
  // Même règle que question_accessible (schema.sql) : dossier progressif.
  const questionAccessible = (q) => {
    if (estEquipe(profil()) || voirCorrection(q.serie_id)) return true;
    const prec = db.questions.filter((x) => x.dossier_id === q.dossier_id && x.ordre < q.ordre).sort((a, b) => b.ordre - a.ordre)[0];
    if (!prec) return true;
    const ids = new Set(db.seances.filter((x) => serieDe(x) === q.serie_id).map((x) => x.id));
    return db.copies.some((c) => ids.has(c.seance_id) && c.user_id === db.session && c.reponses[prec.id]?.validee);
  };
  const notesSerie = (serie, finies = false) => {
    const ids = new Set(db.seances.filter((x) => serieDe(x) === serie && (!finies || (finie(x) && !x.annulee))).map((x) => x.id));
    const questions = db.questions.filter((q) => q.serie_id === serie);
    const lignes = db.copies
      .filter((c) => ids.has(c.seance_id))
      .map((c) => {
        const i = db.inscrits.find((x) => x.email === c.user_id) || {};
        const g = db.groupes.find((x) => x.id === i.groupe_id);
        return { seance_id: c.seance_id, user_id: c.user_id, email: i.email, prenom: i.prenom, nom: i.nom, groupe: g?.nom || null, commencee_le: c.commencee_le, rendue_le: c.rendue_le, ...noterCopie(questions, db.corrections, c.reponses) };
      })
      .sort((a, b) => b.note20 - a.note20 || (a.nom || '').localeCompare(b.nom || ''));
    lignes.forEach((l) => (l.rang = 1 + lignes.filter((o) => o.note20 > l.note20).length));
    return lignes;
  };

  return {
    mode: 'demo',
    reinitialiser() {
      db = donneesInitiales();
      itemsCharges = null; // listes d'items rechargées dans la nouvelle base
      stagesCharges = null;
      sauver();
      notifier('SIGNED_OUT');
    },
    comptesDemo: () => db.inscrits.filter((i) => i.actif),

    // Même contrôle d'appareil que la base (3 au plus). En démo, il n'y a
    // qu'un seul navigateur : la règle « une connexion à la fois » ne joue pas.
    async session() {
      const p = profil();
      if (!p || !p.actif) return null;
      if (p.role === 'etudiant') {
        const etat = (db.appareils[p.email] ??= { appareils: [], session: null });
        const r = controleAppareil(etat, { cle: cleAppareil(), empreinte: empreinteAppareil(), libelle: libelleAppareil() });
        if (r !== 'ok') {
          db.session = null;
          sauver();
          return { refus: MESSAGES_APPAREIL[r] };
        }
        sauver();
      }
      return { user: { email: p.email }, profil: p };
    },
    async sessionEnCours() {
      return true;
    },
    async mesAppareils() {
      return [...(db.appareils[db.session]?.appareils || [])].sort((a, b) => (a.cree_le < b.cree_le ? -1 : 1));
    },
    surChangement(cb) {
      ecouteurs.push(cb);
    },
    async envoyerCode(email, { premiere = true } = {}) {
      await pause();
      const i = db.inscrits.find((x) => x.email === email.trim().toLowerCase() && x.actif);
      if (!i && !premiere) throw new Error("Aucun compte n'est encore ouvert avec cette adresse. Pour une première visite, utilisez l'onglet « 1ère connexion ».");
      if (!i) throw new Error("Cette adresse n'est pas inscrite à la MDEPi. Vérifiez-la ou contactez l'équipe.");
    },
    async connexionParCode(email, code, mdp) {
      await pause();
      if (String(code).replace(/\D/g, '') !== CODE_DEMO) throw new Error('Code incorrect ou expiré. Demandez un nouveau code.');
      if (String(mdp).length < 8) throw new Error('Mot de passe trop court (8 caractères minimum).');
      db.session = email.trim().toLowerCase();
      sauver();
      notifier('SIGNED_IN');
      // Connexion refusée (appareils) : session() vient de la fermer.
      if (!db.session) throw new Error(MESSAGES_APPAREIL.limite);
    },
    async connexionMotDePasse(email) {
      await pause();
      const i = db.inscrits.find((x) => x.email === email.trim().toLowerCase() && x.actif);
      if (!i) throw new Error("Identifiant ou mot de passe incorrect. Première visite ? Utilisez l'onglet « 1ère connexion ».");
      db.session = i.email;
      sauver();
      notifier('SIGNED_IN');
    },
    async definirMotDePasse(mdp) {
      if (mdp.length < 8) throw new Error('Mot de passe trop court (8 caractères minimum).');
    },
    async deconnexion() {
      db.session = null;
      sauver();
      notifier('SIGNED_OUT');
    },

    async seances() {
      const p = profil();
      return db.seances.filter((s) => peutVoirSeance(p, s)).sort((a, b) => a.debut.localeCompare(b.debut));
    },
    async planningGlobal(debut, fin) {
      exiger((p) => !!p);
      const nom = (gid) => db.groupes.find((g) => g.id === gid)?.nom || '';
      return db.seances
        .filter((x) => x.epreuve && (x.categorie || 'conference') === 'conference' && !x.annulee && x.debut < fin && x.fin > debut)
        .sort((a, b) => a.debut.localeCompare(b.debut) || a.titre.localeCompare(b.titre))
        .map((x) => ({ titre: x.titre, debut: x.debut, fin: x.fin, promos: x.promos, groupes: x.groupes.map(nom).filter(Boolean).sort().join(', '), salle: x.lieu }));
    },
    async seance(id) {
      const s = db.seances.find((x) => x.id === id);
      return s && peutVoirSeance(profil(), s) ? s : null;
    },
    async documents(seanceId) {
      const s = await this.seance(seanceId);
      if (!s) return [];
      // Même règle que documents_seance et peut_voir_document (schema.sql) :
      // une épreuve dupliquée partage ses PDF, chaque groupe les voit à la fin de sa séance.
      const visible = (d) =>
        estEquipe(profil()) || !s.epreuve ||
        (!s.annulee && (s.correction_publiee || publies(s) || ((d.type === 'support' || d.type === 'sujet') && finie(s))));
      const serie = s.serie || s.id;
      const memeSerie = (x) => x.id === s.id || (x.epreuve && s.epreuve && (x.serie || x.id) === serie);
      const ids = new Set(db.seances.filter(memeSerie).map((x) => x.id));
      return db.documents.filter((d) => ids.has(d.seance_id) && visible(d));
    },
    async urlDocument() {
      const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/MediaBox[0 0 595 842]/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';
      return URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    },

    // ---------- QCM des épreuves (mêmes règles que supabase/schema.sql, section 6) ----------
    async qcm(seanceId) {
      const s = await this.seance(seanceId);
      if (!s || !voirSujet(serieDe(s))) return [];
      const serie = serieDe(s);
      const qs = db.questions
        .filter((q) => q.serie_id === serie)
        .sort((a, b) => a.ordre - b.ordre)
        .map((q) => (questionAccessible(q) ? q : { id: q.id, serie_id: q.serie_id, dossier_id: q.dossier_id, ordre: q.ordre, type: '', enonce: '', propositions: [], verrouillee: true }));
      return db.dossiers
        .filter((d) => d.serie_id === serie)
        .sort((a, b) => a.ordre - b.ordre)
        .map((d) => ({ ...d, questions: qs.filter((q) => q.dossier_id === d.id) }));
    },
    async question(seanceId, questionId) {
      const q = db.questions.find((x) => x.id === questionId);
      return q && (await this.seance(seanceId)) && voirSujet(q.serie_id) && questionAccessible(q) ? q : null;
    },
    // Infos de plusieurs séances : { id: infos }.
    async infosQcmLot(ids) {
      return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await this.infosQcm(id)])));
    },
    async infosQcm(seanceId) {
      const s = await this.seance(seanceId);
      const serie = s && serieDe(s);
      if (!s) return { questions: 0, dossiers: 0, correction_visible: false, groupes_restants: 0 };
      return {
        questions: db.questions.filter((q) => q.serie_id === serie).length,
        dossiers: db.dossiers.filter((d) => d.serie_id === serie).length,
        correction_visible: voirCorrection(serie),
        groupes_restants: groupesRestants(serie),
        resultats_publies: publies(s),
        publication: s.publication || 'cloture',
        publication_le: s.publication_le || null,
        qroc_en_cours: finie(s) && qrocEnAttente(serie) > 0,
      };
    },
    async corrections(seanceId) {
      const s = await this.seance(seanceId);
      if (!s || !voirCorrection(serieDe(s))) return {};
      const serie = serieDe(s);
      return Object.fromEntries(db.questions.filter((q) => q.serie_id === serie).map((q) => [q.id, db.corrections[q.id]]));
    },
    async urlsImages(chemins) {
      return Object.fromEntries(chemins.filter((c) => db.images[c]).map((c) => [c, db.images[c]]));
    },
    async seancesSerie(seanceId) {
      const s = await this.seance(seanceId);
      return db.seances.filter((x) => serieDe(x) === serieDe(s)).sort((a, b) => a.debut.localeCompare(b.debut));
    },
    async importerQcm(seanceId, dossiers, images = {}) {
      exiger(estEquipe);
      await pause();
      const s = await this.seance(seanceId);
      const serie = serieDe(s);
      const ids = new Set(db.seances.filter((x) => serieDe(x) === serie).map((x) => x.id));
      if (db.copies.some((c) => ids.has(c.seance_id))) throw new Error('Des étudiants ont déjà commencé cette épreuve : le QCM ne peut plus être remplacé.');
      const renommage = {};
      for (const [i, chemin] of imagesUtilisees(dossiers, images).entries()) {
        const nom = `qcm/${serie}/${i}`;
        db.images[nom] = await new Promise((ok) => {
          const r = new FileReader();
          r.onload = () => ok(r.result);
          r.readAsDataURL(images[chemin]);
        });
        renommage[chemin] = nom;
      }
      importer(db, serie, renommerImages(dossiers, renommage));
      sauver();
    },
    async supprimerQcm(seanceId) {
      await this.importerQcm(seanceId, []);
    },

    // ---------- Saisie manuelle d'un QCM ----------
    async qcmCommence(seanceId) {
      const s = await this.seance(seanceId);
      const ids = new Set(db.seances.filter((x) => serieDe(x) === serieDe(s)).map((x) => x.id));
      return db.copies.some((c) => ids.has(c.seance_id));
    },
    async creerDossier(seanceId, { titre, matiere }) {
      exiger(estEquipe);
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      const serie = serieDe(await this.seance(seanceId));
      const autres = db.dossiers.filter((d) => d.serie_id === serie);
      if (autres.some((d) => d.titre === titre)) throw new Error('Un dossier porte déjà ce titre dans cette épreuve.');
      const d = { id: uid(), serie_id: serie, titre, matiere: matiere || '', contexte: '', ordre: autres.length ? Math.max(...autres.map((x) => x.ordre)) + 1 : 0 };
      db.dossiers.push(d);
      sauver();
      return d;
    },
    async modifierDossier(dossierId, champs) {
      exiger(estEquipe);
      const d = db.dossiers.find((x) => x.id === dossierId);
      if (champs.titre && db.dossiers.some((x) => x.id !== dossierId && x.serie_id === d.serie_id && x.titre === champs.titre)) throw new Error('Un dossier porte déjà ce titre dans cette épreuve.');
      Object.assign(d, champs);
      sauver();
    },
    async supprimerDossier(seanceId, dossierId) {
      exiger(estEquipe);
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      db.questions.filter((q) => q.dossier_id === dossierId).forEach((q) => delete db.corrections[q.id]);
      db.questions = db.questions.filter((q) => q.dossier_id !== dossierId);
      db.dossiers = db.dossiers.filter((d) => d.id !== dossierId);
      sauver();
    },
    async enregistrerQuestionSaisie(seanceId, dossierId, questionId, q, correction) {
      exiger(estEquipe);
      const champs = { type: q.type, enonce: q.enonce, propositions: q.propositions, nb_reponses: q.nb_reponses || null, coefficient: q.coefficient || 1, image_zone: q.image_zone || null };
      const vierge = { refusees_qroc: [], partielles_qroc: [], indispensables: [], inacceptables: [], reponses_qroc: [], bonnes: [], zones: [], explications: {}, commentaire: '' };
      if (questionId) {
        Object.assign(db.questions.find((x) => x.id === questionId), champs);
        db.corrections[questionId] = { ...vierge, ...db.corrections[questionId], ...correction, question_id: questionId };
        sauver();
        return { id: questionId };
      }
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      const d = db.dossiers.find((x) => x.id === dossierId);
      const freres = db.questions.filter((x) => x.dossier_id === dossierId);
      const cree = { ...champs, id: uid(), serie_id: d.serie_id, dossier_id: dossierId, qti_id: 'SAISIE-' + uid(), ordre: freres.length ? Math.max(...freres.map((x) => x.ordre)) + 1 : d.ordre * 1000, statut: 'normale' };
      db.questions.push(cree);
      db.corrections[cree.id] = { ...vierge, ...correction, question_id: cree.id };
      sauver();
      return cree;
    },
    async supprimerQuestionSaisie(seanceId, questionId) {
      exiger(estEquipe);
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      db.questions = db.questions.filter((q) => q.id !== questionId);
      delete db.corrections[questionId];
      sauver();
    },
    async ajouterImageQcm(seanceId, fichier) {
      exiger(estEquipe);
      const serie = serieDe(await this.seance(seanceId));
      const nom = `qcm/${serie}/s${Date.now()}`;
      db.images[nom] = await new Promise((ok) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.readAsDataURL(fichier);
      });
      sauver();
      return nom;
    },
    async modifierCorrection(questionId, champs) {
      exiger(estEquipe);
      Object.assign(db.corrections[questionId], champs);
      sauver();
    },
    // Démo : correction automatique « par Claude » simulée (mêmes règles que
    // qroc_pour_claude et appliquer_avis_qroc dans schema.sql).
    async corrigerQrocClaude(seanceId) {
      await new Promise((r) => setTimeout(r, 1500));
      const s = db.seances.find((x) => x.id === seanceId);
      if (!s) return { corrigees: 0, echecs: [] };
      const serie = serieDe(s);
      const ids = new Set(db.seances.filter((x) => serieDe(x) === serie && !x.annulee).map((x) => x.id));
      const copies = db.copies.filter((c) => ids.has(c.seance_id) && (c.rendue_le || finie(db.seances.find((x) => x.id === c.seance_id))));
      const exemples = Object.fromEntries(Object.entries(AVIS_CLAUDE_DEMO).map(([k, v]) => [cle(k), v]));
      db.avis_qroc ||= [];
      let corrigees = 0;
      for (const q of db.questions.filter((x) => x.serie_id === serie && x.type === 'QROC' && (x.statut || 'normale') === 'normale')) {
        const c = db.corrections[q.id];
        const par = new Map();
        for (const cp of copies) {
          const t = cp.reponses[q.id]?.texte?.trim();
          if (!t || !['approche', 'faux'].includes(corrigerQroc(t, c.reponses_qroc, c.refusees_qroc, c.partielles_qroc).mode)) continue;
          if (!par.has(cle(t))) par.set(cle(t), t);
        }
        if (!par.size) continue;
        const [avis] = Object.values(propositionsDemo([{ id: q.id, acceptees: c.reponses_qroc, reponses: [...par.values()], exemples }]));
        for (const v of avis) {
          Object.assign(c, ranger(c, v.reponse, DECISIONS[v.decision].liste));
          db.avis_qroc = db.avis_qroc.filter((x) => !(x.question_id === q.id && x.cle === cle(v.reponse)));
          db.avis_qroc.push({ question_id: q.id, cle: cle(v.reponse), texte: v.reponse, decision: v.decision, raison: v.raison, cree_le: new Date().toISOString() });
          corrigees++;
        }
      }
      sauver();
      return { corrigees, echecs: [] };
    },
    async avisQroc(questionIds) {
      exiger(estEquipe);
      return (db.avis_qroc || []).filter((x) => questionIds.includes(x.question_id));
    },
    async modifierQuestion(questionId, champs) {
      exiger(estEquipe);
      Object.assign(db.questions.find((q) => q.id === questionId), champs);
      sauver();
    },
    async choisirPublication(seanceId, publication, publicationLe) {
      exiger(estEquipe);
      const s = await this.seance(seanceId);
      db.seances.filter((x) => serieDe(x) === serieDe(s)).forEach((x) => Object.assign(x, { publication, publication_le: publication === 'date' ? publicationLe : null }));
      sauver();
    },
    async publierCorrection(seanceId, publiee) {
      exiger(estEquipe);
      const s = await this.seance(seanceId);
      db.seances.filter((x) => serieDe(x) === serieDe(s)).forEach((x) => (x.correction_publiee = publiee));
      sauver();
    },
    async commencerEpreuve(seanceId) {
      await pause();
      const s = db.seances.find((x) => x.id === seanceId);
      if (!s || !peutVoirSeance(profil(), s) || !s.epreuve || (s.categorie || 'conference') !== 'conference') throw new Error('Épreuve introuvable.');
      const c = db.copies.find((x) => x.seance_id === seanceId && x.user_id === db.session);
      if (c) return c.id;
      if (!ouverte(s)) throw new Error('Épreuve fermée.');
      const copie = { id: uid(), seance_id: seanceId, user_id: db.session, commencee_le: new Date().toISOString(), rendue_le: null, reponses: {} };
      db.copies.push(copie);
      sauver();
      return copie.id;
    },
    async maCopie(seanceId) {
      const c = db.copies.find((x) => x.seance_id === seanceId && x.user_id === db.session);
      return c ? structuredClone(c) : null;
    },
    async enregistrerReponse(seanceId, questionId, choix, texte, valider) {
      await new Promise((r) => setTimeout(r, 60));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Pas de connexion internet.');
      const s = db.seances.find((x) => x.id === seanceId);
      const c = db.copies.find((x) => x.seance_id === seanceId && x.user_id === db.session);
      if (!c) throw new Error('Copie introuvable.');
      if (c.rendue_le) throw new Error('Copie déjà rendue.');
      if (!ouverte(s)) throw new Error('Épreuve fermée.');
      const q = db.questions.find((x) => x.id === questionId && x.serie_id === serieDe(s));
      if (!q) throw new Error('Question introuvable.');
      if ((choix || []).some((id) => !q.propositions.some((p) => p.id === id))) throw new Error('Proposition inconnue.');
      if (!questionAccessible(q)) throw new Error('Question pas encore accessible.');
      if (q.type === 'QRP' && new Set(choix || []).size > (q.nb_reponses || 99)) throw new Error(`Trop de cases cochées : ${q.nb_reponses} réponses attendues.`);
      if (q.type === 'QZONE' && texte && (!/^\d{1,3}(\.\d)?,\d{1,3}(\.\d)?(;\d{1,3}(\.\d)?,\d{1,3}(\.\d)?)*$/.test(texte) || lireReperes(texte).length !== texte.split(';').length)) throw new Error('Repères invalides.');
      if (q.type === 'QZONE' && lireReperes(texte).length > (q.nb_reponses || 1)) throw new Error(`Trop de repères : ${q.nb_reponses || 1} attendu(s).`);
      if (c.reponses[questionId]?.validee) throw new Error('Question déjà validée.');
      c.reponses[questionId] = { question_id: questionId, choix: [...new Set(choix || [])], texte: (texte || '').slice(0, 500), validee: !!valider, modifiee_le: new Date().toISOString() };
      sauver();
    },
    async rendreCopie(seanceId) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Pas de connexion internet.');
      const c = db.copies.find((x) => x.seance_id === seanceId && x.user_id === db.session);
      if (c && !c.rendue_le) c.rendue_le = new Date().toISOString();
      sauver();
    },
    // Démo : le « serveur » est l'appareil lui-même.
    async decalageHorloge() {
      return 0;
    },
    async monResultat(seanceId) {
      const s = await this.seance(seanceId);
      if (!s || !publies(s) || qrocEnAttente(serieDe(s)) > 0) return null;
      const notes = notesSerie(serieDe(s), true);
      const moi = notes.find((n) => n.seance_id === seanceId && n.user_id === db.session);
      if (!moi) return null;
      const moyenne = Math.round((100 * notes.reduce((a, n) => a + n.note20, 0)) / notes.length) / 100;
      return { points: moi.points, total: moi.total, note20: moi.note20, moyenne, rang: moi.rang, effectif: notes.length, groupes_restants: groupesRestants(serieDe(s)) };
    },
    async mesEntrainements() {
      return db.entrainements.filter((e) => e.user_id === db.session).sort((a, b) => b.fait_le.localeCompare(a.fait_le));
    },
    async enregistrerEntrainement(seanceId, reponses, points, total) {
      const s = await this.seance(seanceId);
      if (!s || !voirCorrection(serieDe(s))) throw new Error("Vous n'avez pas les droits pour cette action.");
      const e = { id: uid(), user_id: db.session, serie_id: serieDe(s), reponses, points, total, fait_le: new Date().toISOString() };
      db.entrainements.push(e);
      sauver();
      return e;
    },
    async moyennesEpreuve(seanceId) {
      const s = await this.seance(seanceId);
      if (!s) return [];
      if (!estEquipe(profil()) && (!publies(s) || qrocEnAttente(serieDe(s)) > 0)) return [];
      const notes = notesSerie(serieDe(s), true).map((n) => ({ ...n, i: db.inscrits.find((x) => x.email === n.user_id) || {} }));
      const moy = (l) => Math.round((100 * l.reduce((a, n) => a + n.note20, 0)) / l.length) / 100;
      const lignes = [];
      for (const promo of [...new Set(notes.map((n) => n.i.promo).filter(Boolean))].sort()) {
        const dp = notes.filter((n) => n.i.promo === promo);
        lignes.push({ promo, groupe_id: null, groupe: null, moyenne: moy(dp), effectif: dp.length });
        const nomG = (gid) => db.groupes.find((g) => g.id === gid)?.nom || '';
        for (const gid of [...new Set(dp.map((n) => n.i.groupe_id).filter(Boolean))].sort((a, b) => nomG(a).localeCompare(nomG(b), 'fr'))) {
          const dg = dp.filter((n) => n.i.groupe_id === gid);
          lignes.push({ promo, groupe_id: gid, groupe: db.groupes.find((g) => g.id === gid)?.nom || '', moyenne: moy(dg), effectif: dg.length });
        }
      }
      return lignes;
    },
    async resultatsEpreuve(seanceId) {
      exiger(estEquipe);
      const s = db.seances.find((x) => x.id === seanceId);
      return notesSerie(serieDe(s));
    },
    // Même règle que suivi_etudiants (schema.sql).
    async suiviEtudiants() {
      exiger(estEquipe);
      const etudiants = db.inscrits
        .filter((i) => i.role === 'etudiant' && i.actif && i.promo)
        .map((i) => ({ email: i.email, prenom: i.prenom, nom: i.nom, promo: i.promo, groupe_id: i.groupe_id, groupe: db.groupes.find((g) => g.id === i.groupe_id)?.nom || null, compte: true, inscrit_le: i.created_at || null }));
      const finies = db.seances.filter(
        (x) => x.epreuve && (x.categorie || 'conference') === 'conference' && !x.annulee && finie(x) && db.questions.some((q) => q.serie_id === serieDe(x))
      );
      const ids = new Set(finies.map((x) => x.id));
      const copies = db.copies
        .filter((c) => ids.has(c.seance_id))
        .map((c) => {
          const serie = serieDe(finies.find((x) => x.id === c.seance_id));
          const questions = db.questions.filter((q) => q.serie_id === serie);
          return { serie, seance_id: c.seance_id, email: c.user_id, note20: noterCopie(questions, db.corrections, c.reponses).note20 };
        });
      return calculerSuivi({
        etudiants,
        epreuves: finies.map((x) => ({ id: x.id, serie: serieDe(x), promos: x.promos, groupes: x.groupes, debut: x.debut })),
        copies,
        depuis: (db.passages || []).at(-1) || null,
      });
    },
    async copiesEpreuve(seanceId) {
      exiger(estEquipe);
      const s = db.seances.find((x) => x.id === seanceId);
      const ids = new Set(db.seances.filter((x) => serieDe(x) === serieDe(s)).map((x) => x.id));
      return db.copies.filter((c) => ids.has(c.seance_id)).map((c) => ({ ...structuredClone(c), reponses: Object.values(c.reponses) }));
    },

    async annonces() {
      const p = profil();
      return db.annonces.filter((a) => peutVoirAnnonce(p, a)).sort((a, b) => b.publiee_le.localeCompare(a.publiee_le));
    },
    async annoncesLues() {
      return new Set(db.lues[db.session] || []);
    },
    async marquerLues(ids) {
      const deja = new Set(db.lues[db.session] || []);
      ids.forEach((i) => deja.add(i));
      db.lues[db.session] = [...deja];
      sauver();
    },

    async groupes() {
      exiger((p) => !!p);
      return [...db.groupes].sort((a, b) => (a.promo + a.nom).localeCompare(b.promo + b.nom));
    },
    async creerGroupe(promo, nom) {
      exiger(estAdmin);
      if (db.groupes.some((g) => g.promo === promo && g.nom === nom)) throw new Error('Ce groupe existe déjà.');
      const g = { id: uid(), promo, nom };
      db.groupes.push(g);
      sauver();
      return g;
    },
    async supprimerGroupe(id) {
      exiger(estAdmin);
      db.groupes = db.groupes.filter((g) => g.id !== id);
      db.inscrits.forEach((i) => i.groupe_id === id && (i.groupe_id = null));
      sauver();
    },
    async inscrits() {
      exiger(estAdmin);
      return [...db.inscrits].sort((a, b) => (a.nom + a.prenom).localeCompare(b.nom + b.prenom));
    },
    async enregistrerInscrits(lignes) {
      exiger(estAdmin);
      for (const l of lignes) {
        const i = db.inscrits.find((x) => x.email === l.email);
        if (i) Object.assign(i, l);
        else db.inscrits.push({ actif: true, groupe_id: null, ...l, created_at: new Date().toISOString() });
      }
      sauver();
    },
    async modifierInscrit(email, champs) {
      exiger(estAdmin);
      Object.assign(db.inscrits.find((x) => x.email === email), champs);
      sauver();
    },
    async appareilsComptes() {
      exiger(estAdmin);
      return Object.fromEntries(
        Object.entries(db.appareils)
          .filter(([, e]) => e.appareils.length)
          .map(([email, e]) => [email, { email, nb: e.appareils.length, libelles: e.appareils.map((a) => a.libelle), vu_le: e.appareils.map((a) => a.vu_le).sort().pop() }])
      );
    },
    async effacerAppareils(email) {
      exiger(estAdmin);
      const n = db.appareils[email]?.appareils.length || 0;
      if (db.appareils[email]) db.appareils[email].appareils = [];
      sauver();
      return n;
    },
    async supprimerCompte(email) {
      exiger(estAdmin);
      if (email === db.session) throw new Error('Vous ne pouvez pas supprimer votre propre compte');
      const copies = db.copies.filter((c) => c.user_id === email).length;
      db.inscrits = db.inscrits.filter((i) => i.email !== email);
      db.copies = db.copies.filter((c) => c.user_id !== email);
      db.entrainements = db.entrainements.filter((e) => e.user_id !== email);
      delete db.lues[email];
      delete db.appareils[email];
      sauver();
      return copies;
    },
    async passageAnnee() {
      exiger(estAdmin);
      let n = 0;
      const suivante = { D1: 'D2', D2: 'D3', D3: 'D4' };
      for (const i of db.inscrits) {
        if (i.role !== 'etudiant' || !i.actif) continue;
        if (i.promo === 'D4') i.actif = false;
        else if (suivante[i.promo]) {
          i.promo = suivante[i.promo];
          i.groupe_id = null;
          n++;
        }
      }
      (db.passages ??= []).push(new Date().toISOString());
      sauver();
      return n;
    },
    async enregistrerSeance(seance) {
      exiger(estEquipe);
      if (seance.id) {
        const s = db.seances.find((x) => x.id === seance.id);
        const { cree_par_nom, ...champs } = seance;
        Object.assign(s, champs);
        sauver();
        return s;
      }
      // Comme la base : l'auteur est le compte connecté, fixé à la création.
      const p = profil();
      const s = { ...seance, id: uid(), cree_par_nom: `${p.prenom || ''} ${p.nom || ''}`.trim() || p.email };
      db.seances.push(s);
      sauver();
      return s;
    },
    async supprimerSeance(id) {
      exiger(estEquipe);
      db.seances = db.seances.filter((s) => s.id !== id);
      db.documents = db.documents.filter((d) => d.seance_id !== id);
      db.copies = db.copies.filter((c) => c.seance_id !== id);
      db.seances.forEach((x) => x.serie === id && (x.serie = null));
      importer(db, id, []); // le QCM de la série part avec la séance d'origine
      sauver();
    },
    async ajouterDocument(seanceId, type, fichier) {
      exiger(estEquipe);
      const d = { id: uid(), seance_id: seanceId, type, titre: fichier.name.replace(/\.pdf$/i, ''), chemin: `demo/${fichier.name}` };
      db.documents.push(d);
      sauver();
      return d;
    },
    async supprimerDocument(doc) {
      exiger(estEquipe);
      db.documents = db.documents.filter((d) => d.id !== doc.id);
      sauver();
    },
    async fiches() {
      await chargerLisa();
      const p = profil();
      const ordre = (a, b) => a.matiere.localeCompare(b.matiere) || (a.item ?? 1e9) - (b.item ?? 1e9) || a.titre.localeCompare(b.titre);
      return db.fiches.filter((f) => peutVoirFiche(p, f)).sort(ordre);
    },
    async fiche(id) {
      await chargerLisa();
      const f = db.fiches.find((x) => x.id === id);
      if (!f || !peutVoirFiche(profil(), f)) return null;
      return { ...f, contenu: contenus.get(f.cle) ?? null };
    },
    async importerFichesLisa(fiches, promos, progression = () => {}) {
      exiger(estEquipe);
      await chargerLisa();
      let faites = 0;
      for (const f of fiches) {
        const { contenu, ...ligne } = f;
        const deja = db.fiches.find((x) => x.cle === f.cle);
        if (deja) Object.assign(deja, ligne, { promos, chemin: null });
        else db.fiches.push({ id: uid(), ...ligne, promos, chemin: null, created_at: new Date().toISOString() });
        contenus.set(f.cle, contenu);
        if (++faites % 40 === 0) progression(faites, fiches.length);
      }
      progression(faites, fiches.length);
      sauver();
      return faites;
    },
    async ajouterFiche({ type, titre, matiere, item, promos }, fichier) {
      exiger(estEquipe);
      const f = { id: uid(), type, titre, matiere, item: item || null, promos, chemin: `demo/fiches/${fichier.name}`, created_at: new Date().toISOString() };
      db.fiches.push(f);
      sauver();
      return f;
    },
    async supprimerFiche(fiche) {
      exiger(estEquipe);
      db.fiches = db.fiches.filter((f) => f.id !== fiche.id);
      if (fiche.cle) contenus.delete(fiche.cle);
      sauver();
    },
    // ---------- Stages ----------
    async listeStages(promo) {
      const d = await chargerStages();
      return d.listes[promo] || null;
    },
    async servicesStages() {
      const d = await chargerStages();
      return d.services;
    },
    // Avis anonymes : on ne renvoie que la promo et la date, et « moi » pour les siens.
    async avisStages() {
      const d = await chargerStages();
      const moi = profil()?.email;
      const app = (db.avisStages || []).map(({ user_id, ...a }) => ({ ...a, source: 'app', moi: user_id === moi }));
      return [...d.avis, ...app];
    },
    async enregistrerAvisStage(avis) {
      await chargerStages();
      const p = profil();
      if (!p) throw new Error('Connectez-vous.');
      const aujourdhui = new Date().toISOString().slice(0, 10);
      const existant = db.avisStages.find((a) => a.user_id === p.email && a.cle === avis.cle);
      const ligne = { cle: avis.cle, note: avis.note, periode: avis.periode, champs: avis.champs, promo: p.promo || '', date: aujourdhui, user_id: p.email };
      if (existant) Object.assign(existant, ligne);
      else db.avisStages.push({ id: uid(), ...ligne });
      sauver();
    },
    async mesDatesAvisStages() {
      await chargerStages();
      const p = profil();
      return db.avisStages.filter((a) => a.user_id === p?.email).map((a) => a.date);
    },
    async supprimerAvisStage(cle) {
      await chargerStages();
      const p = profil();
      db.avisStages = db.avisStages.filter((a) => !(a.user_id === p?.email && a.cle === cle));
      sauver();
    },
    // ---------- EDN Tracker ----------
    async itemsProgramme(promo) {
      await chargerItems();
      const p = profil();
      const cible = estEquipe(p) ? promo : p?.promo;
      return programmePour(cible, db.itemsProgramme);
    },
    async mesRevisions() {
      await chargerItems();
      return Object.values(mesRevs());
    },
    async enregistrerRevision(rev) {
      await chargerItems();
      mesRevs()[rev.cle] = { ...rev };
      sauver();
    },
    async supprimerRevision(cle) {
      await chargerItems();
      delete mesRevs()[cle];
      sauver();
    },
    async remplacerProgramme(promo, items) {
      exiger(estEquipe);
      await chargerItems();
      db.itemsProgramme = db.itemsProgramme.filter((i) => i.promo !== promo);
      items.forEach((it, ordre) => db.itemsProgramme.push({ id: uid(), ...it, promo, ordre }));
      sauver();
      return items.length;
    },
    async couvertureItems(promo) {
      exiger(estEquipe);
      await chargerItems();
      const etudiants = db.inscrits.filter((i) => i.actif && i.role === 'etudiant' && i.promo === promo);
      const parCle = new Map();
      for (const e of etudiants) {
        for (const r of Object.values(db.revisions[e.email] || {})) {
          const c = parCle.get(r.cle) || { cle: r.cle, j0: 0, j30: 0 };
          if (r.j0_fait) c.j0++;
          if (r.j30_fait) c.j30++;
          parCle.set(r.cle, c);
        }
      }
      return { etudiants: etudiants.length, parCle: [...parCle.values()] };
    },
    async publierAnnonce(texte, promos) {
      exiger(estAdmin);
      const a = { id: uid(), texte, promos, publiee_le: new Date().toISOString() };
      db.annonces.push(a);
      sauver();
      return a;
    },
    async supprimerAnnonce(id) {
      exiger(estAdmin);
      db.annonces = db.annonces.filter((a) => a.id !== id);
      sauver();
    },
  };
}
