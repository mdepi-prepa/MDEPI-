// EDN Tracker : liste des items du programme MDEPi par promo et révisions
// espacées de chaque étudiant (J0, puis J7 et J30 programmées toutes seules),
// sur le modèle de l'« EDN Master Tracker » Notion.
//
// Une révision est rangée par « clé » d'item : le n° d'item (« 203 »), pour
// qu'une J0 faite en Cardio compte aussi en Pneumo ; « 45-mucoviscidose »
// quand une même matière découpe un item en plusieurs lignes ; « hc-… » pour
// les cours hors concours sans numéro.

export const ETAPES = ['J0', 'J7', 'J30'];
export const ECARTS = [0, 7, 30]; // jours après la J0
export const PRIORITES = { imp: 'Impératif', poss: 'Si possible', coll: 'Autre collège' };

// Listes suivies par chaque promo (décision de julien du 30/11/2026) : la D1
// reprend Cardio et Neuro de la liste D2, la D4 toutes les matières des
// listes D2 et D3. Seules les listes D2 et D3 sont importées (back-office).
export const SOURCES_PROMO = {
  D1: { D2: ['cardio', 'neuro'] },
  D2: { D2: null },
  D3: { D3: null },
  D4: { D2: null, D3: null },
};
export const PROMOS_IMPORT = ['D2', 'D3'];

// Liste d'items d'une promo à partir des lignes importées (toutes promos).
export function programmePour(promo, lignes) {
  const out = [];
  Object.entries(SOURCES_PROMO[promo] || {}).forEach(([source, matieres], i) => {
    lignes
      .filter((l) => l.promo === source && (!matieres || matieres.includes(sansAccents(l.matiere).trim())))
      .sort((a, b) => a.ordre - b.ordre)
      .forEach((l) => out.push({ ...l, ordre: i * 100000 + l.ordre }));
  });
  return out;
}

// ---------- Dates (chaînes AAAA-MM-JJ, heure locale) ----------
const deux = (n) => String(n).padStart(2, '0');
export function jourLocal(d = new Date()) {
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}
export function ajouterJours(jour, n) {
  const [a, m, j] = jour.split('-').map(Number);
  return jourLocal(new Date(a, m - 1, j + n));
}
export function ecartJours(de, a) {
  const t = (x) => {
    const [y, m, j] = x.split('-').map(Number);
    return Date.UTC(y, m - 1, j);
  };
  return Math.round((t(a) - t(de)) / 86400000);
}
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export function jourCourt(jour) {
  const [a, m, j] = jour.split('-').map(Number);
  const d = new Date(a, m - 1, j);
  return `${JOURS[d.getDay()]} ${j} ${MOIS[m - 1]}`;
}
// « aujourd'hui », « demain », « hier », « il y a 3 j » ou la date.
export function quand(jour, auj = jourLocal()) {
  const n = ecartJours(auj, jour);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  if (n === -1) return 'hier';
  if (n < 0) return `il y a ${-n} j`;
  return jourCourt(jour);
}

// ---------- Révisions ----------
// Une révision : { cle, j0, j7, j30 (dates prévues), j0_fait, j7_fait, j30_fait, supp }.
const champ = (k) => ['j0', 'j7', 'j30'][k];

// Étape en cours : 0 (J0), 1 (J7), 2 (J30), 3 (terminé), null (pas planifié).
export function etape(rev) {
  if (!rev?.j0) return null;
  for (let k = 0; k < 3; k++) if (!rev[champ(k) + '_fait']) return k;
  return 3;
}
export const datePrevue = (rev, k) => rev?.[champ(k)] || null;

export function planifier(cle, jour) {
  return { cle, j0: jour, j7: null, j30: null, j0_fait: null, j7_fait: null, j30_fait: null, supp: 0 };
}

// Coche l'étape en cours et programme la suivante.
export function valider(rev, auj = jourLocal()) {
  const k = etape(rev);
  if (k === null || k === 3) return rev;
  const r = { ...rev, [champ(k) + '_fait']: auj };
  if (k === 0) {
    r.j0 = auj;
    r.j7 = ajouterJours(auj, 7);
    r.j30 = ajouterJours(auj, 30);
  } else if (k === 1) {
    r.j7 = auj;
    // J30 = 30 jours après la J0, et jamais avant demain.
    const cible = ajouterJours(r.j0_fait || r.j0, 30);
    r.j30 = ecartJours(auj, cible) >= 1 ? cible : ajouterJours(auj, 1);
  } else {
    r.j30 = auj;
  }
  return r;
}

