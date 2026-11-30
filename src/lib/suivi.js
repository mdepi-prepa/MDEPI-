// Suivi des étudiants (Back-office) : pour chaque étudiant actif, les
// épreuves notées terminées qui le concernent, ses copies, ses absences
// (épreuve terminée de sa promo et de son groupe, sans copie), son rang moyen
// dans sa promo et sa note moyenne. Mêmes règles que suivi_etudiants
// (supabase/schema.sql) ; sert au mode démo et aux tests.
//
// Seule compte l'année en cours (épreuves commencées depuis le dernier passage
// d'année), et un étudiant n'est jamais absent d'une épreuve commencée avant
// son ajout à la liste des inscrits.
//
// Entrées :
//   etudiants : [{ email, prenom, nom, promo, groupe_id, groupe, inscrit_le? }]
//   epreuves  : séances notées terminées, non annulées, de catégorie
//               « conference » et dont la série a un QCM : [{ id?, serie, promos, groupes, debut? }]
//   copies    : copies de ces séances : [{ serie, email, note20, seance_id? }]
//   depuis    : date du dernier passage d'année (facultatif)
export function calculerSuivi({ etudiants, epreuves: toutes, copies: toutesCopies, depuis = null }) {
  const t = (d) => (d ? new Date(d).getTime() : -Infinity);
  const epreuves = toutes.filter((x) => t(x.debut) >= t(depuis));
  const gardees = new Set(epreuves.map((x) => x.id));
  const copies = toutesCopies.filter((c) => !c.seance_id || gardees.has(c.seance_id));
  const parEmail = new Map(etudiants.map((e) => [e.email, e]));
  // Une note par étudiant et par série (la meilleure s'il y avait deux copies).
  const notes = new Map();
  for (const c of copies) {
    const e = parEmail.get(c.email);
    if (!e) continue;
    const k = `${c.serie}|${c.email}`;
    if (!notes.has(k) || notes.get(k).note20 < c.note20) notes.set(k, { serie: c.serie, email: c.email, promo: e.promo, note20: c.note20 });
  }
  // Rang dans la promo, épreuve par épreuve (ex aequo : même rang).
  const groupesNotes = new Map();
  for (const n of notes.values()) {
    const k = `${n.serie}|${n.promo}`;
    if (!groupesNotes.has(k)) groupesNotes.set(k, []);
    groupesNotes.get(k).push(n);
  }
  for (const liste of groupesNotes.values()) {
    for (const n of liste) {
      n.rang = 1 + liste.filter((o) => o.note20 > n.note20).length;
      n.effectif = liste.length;
    }
  }
  const moyenne = (xs, chiffres) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10 ** chiffres) / 10 ** chiffres : null);

  return etudiants
    .map((e) => {
      const miennes = [...notes.values()].filter((n) => n.email === e.email);
      const composees = new Set(miennes.map((n) => n.serie));
      const concernees = new Set(composees);
      for (const x of epreuves) {
        if (x.promos.includes(e.promo) && (!x.groupes.length || x.groupes.includes(e.groupe_id)) && t(x.debut) >= t(e.inscrit_le)) concernees.add(x.serie);
      }
      return {
        ...e,
        epreuves: concernees.size,
        composees: composees.size,
        absences: [...concernees].filter((s) => !composees.has(s)).length,
        rang_moyen: moyenne(miennes.map((n) => n.rang), 1),
        effectif_moyen: moyenne(miennes.map((n) => n.effectif), 0),
        note_moyenne: moyenne(miennes.map((n) => n.note20), 2),
      };
    })
    .sort((a, b) => a.promo.localeCompare(b.promo) || comparerNoms(a, b));
}

// Ordre alphabétique du nom, puis du prénom (accents et majuscules ignorés).
export function comparerNoms(a, b) {
  return (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' }) || (a.prenom || '').localeCompare(b.prenom || '', 'fr', { sensitivity: 'base' });
}
