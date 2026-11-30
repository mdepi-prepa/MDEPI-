// Correction des QROC par Claude (IA d'Anthropic).
// Après une épreuve, les réponses que la correction automatique ne reconnaît
// pas (ou accepte seulement car proches) sont envoyées à Claude avec la
// question, les réponses acceptées et le commentaire de correction. Claude
// propose pour chacune : juste (1 point), acceptable (0,5) ou fausse (0), avec
// une courte raison. L'équipe valide d'un clic, ou corrige une proposition :
// rien ne change dans les notes tant que l'équipe n'a pas validé.
//
// Rien d'identifiant n'est envoyé : ni nom, ni e-mail, ni numéro d'étudiant,
// seulement le texte des réponses (regroupées, comme à l'écran).
// L'appel à Claude se fait dans la fonction Supabase « corriger-qroc »
// (supabase/functions/corriger-qroc), qui garde la clé API secrète.

import { cle, distance } from './qroc.js';

export const DECISIONS = {
  juste: { libelle: 'Juste', liste: 'reponses_qroc', points: '1 point' },
  partielle: { libelle: 'Acceptable', liste: 'partielles_qroc', points: '0,5 point' },
  fausse: { libelle: 'Fausse', liste: 'refusees_qroc', points: '0 point' },
};

// Texte sans balises HTML (énoncés stockés en HTML).
export const texteBrut = (h) =>
  String(h ?? '')
    .replace(/<img[^>]*>/gi, ' [image] ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

// Demande envoyée à la fonction : une entrée par QROC qui a des réponses à corriger.
// listes : [{ q, g }] comme dans l'écran « Correction des QROC ».
export function demandeCorrection(listes, corrections) {
  return listes
    .map(({ q, g }) => {
      const c = corrections[q.id] || {};
      const reponses = g.filter((x) => x.mode === 'faux' || x.mode === 'approche').map((x) => x.textes[0]);
      if (!reponses.length) return null;
      return {
        id: q.id,
        contexte: texteBrut(q.dossier?.contexte || '').slice(0, 4000),
        enonce: texteBrut(q.enonce).slice(0, 3000),
        acceptees: c.reponses_qroc || [],
        partielles: c.partielles_qroc || [],
        refusees: c.refusees_qroc || [],
        commentaire: texteBrut(c.commentaire || '').slice(0, 3000),
        reponses,
      };
    })
    .filter(Boolean);
}

// Ne garde que les propositions valides et qui portent sur des réponses demandées.
// propositions : { [questionId]: [{ reponse, decision, raison }] }
export function propositionsValides(demande, propositions) {
  const res = {};
  for (const d of demande) {
    const voulues = new Map(d.reponses.map((r) => [cle(r), r]));
    const liste = [];
    for (const p of propositions?.[d.id] || []) {
      const r = voulues.get(cle(p?.reponse));
      if (!r || !DECISIONS[p.decision]) continue;
      liste.push({ reponse: r, decision: p.decision, raison: String(p.raison || '').slice(0, 300) });
      voulues.delete(cle(r));
    }
    if (liste.length) res[d.id] = liste;
  }
  return res;
}

// Range une réponse dans une seule liste : acceptées, acceptables (0,5) ou refusées.
export function ranger(c, texte, liste) {
  const sans = (l) => (l || []).filter((r) => cle(r) !== cle(texte));
  const r = { reponses_qroc: sans(c.reponses_qroc), partielles_qroc: sans(c.partielles_qroc), refusees_qroc: sans(c.refusees_qroc) };
  r[liste].push(texte);
  return r;
}

// Nouvelle correction d'une question une fois les propositions de Claude validées.
export function appliquerPropositions(c, liste) {
  return liste.reduce((acc, p) => ranger(acc, p.reponse, DECISIONS[p.decision].liste), {
    reponses_qroc: [...(c.reponses_qroc || [])],
    partielles_qroc: [...(c.partielles_qroc || [])],
    refusees_qroc: [...(c.refusees_qroc || [])],
  });
}

// Correction « de démonstration » (sans Claude), pour le mode démo et les tests :
// juste si la réponse contient tous les mots d'une réponse acceptée,
// acceptable si elle en contient la moitié, fausse sinon.
export function propositionsDemo(demande) {
  const res = {};
  for (const d of demande) {
    res[d.id] = d.reponses.map((r) => {
      const mr = new Set(cle(r).split(' '));
      let meilleur = 0;
      let modele = '';
      for (const a of d.acceptees) {
        const ma = cle(a).split(' ').filter(Boolean);
        const proche = (m) => mr.has(m) || [...mr].some((x) => x.length >= 6 && m.length >= 6 && distance(x, m) <= 2);
        const part = ma.filter(proche).length / (ma.length || 1);
        if (part > meilleur) [meilleur, modele] = [part, a];
      }
      const connu = d.exemples?.[cle(r)];
      if (connu) return { reponse: r, ...connu };
      if (meilleur >= 1) return { reponse: r, decision: 'juste', raison: `Même sens que « ${modele} ».` };
      if (meilleur >= 0.5) return { reponse: r, decision: 'partielle', raison: `Incomplète par rapport à « ${modele} ».` };
      return { reponse: r, decision: 'fausse', raison: 'Ne correspond à aucune réponse attendue.' };
    });
  }
  return res;
}