// Nouvelle date pour l'étape en cours (révision en retard, report…).
export function recaler(rev, jour) {
  const k = etape(rev);
  if (k === null || k === 3) return rev;
  return { ...rev, [champ(k)]: jour };
}

export const ajouterSupplementaire = (rev) => ({ ...rev, supp: (rev.supp || 0) + 1 });

// Une seule ligne par clé (un item listé dans deux matières n'est révisé qu'une fois).
export function parCle(items) {
  const vus = new Map();
  for (const it of items) if (!vus.has(it.cle)) vus.set(it.cle, it);
  return [...vus.values()];
}

// Révisions du jour : en retard d'abord, puis celles d'aujourd'hui.
export function aReviser(items, revs, auj = jourLocal()) {
  const out = [];
  for (const it of parCle(items)) {
    const rev = revs.get(it.cle);
    const k = etape(rev);
    if (k === null || k === 3) continue;
    const d = datePrevue(rev, k);
    if (d && d <= auj) out.push({ item: it, rev, etape: k, date: d, retard: d < auj });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.etape - b.etape);
}

// Nombre de révisions prévues pour chacun des 7 prochains jours (aujourd'hui compris, retards inclus).
export function semaine(revs, auj = jourLocal()) {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const rev of revs.values()) {
    const k = etape(rev);
    const d = datePrevue(rev, k);
    if (k === null || k === 3 || !d) continue;
    const e = Math.max(0, ecartJours(auj, d));
    if (e < 7) n[e]++;
  }
  return n;
}

// Items prévus pour chacun des 7 prochains jours (même découpage que
// semaine() : le jour 0 contient aussi les retards, en tête).
export function revisionsSemaine(items, revs, auj = jourLocal()) {
  const jours = [[], [], [], [], [], [], []];
  for (const it of parCle(items)) {
    const rev = revs.get(it.cle);
    const k = etape(rev);
    if (k === null || k === 3) continue;
    const d = datePrevue(rev, k);
    if (!d) continue;
    const e = Math.max(0, ecartJours(auj, d));
    if (e < 7) jours[e].push({ item: it, rev, etape: k, date: d, retard: d < auj });
  }
  for (const j of jours) j.sort((a, b) => a.date.localeCompare(b.date) || a.etape - b.etape || String(a.item.numero).localeCompare(String(b.item.numero), 'fr', { numeric: true }));
  return jours;
}

// Avancement d'une matière (comme Notion : la barre compte les J0 faites).
export function bilanMatiere(items, revs) {
  let j0 = 0;
  let planifies = 0;
  let termines = 0;
  for (const it of items) {
    const rev = revs.get(it.cle);
    const k = etape(rev);
    if (k === null) continue;
    planifies++;
    if (k >= 1) j0++;
    if (k === 3) termines++;
  }
  return { n: items.length, j0, planifies, termines };
}

export function messagePlanification({ n, planifies }) {
  if (!planifies) return 'Aucune révision planifiée';
  if (planifies === n) return 'Toutes les révisions sont planifiées';
  return `Planification : ${Math.round((100 * planifies) / n)} %`;
}

// Matières dans l'ordre de l'Excel, chacune avec ses items.
export function grouperMatieres(items) {
  const m = new Map();
  for (const it of [...items].sort((a, b) => a.ordre - b.ordre)) {
    if (!m.has(it.matiere)) m.set(it.matiere, []);
    m.get(it.matiere).push(it);
  }
  return [...m];
}

export const sansAccents = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function chercher(items, texte) {
  const q = sansAccents(texte).trim();
  if (!q) return [];
  return items.filter(
    (it) => sansAccents(it.nom).includes(q) || (String(it.numero).match(/\d+/g) || []).includes(q) || sansAccents(it.numero) === q || sansAccents(it.matiere) === q
  );
}

// « 155 / 349 » → « 155 », « HC » → « HC ».
export function numeroCourt(numero) {
  if (!numero) return '–';
  const n = String(numero).match(/\d+/);
  return n ? n[0] : /hc/i.test(numero) ? 'HC' : String(numero).slice(0, 3);
}
export function numeroPrincipal(numero) {
  const n = String(numero ?? '').match(/\d+/);
  return n ? Number(n[0]) : null;
}

