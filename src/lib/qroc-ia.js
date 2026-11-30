// Correction automatique des QROC par Claude (IA d'Anthropic).
// Dès que les copies sont rendues, les réponses que la correction tolérante
// (qroc.js) ne reconnaît pas sont corrigées par Claude dans la fonction
// Supabase « corriger-qroc » (supabase/functions/corriger-qroc) : juste
// (1 point), acceptable (0,5) ou fausse (0), raison gardée dans avis_qroc.
// L'équipe peut ensuite changer chaque décision au back-office.
// Rien d'identifiant n'est envoyé : seulement le texte des réponses.
//
// Ce fichier : libellés communs, rangement d'une réponse, et correction
// simulée du mode démo.

import { cle, distance } from './qroc.js';

export const DECISIONS = {
  juste: { libelle: 'Juste', liste: 'reponses_qroc', points: '1 point' },
  partielle: { libelle: 'Acceptable', liste: 'partielles_qroc', points: '0,5 point' },
  fausse: { libelle: 'Fausse', liste: 'refusees_qroc', points: '0 point' },
};

// Range une réponse dans une seule liste : acceptées, acceptables (0,5) ou refusées.
export function ranger(c, texte, liste) {
  const sans = (l) => (l || []).filter((r) => cle(r) !== cle(texte));
  const r = { reponses_qroc: sans(c.reponses_qroc), partielles_qroc: sans(c.partielles_qroc), refusees_qroc: sans(c.refusees_qroc) };
  r[liste].push(texte);
  return r;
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