// ---------- Lecture des listings Excel (« Listing items D2.xlsx ») ----------
// Chaque onglet empile des matières : une ligne dont la 1re colonne est
// remplie ouvre une matière (« Cardio (23) »), puis une ligne par item :
// B nom, C numéro, D « à faire impérativement », E « si possible »,
// F « sur le collège indiqué », J « Été » (D2).

const slug = (t) =>
  sansAccents(t)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

const texte = (v) => (v === null || v === undefined ? '' : String(v).trim());
const numero = (v) => (typeof v === 'number' ? String(Math.round(v)) : texte(v).replace(/\.0$/, ''));
const nomMatiere = (t) => {
  const s = t.replace(/\s*\(\d+\)\s*$/, '').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// feuilles : [{ nom, lignes: [[A, B, C, …], …] }] → { items, alertes }.
export function lireListing(feuilles, promo) {
  const items = [];
  const alertes = [];
  let ordre = 0;
  for (const f of feuilles) {
    if (/^entra[iî]nement/i.test(f.nom.trim())) continue;
    let matiere = null;
    for (const l of f.lignes) {
      const a = texte(l[0]);
      const nom = texte(l[1]);
      if (a) {
        matiere = nomMatiere(a);
        if (/^nom/i.test(nom)) continue; // ligne d'en-tête
      }
      if (!matiere || !nom) {
        if (matiere && !nom && texte(l[2])) alertes.push(`${matiere} : item ${numero(l[2])} sans nom, ignoré.`);
        continue;
      }
      const num = numero(l[2]);
      const imp = texte(l[3]);
      const poss = texte(l[4]);
      const college = texte(l[5]);
      const priorite = imp ? 'imp' : poss ? 'poss' : college ? 'coll' : '';
      // Ressources (« Tour de Pezel ») : ni numéro, ni consigne.
      if (!num && !priorite) continue;
      items.push({
        promo,
        matiere,
        ordre: ordre++,
        numero: num || 'HC',
        cle: '',
        nom,
        priorite,
        college,
        ete: !!texte(l[9]) && /^[xX]/.test(texte(l[9])),
        note: imp.length > 2 ? imp.replace(/^x\s*/i, '').replace(/^\(|\)$/g, '') : '',
      });
    }
  }
  // Clés : n° d'item, sauf si la même matière le découpe en plusieurs lignes.
  const compte = new Map();
  for (const it of items) {
    const n = numeroPrincipal(it.numero);
    if (n !== null) compte.set(`${it.matiere}|${n}`, (compte.get(`${it.matiere}|${n}`) || 0) + 1);
  }
  const vues = new Set();
  for (const it of items) {
    const n = numeroPrincipal(it.numero);
    it.cle = n === null ? `hc-${slug(it.nom)}` : compte.get(`${it.matiere}|${n}`) > 1 ? `${n}-${slug(it.nom)}` : String(n);
    const k = `${it.matiere}|${it.cle}`;
    if (vues.has(k)) alertes.push(`${it.matiere} : « ${it.nom} » (${it.numero}) apparaît deux fois.`);
    vues.add(k);
  }
  return { items, alertes };
}

// Lecture d'un .xlsx avec JSZip (un .xlsx est un dossier zippé de fichiers XML).
const entites = (t) =>
  t.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e) =>
    ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[e.toLowerCase()] ??
    String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
  );
const textes = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => entites(m[1])).join('');
const colonne = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function lireXlsx(donnees, JSZip) {
  const zip = await JSZip.loadAsync(donnees);
  const lire = async (chemin) => (await zip.file(chemin)?.async('string')) ?? null;
  const partages = [...((await lire('xl/sharedStrings.xml')) || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textes(m[1]));
  const classeur = await lire('xl/workbook.xml');
  const liens = (await lire('xl/_rels/workbook.xml.rels')) || '';
  if (!classeur) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx).");
  const cibles = new Map([...liens.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [m[0].match(/Id="([^"]+)"/)?.[1], m[0].match(/Target="([^"]+)"/)?.[1]]));
  const feuilles = [];
  for (const m of classeur.matchAll(/<sheet\b[^>]*>/g)) {
    const nom = entites(m[0].match(/name="([^"]*)"/)?.[1] || '');
    const cible = cibles.get(m[0].match(/r:id="([^"]+)"/)?.[1]);
    if (!cible) continue;
    const xml = (await lire(cible.startsWith('/') ? cible.slice(1) : 'xl/' + cible.replace(/^\.\//, ''))) || '';
    const lignes = [];
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const ligne = [];
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1];
        const ref = attrs.match(/r="([A-Z]+)\d+"/)?.[1];
        const type = attrs.match(/t="([^"]+)"/)?.[1];
        const corps = c[2] || '';
        const v = corps.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let val = null;
        if (type === 's') val = partages[Number(v)] ?? null;
        else if (type === 'inlineStr') val = textes(corps);
        else if (type === 'b') val = v === '1' ? 'x' : null; // case à cocher : VRAI = « x »
        else if (type === 'str' || type === 'e') val = v !== undefined ? entites(v) : null;
        else if (v !== undefined) val = Number(v);
        ligne[ref ? colonne(ref) : ligne.length] = val;
      }
      lignes.push(ligne);
    }
    feuilles.push({ nom, lignes });
  }
  return feuilles;
}

// ---------- Modification à la main d'une liste (back-office) ----------
// La liste modifiée est renvoyée entière, dans l'ordre, puis enregistrée comme
// un import (remplacerProgramme). La clé d'un item déjà là est gardée tant
// que son n° ne change pas : les révisions des étudiants le suivent.

function nouvelleCle(it, autres) {
  const n = numeroPrincipal(it.numero);
  if (n === null) return `hc-${slug(it.nom)}`;
  const decoupe = autres.some((a) => a.matiere === it.matiere && numeroPrincipal(a.numero) === n);
  return decoupe ? `${n}-${slug(it.nom)}` : String(n);
}

const renumeroter = (liste) => liste.map((it, ordre) => ({ ...it, ordre }));

// id : item modifié (null pour un nouvel item). Renvoie { items } ou { erreur }.
export function enregistrerItem(items, id, champs) {
  const liste = [...items].sort((a, b) => a.ordre - b.ordre);
  const i = id == null ? -1 : liste.findIndex((it) => it.id === id);
  if (id != null && i < 0) return { erreur: "Cet item n'est plus dans la liste : rechargez la page." };
  const ancien = i >= 0 ? liste[i] : null;
  const priorite = ['imp', 'poss', 'coll'].includes(champs.priorite) ? champs.priorite : '';
  const it = {
    ...(ancien || {}),
    matiere: texte(champs.matiere).replace(/\s+/g, ' '),
    numero: texte(champs.numero) || 'HC',
    nom: texte(champs.nom).replace(/\s+/g, ' '),
    priorite,
    college: texte(champs.college),
    ete: !!champs.ete,
    note: texte(champs.note),
  };
  if (!it.nom) return { erreur: "Indiquez l'intitulé de l'item." };
  if (!it.matiere) return { erreur: 'Indiquez la matière.' };
  // Même matière écrite autrement (« cardio ») : on reprend l'orthographe de la liste.
  const memeMatiere = liste.find((a) => sansAccents(a.matiere).trim() === sansAccents(it.matiere));
  if (memeMatiere) it.matiere = memeMatiere.matiere;
  const autres = liste.filter((_, k) => k !== i);
  const garder = ancien && numeroPrincipal(ancien.numero) === numeroPrincipal(it.numero);
  it.cle = garder ? ancien.cle : nouvelleCle(it, autres);
  const doublon = autres.find((a) => a.matiere === it.matiere && a.cle === it.cle);
  if (doublon) return { erreur: `${it.matiere} contient déjà l'item ${doublon.numero} « ${doublon.nom} ».` };

  if (ancien && ancien.matiere === it.matiere) {
    autres.splice(i, 0, it); // reste à sa place
  } else {
    // Nouvel item ou changement de matière : à la fin de la matière (nouvelle matière : à la fin de la liste).
    let fin = -1;
    autres.forEach((a, k) => {
      if (a.matiere === it.matiere) fin = k;
    });
    autres.splice(fin < 0 ? autres.length : fin + 1, 0, it);
  }
  return { items: renumeroter(autres) };
}

export function supprimerItem(items, id) {
  return renumeroter([...items].sort((a, b) => a.ordre - b.ordre).filter((it) => it.id !== id));
}
