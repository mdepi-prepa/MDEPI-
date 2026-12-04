// Accès aux données via Supabase. La sécurité (qui voit quoi) est assurée
// par la base elle-même (règles RLS de supabase/schema.sql) : ce fichier
// ne fait que lire et écrire.
import { createClient } from '@supabase/supabase-js';
import { serieDe, imagesUtilisees, nomImageStockage, renommerImages } from '../lib/qcm.js';
import { SOURCES_PROMO, programmePour } from '../lib/items.js';
import { cleAppareil, empreinteAppareil, libelleAppareil, MESSAGES_APPAREIL } from '../lib/appareil.js';

const DEJA_COMMENCE = 'Des étudiants ont déjà commencé cette épreuve : on ne peut plus ajouter ni retirer de question (les corrections restent modifiables).';

let urlServeur = '';

export function creerBackendSupabase(url, cleAnon) {
  urlServeur = url;
  const sb = createClient(url, cleAnon, { auth: { persistSession: true, autoRefreshToken: true } });

  const verifier = ({ data, error }) => {
    if (error) throw new Error(traduireErreur(error));
    return data;
  };
  // Compte connecté, lu sur l'appareil (sans aller-retour avec le serveur).
  const moi = async () => (await sb.auth.getSession()).data.session?.user?.id || null;
  // Supabase renvoie au plus 1000 lignes par requête : les longues listes
  // (planning de l'année, inscrits) se lisent page par page, sinon les
  // dernières lignes manqueraient sans prévenir.
  const PAGE = 1000;
  const toutLire = async (requete) => {
    const lignes = [];
    for (let debut = 0; ; debut += PAGE) {
      const page = verifier(await requete().range(debut, debut + PAGE - 1));
      lignes.push(...page);
      if (page.length < PAGE) return lignes;
    }
  };
  // Table ou fonction absente : base pas encore mise à jour (schema.sql à relancer).
  const absente = (err, nom) => new RegExp(nom).test(err?.message || '') && /exist|schema cache|could not find/i.test(err?.message || '');
  // Comme toutLire, mais rend { data, error } au lieu de lever l'erreur.
  const toutLireBrut = async (requete) => {
    try {
      return { data: await toutLire(requete), error: null };
    } catch (e) {
      return { data: null, error: { message: e.message } };
    }
  };
  // Écart entre l'horloge du serveur et celle de l'appareil (en ms).
  let decalage = null;
  // Mot de passe ou code tout juste tapé : cette connexion devient la seule
  // de l'étudiant (lu par session(), juste après).
  let connexionDemandee = false;
  // Connexion tout juste refusée (appareils) : le code reçu par e-mail ne
  // doit pas enchaîner sur l'enregistrement du mot de passe.
  let dernierRefus = null;

  return {
    mode: 'supabase',

    // ---------- Connexion ----------
    // Étudiant : contrôle de l'appareil (3 au plus, une connexion à la fois,
    // voir controle_appareil dans schema.sql). Refusé : l'appareil est
    // déconnecté et { refus } donne la raison à afficher.
    async session() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const profil = verifier(await sb.from('profils').select('*').eq('id', data.session.user.id).maybeSingle());
      if (!profil) return null;
      const prendre = connexionDemandee;
      connexionDemandee = false;
      if (profil.role === 'etudiant' && profil.actif) {
        const { data: etat, error } = await sb.rpc('controle_appareil', {
          p_cle: cleAppareil(),
          p_empreinte: empreinteAppareil(),
          p_libelle: libelleAppareil(),
          p_prendre: prendre,
        });
        // Base pas encore mise à jour (fonction absente) : pas de contrôle.
        if (error && !absente(error, 'controle_appareil')) {
          connexionDemandee = prendre; // à refaire au prochain essai
          throw new Error(traduireErreur(error));
        }
        if (etat === 'limite' || etat === 'ailleurs') {
          // Sans attendre : session() tourne souvent pendant un événement de
          // connexion de Supabase, qui ne finit qu'après elle.
          sb.auth.signOut({ scope: 'local' }).catch(() => {});
          dernierRefus = MESSAGES_APPAREIL[etat];
          return { refus: dernierRefus };
        }
      }
      return { user: data.session.user, profil };
    },
    // Toujours la connexion en cours ? (faux : l'étudiant s'est connecté
    // sur un autre appareil depuis ; main.js déconnecte alors celui-ci)
    async sessionEnCours() {
      const { data, error } = await sb.rpc('session_en_cours');
      if (error) {
        if (absente(error, 'session_en_cours')) return true;
        throw new Error(traduireErreur(error));
      }
      return data !== false;
    },
    async mesAppareils() {
      const { data, error } = await sb.rpc('mes_appareils');
      if (error) return [];
      return data || [];
    },
    surChangement(cb) {
      sb.auth.onAuthStateChange((evt) => {
        if (evt === 'SIGNED_IN' || evt === 'SIGNED_OUT') cb(evt);
      });
    },
    // Code par e-mail. 1ère connexion : le compte Supabase est créé à ce
    // moment-là (le trigger refuse toute adresse absente des inscrits).
    // Mot de passe oublié : seulement pour un compte déjà créé.
    async envoyerCode(email, { premiere = true } = {}) {
      verifier(await sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: premiere } }));
    },
    // Code reçu + nouveau mot de passe : connexion puis enregistrement du mot de passe.
    async connexionParCode(email, code, motDePasse) {
      connexionDemandee = true;
      dernierRefus = null;
      const r = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: String(code).replace(/\D/g, ''), type: 'email' });
      if (r.error) connexionDemandee = false;
      verifier(r);
      if (dernierRefus) throw new Error(dernierRefus);
      const { error } = await sb.auth.updateUser({ password: motDePasse });
      if (error) {
        if (/should be different/i.test(error.message)) return;
        const err = new Error(`Vous êtes connecté, mais le mot de passe n'a pas été enregistré (${traduireErreur(error)}). Choisissez-le dans Mon compte.`);
        err.connecte = true; // l'écran de connexion va disparaître : voir connexion.js
        throw err;
      }
    },
    async connexionMotDePasse(email, motDePasse) {
      connexionDemandee = true;
      const r = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: motDePasse });
      if (r.error) connexionDemandee = false;
      verifier(r);
    },
    async definirMotDePasse(motDePasse) {
      const { error } = await sb.auth.updateUser({ password: motDePasse });
      if (error && !/should be different/i.test(error.message)) verifier({ error });
    },
    async deconnexion(partout = false) {
      verifier(await sb.auth.signOut({ scope: partout ? 'global' : 'local' }));
    },

    // ---------- Planning ----------
    async seances() {
      return toutLire(() => sb.from('seances').select('*').order('debut').order('id'));
    },
    // Épreuves de tous les groupes (intitulé, horaire, groupe, salle).
    async planningGlobal(debut, fin) {
      return verifier(await sb.rpc('planning_global', { p_debut: debut, p_fin: fin }));
    },
    async seance(id) {
      return verifier(await sb.from('seances').select('*').eq('id', id).maybeSingle());
    },
    // Documents de la séance et, pour une épreuve dupliquée, ceux des autres
    // groupes de la série (chacun les voit à la fin de sa propre épreuve).
    async documents(seanceId) {
      const r = await sb.rpc('documents_seance', { p_seance: seanceId });
      // Base pas encore mise à jour (fonction absente) : documents de la séance seule.
      if (r.error && /documents_seance/.test(r.error.message || '')) {
        return verifier(await sb.from('documents').select('*').eq('seance_id', seanceId).order('created_at'));
      }
      return verifier(r);
    },
    async urlDocument(chemin) {
      // Lien temporaire (1 h) : il ne sert à rien de le partager.
      const data = verifier(await sb.storage.from('documents').createSignedUrl(chemin, 3600));
      return data.signedUrl;
    },

    // ---------- QCM des épreuves ----------
    // Sujet de l'épreuve (sans les bonnes réponses), dossier par dossier.
    async qcm(seanceId) {
      const s = await this.seance(seanceId);
      if (!s) return [];
      const serie = serieDe(s);
      const [dossiers, plan, questions] = await Promise.all([
        sb.from('dossiers').select('*').eq('serie_id', serie).order('ordre'),
        sb.rpc('plan_qcm', { p_seance: seanceId }),
        sb.from('questions').select('*').eq('serie_id', serie).order('ordre'),
      ]).then((r) => r.map(verifier));
      // Dossier progressif : la base ne donne le contenu d'une question qu'une fois
      // la précédente validée. Les autres restent numérotées, « verrouillées ».
      const parId = new Map(questions.map((q) => [q.id, q]));
      const toutes = plan.map((p) => parId.get(p.id) || { ...p, serie_id: serie, type: '', enonce: '', propositions: [], verrouillee: true });
      return dossiers.map((d) => ({ ...d, questions: toutes.filter((q) => q.dossier_id === d.id) }));
    },
    // Une question d'une épreuve, dès qu'elle est accessible (null sinon).
    async question(seanceId, questionId) {
      return verifier(await sb.from('questions').select('*').eq('id', questionId).maybeSingle());
    },
    // Infos de plusieurs séances en un appel : { id: infos }. Base pas encore
    // mise à jour (fonction infos_qcm_lot absente) : une requête par séance.
    async infosQcmLot(ids) {
      const res = {};
      for (let i = 0; i < ids.length; i += 200) {
        const paquet = ids.slice(i, i + 200);
        const { data, error } = await sb.rpc('infos_qcm_lot', { p_seances: paquet });
        if (error) {
          if (!/infos_qcm_lot/.test(error.message || '')) throw new Error(error.message);
          await Promise.all(paquet.map(async (id) => (res[id] = await this.infosQcm(id).catch(() => null))));
          continue;
        }
        for (const r of data) res[r.seance_id] = r;
      }
      return res;
    },
    async infosQcm(seanceId) {
      const [r] = verifier(await sb.rpc('infos_qcm', { p_seance: seanceId }));
      return r || { questions: 0, dossiers: 0, correction_visible: false, groupes_restants: 0, resultats_publies: false, publication: 'cloture', publication_le: null, qroc_en_cours: false };
    },
    // Bonnes réponses : visibles par l'équipe, et par les étudiants une fois la correction publiée.
    async corrections(seanceId) {
      const ids = (await this.qcm(seanceId)).flatMap((d) => d.questions.map((q) => q.id));
      if (!ids.length) return {};
      // Par paquets : la liste des questions voyage dans l'adresse de la
      // requête, qui ne doit pas devenir trop longue pour un gros QCM.
      const paquets = [];
      for (let i = 0; i < ids.length; i += 80) paquets.push(ids.slice(i, i + 80));
      const rows = (await Promise.all(paquets.map((p) => sb.from('corrections').select('*').in('question_id', p)))).flatMap(verifier);
      return Object.fromEntries(rows.map((c) => [c.question_id, c]));
    },
    async urlsImages(chemins) {
      const data = verifier(await sb.storage.from('documents').createSignedUrls(chemins, 3600));
      return Object.fromEntries(data.filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
    },
    async seancesSerie(seanceId) {
      const s = await this.seance(seanceId);
      const serie = serieDe(s);
      return verifier(await sb.from('seances').select('*').or(`id.eq.${serie},serie.eq.${serie}`).order('debut'));
    },
    // Remplace le QCM de toute la série. Refusé dès qu'une copie existe.
    async importerQcm(seanceId, dossiers, images = {}) {
      const s = await this.seance(seanceId);
      const serie = serieDe(s);
      const ids = (await this.seancesSerie(seanceId)).map((x) => x.id);
      const { count } = await sb.from('copies').select('id', { count: 'exact', head: true }).in('seance_id', ids);
      if (count) throw new Error('Des étudiants ont déjà commencé cette épreuve : le QCM ne peut plus être remplacé.');
      const renommage = {};
      for (const [i, chemin] of imagesUtilisees(dossiers, images).entries()) {
        const nom = nomImageStockage(serie, chemin, i);
        verifier(await sb.storage.from('documents').upload(nom, images[chemin], { upsert: true, contentType: images[chemin].type || undefined }));
        renommage[chemin] = nom;
      }
      dossiers = renommerImages(dossiers, renommage);
      verifier(await sb.from('dossiers').delete().eq('serie_id', serie));
      for (const [di, d] of dossiers.entries()) {
        const enreg = verifier(
          await sb.from('dossiers').insert({ serie_id: serie, titre: d.titre, matiere: d.matiere || '', contexte: d.contexte || '', ordre: di }).select().single()
        );
        const qs = verifier(
          await sb.from('questions').insert(
            d.questions.map((q, qi) => ({ serie_id: serie, dossier_id: enreg.id, qti_id: q.qti_id, ordre: di * 1000 + qi, type: q.type, enonce: q.enonce, propositions: q.propositions, nb_reponses: q.nb_reponses || null, coefficient: q.coefficient || 1, image_zone: q.image_zone || null }))
          ).select('id, qti_id')
        );
        verifier(
          await sb.from('corrections').insert(
            d.questions.map((q) => ({ question_id: qs.find((x) => x.qti_id === q.qti_id).id, ...q.correction }))
          )
        );
      }
    },
    async supprimerQcm(seanceId) {
      await this.importerQcm(seanceId, []);
    },

    // ---------- Saisie manuelle d'un QCM (question par question) ----------
    async qcmCommence(seanceId) {
      const ids = (await this.seancesSerie(seanceId)).map((x) => x.id);
      const { count } = await sb.from('copies').select('id', { count: 'exact', head: true }).in('seance_id', ids);
      return !!count;
    },
    async creerDossier(seanceId, { titre, matiere }) {
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      const serie = serieDe(await this.seance(seanceId));
      const der = verifier(await sb.from('dossiers').select('ordre').eq('serie_id', serie).order('ordre', { ascending: false }).limit(1));
      return verifier(await sb.from('dossiers').insert({ serie_id: serie, titre, matiere: matiere || '', ordre: der.length ? der[0].ordre + 1 : 0 }).select().single());
    },
    async modifierDossier(dossierId, champs) {
      verifier(await sb.from('dossiers').update(champs).eq('id', dossierId));
    },
    async supprimerDossier(seanceId, dossierId) {
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      verifier(await sb.from('dossiers').delete().eq('id', dossierId));
    },
    // Crée (questionId vide) ou met à jour une question et sa correction.
    async enregistrerQuestionSaisie(seanceId, dossierId, questionId, q, correction) {
      const champs = { type: q.type, enonce: q.enonce, propositions: q.propositions, nb_reponses: q.nb_reponses || null, coefficient: q.coefficient || 1, image_zone: q.image_zone || null };
      if (questionId) {
        verifier(await sb.from('questions').update(champs).eq('id', questionId));
        verifier(await sb.from('corrections').upsert({ question_id: questionId, ...correction }));
        return { id: questionId };
      }
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      const serie = serieDe(await this.seance(seanceId));
      const d = verifier(await sb.from('dossiers').select('ordre').eq('id', dossierId).single());
      const der = verifier(await sb.from('questions').select('ordre').eq('dossier_id', dossierId).order('ordre', { ascending: false }).limit(1));
      const ordre = der.length ? der[0].ordre + 1 : d.ordre * 1000;
      const cree = verifier(
        await sb.from('questions').insert({ ...champs, serie_id: serie, dossier_id: dossierId, qti_id: 'SAISIE-' + crypto.randomUUID(), ordre }).select().single()
      );
      verifier(await sb.from('corrections').insert({ question_id: cree.id, ...correction }));
      return cree;
    },
    async supprimerQuestionSaisie(seanceId, questionId) {
      if (await this.qcmCommence(seanceId)) throw new Error(DEJA_COMMENCE);
      verifier(await sb.from('questions').delete().eq('id', questionId));
    },
    async ajouterImageQcm(seanceId, fichier) {
      const serie = serieDe(await this.seance(seanceId));
      const nom = nomImageStockage(serie, fichier.name, 's' + Date.now());
      verifier(await sb.storage.from('documents').upload(nom, fichier, { upsert: true, contentType: fichier.type || undefined }));
      return nom;
    },
    async modifierCorrection(questionId, champs) {
      verifier(await sb.from('corrections').update(champs).eq('question_id', questionId));
    },
    // Correction automatique par Claude des QROC non reconnues d'une épreuve
    // (fonction Supabase corriger-qroc, qui garde la clé API secrète).
    async corrigerQrocClaude(seanceId) {
      const { data, error } = await sb.functions.invoke('corriger-qroc', { body: { seance: seanceId } });
      if (error) {
        let detail = '';
        try { detail = (await error.context?.json?.())?.erreur || ''; } catch { /* réponse non JSON */ }
        if (!detail && /not found|404|Failed to send/i.test(error.message || '')) detail = "La correction par Claude n'est pas encore installée sur le serveur (fonction corriger-qroc).";
        throw new Error(detail || error.message);
      }
      return data;
    },
    // Avis de Claude sur les réponses de QROC (raison affichée à l'équipe).
    async avisQroc(questionIds) {
      if (!questionIds.length) return [];
      return verifier(await sb.from('avis_qroc').select('*').in('question_id', questionIds));
    },
    // Type (QRM/QRP), nombre de réponses attendues, coefficient, statut (neutralisée, annulée).
    async modifierQuestion(questionId, champs) {
      verifier(await sb.from('questions').update(champs).eq('id', questionId));
    },
    // Publication des résultats pour toute la série : 'jamais' | 'cloture' | 'date'.
    async choisirPublication(seanceId, publication, publicationLe) {
      const ids = (await this.seancesSerie(seanceId)).map((x) => x.id);
      verifier(await sb.from('seances').update({ publication, publication_le: publication === 'date' ? publicationLe : null }).in('id', ids));
    },
    async publierCorrection(seanceId, publiee) {
      const ids = (await this.seancesSerie(seanceId)).map((x) => x.id);
      verifier(await sb.from('seances').update({ correction_publiee: publiee }).in('id', ids));
    },

    // Passage de l'épreuve (étudiant). Les écritures passent par des fonctions SQL qui vérifient l'horaire.
    async commencerEpreuve(seanceId) {
      return verifier(await sb.rpc('commencer_epreuve', { p_seance: seanceId }));
    },
    async maCopie(seanceId) {
      const id = await moi();
      if (!id) return null;
      const copie = verifier(await sb.from('copies').select('*, reponses(*)').eq('seance_id', seanceId).eq('user_id', id).maybeSingle());
      if (!copie) return null;
      const { reponses, ...c } = copie;
      return { ...c, reponses: Object.fromEntries(reponses.map((r) => [r.question_id, r])) };
    },
    async enregistrerReponse(seanceId, questionId, choix, texte, valider) {
      verifier(await sb.rpc('enregistrer_reponse', { p_seance: seanceId, p_question: questionId, p_choix: choix, p_texte: texte || '', p_valider: !!valider }));
    },
    async rendreCopie(seanceId) {
      verifier(await sb.rpc('rendre_copie', { p_seance: seanceId }));
    },
    // Avance (+) ou retard (−) de l'horloge du serveur sur celle de l'appareil,
    // en millisecondes. C'est le serveur qui ferme l'épreuve : le chronomètre
    // doit suivre son heure, même si l'appareil est mal réglé. 0 si l'écart
    // est négligeable ou impossible à mesurer (base pas encore mise à jour…).
    async decalageHorloge() {
      if (decalage !== null) return decalage;
      try {
        const t0 = Date.now();
        const { data, error } = await sb.rpc('heure_serveur');
        const t1 = Date.now();
        const serveur = Date.parse(data);
        if (error || !Number.isFinite(serveur)) return 0;
        const ecart = serveur - (t0 + t1) / 2;
        // En dessous de la précision de la mesure, on garde l'heure de l'appareil.
        decalage = Math.abs(ecart) < Math.max(2000, t1 - t0) ? 0 : Math.round(ecart);
        return decalage;
      } catch {
        return 0;
      }
    },
    async monResultat(seanceId) {
      const [r] = verifier(await sb.rpc('mon_resultat', { p_seance: seanceId }));
      return r ? { ...r, points: Number(r.points), note20: Number(r.note20), moyenne: Number(r.moyenne) } : null;
    },

    // Résultats et copies de toute la série (équipe).
    // Entraînement (épreuves terminées rejouées, hors classement).
    async mesEntrainements() {
      // Filtre explicite : l'équipe a le droit de lire les entraînements de
      // tout le monde, mais cet écran ne doit montrer que les siens.
      const id = await moi();
      if (!id) return [];
      return toutLire(() => sb.from('entrainements').select('*').eq('user_id', id).order('fait_le', { ascending: false }).order('id'));
    },
    async enregistrerEntrainement(seanceId, reponses, points, total) {
      const s = await this.seance(seanceId);
      return verifier(await sb.from('entrainements').insert({ serie_id: serieDe(s), reponses, points, total }).select().single());
    },
    async moyennesEpreuve(seanceId) {
      const rows = verifier(await sb.rpc('moyennes_epreuve', { p_seance: seanceId }));
      return rows.map((r) => ({ ...r, moyenne: Number(r.moyenne) }));
    },
    async resultatsEpreuve(seanceId) {
      const rows = verifier(await sb.rpc('resultats_epreuve', { p_seance: seanceId }));
      return rows.map((r) => ({ ...r, points: Number(r.points), note20: Number(r.note20) }));
    },
    async suiviEtudiants() {
      const rows = await toutLire(() => sb.rpc('suivi_etudiants'));
      const nombre = (x) => (x === null || x === undefined ? null : Number(x));
      return rows.map((r) => ({ ...r, rang_moyen: nombre(r.rang_moyen), effectif_moyen: nombre(r.effectif_moyen), note_moyenne: nombre(r.note_moyenne) }));
    },
    async copiesEpreuve(seanceId) {
      const ids = (await this.seancesSerie(seanceId)).map((x) => x.id);
      return verifier(await sb.from('copies').select('*, reponses(*)').in('seance_id', ids));
    },

    // ---------- Annonces ----------
    async annonces() {
      return verifier(await sb.from('annonces').select('*').order('publiee_le', { ascending: false }));
    },
    async annoncesLues() {
      const rows = verifier(await sb.from('annonces_lues').select('annonce_id'));
      return new Set(rows.map((r) => r.annonce_id));
    },
    async marquerLues(ids) {
      const id = await moi();
      if (!ids.length || !id) return;
      verifier(
        await sb.from('annonces_lues').upsert(
          ids.map((annonce_id) => ({ user_id: id, annonce_id })),
          { onConflict: 'user_id,annonce_id', ignoreDuplicates: true }
        )
      );
    },

    // ---------- Back-office ----------
    async groupes() {
      return verifier(await sb.from('groupes').select('*').order('promo').order('nom'));
    },
    async creerGroupe(promo, nom) {
      return verifier(await sb.from('groupes').insert({ promo, nom }).select().single());
    },
    async supprimerGroupe(id) {
      verifier(await sb.from('groupes').delete().eq('id', id));
    },
    async inscrits() {
      return toutLire(() => sb.from('inscrits').select('*').order('nom').order('prenom').order('email'));
    },
    async enregistrerInscrits(lignes) {
      verifier(await sb.from('inscrits').upsert(lignes, { onConflict: 'email' }));
    },
    async modifierInscrit(email, champs) {
      verifier(await sb.from('inscrits').update(champs).eq('email', email));
    },
    // Appareils de chaque compte : { email: { nb, libelles, vu_le } }.
    // Base pas encore mise à jour : rien (la colonne reste vide).
    async appareilsComptes() {
      const { data, error } = await sb.rpc('appareils_comptes');
      if (error) return null;
      return Object.fromEntries((data || []).map((r) => [r.email, r]));
    },
    async effacerAppareils(email) {
      return verifier(await sb.rpc('effacer_appareils', { p_email: email }));
    },
    async supprimerCompte(email) {
      return verifier(await sb.rpc('supprimer_compte', { p_email: email }));
    },
    async passageAnnee() {
      return verifier(await sb.rpc('passage_annee'));
    },
    async enregistrerSeance(seance) {
      const { id, ...champs } = seance;
      const ecrire = (c) => (id ? sb.from('seances').update(c).eq('id', id) : sb.from('seances').insert(c)).select().single();
      let r = await ecrire(champs);
      // Base pas encore mise à jour (colonne « categorie » absente) : une
      // conférence s'enregistre quand même ; un QCM d'entraînement demande la mise à jour.
      // Base pas encore mise à jour (colonne « items » absente) : on enregistre
      // sans les items s'il n'y en a pas, sinon on demande la mise à jour.
      if (r.error && /items/.test(r.error.message || '') && 'items' in champs) {
        if (champs.items?.length) throw new Error('Base à mettre à jour pour les items EDN : relancez supabase/schema.sql dans Supabase (SQL Editor), puis réessayez.');
        delete champs.items;
        r = await ecrire(champs);
      }
      if (r.error && /categorie/.test(r.error.message || '')) {
        if (champs.categorie && champs.categorie !== 'conference') throw new Error('Base à mettre à jour : relancez supabase/schema.sql dans Supabase (SQL Editor), puis réessayez.');
        const { categorie, ...sans } = champs;
        r = await ecrire(sans);
      }
      return verifier(r);
    },
    async supprimerSeance(id) {
      verifier(await sb.from('seances').delete().eq('id', id));
    },
    async ajouterDocument(seanceId, type, fichier) {
      const propre = fichier.name.normalize('NFD').replace(/[^\w.-]+/g, '_');
      const chemin = `${seanceId}/${Date.now()}-${propre}`;
      verifier(await sb.storage.from('documents').upload(chemin, fichier, { contentType: fichier.type || 'application/pdf' }));
      return verifier(
        await sb.from('documents').insert({ seance_id: seanceId, type, titre: fichier.name.replace(/\.pdf$/i, ''), chemin }).select().single()
      );
    },
    async supprimerDocument(doc) {
      if (!doc) throw new Error('Document introuvable : rechargez la page.');
      // La ligne d'abord (c'est elle que l'app affiche), puis le fichier.
      const r = await sb.from('documents').delete().eq('id', doc.id).select('id');
      verifier(r);
      if (!r.data?.length) throw new Error("Le document n'a pas pu être retiré (droits insuffisants ?).");
      const { error } = await sb.storage.from('documents').remove([doc.chemin]);
      if (error) console.warn('Fichier non supprimé du stockage :', error.message);
    },
    // ---------- Fiches (onglet Cartes) ----------
    async fiches() {
      // Liste sans le contenu des fiches LiSA (lu seulement à l'ouverture d'une fiche).
      // Base pas encore mise à jour (table ou colonne absente) : aucune fiche plutôt qu'une erreur.
      const r = await toutLireBrut(() =>
        sb.from('fiches').select('id,type,titre,matiere,item,promos,chemin,cle,lien,created_at').order('matiere').order('item', { nullsFirst: false }).order('titre')
      );
      if (r.error && /fiches/.test(r.error.message || '') && /exist|schema cache/i.test(r.error.message || '')) return [];
      return verifier(r);
    },
    async fiche(id) {
      return verifier(await sb.from('fiches').select('*').eq('id', id).maybeSingle());
    },
    // Fiches LiSA lues dans le fichier exporté : créées ou mises à jour (même
    // n° d'item = même fiche), par paquets pour ne pas envoyer 10 Mo d'un coup.
    async importerFichesLisa(fiches, promos, progression = () => {}) {
      let paquet = [];
      let taille = 0;
      let faites = 0;
      const envoyer = async () => {
        if (!paquet.length) return;
        verifier(await sb.from('fiches').upsert(paquet, { onConflict: 'cle' }));
        faites += paquet.length;
        progression(faites, fiches.length);
        paquet = [];
        taille = 0;
      };
      for (const f of fiches) {
        paquet.push({ ...f, promos, chemin: null });
        taille += f.contenu.length;
        if (taille > 800000 || paquet.length >= 40) await envoyer();
      }
      await envoyer();
      return faites;
    },
    async ajouterFiche({ type, titre, matiere, item, promos }, fichier) {
      const propre = fichier.name.normalize('NFD').replace(/[^\w.-]+/g, '_');
      const chemin = `fiches/${Date.now()}-${propre}`;
      verifier(await sb.storage.from('documents').upload(chemin, fichier, { contentType: fichier.type || 'application/pdf' }));
      const r = await sb.from('fiches').insert({ type, titre, matiere, item: item || null, promos, chemin }).select().single();
      if (r.error) await sb.storage.from('documents').remove([chemin]);
      return verifier(r);
    },
    async supprimerFiche(fiche) {
      if (!fiche) throw new Error('Fiche introuvable : rechargez la page.');
      const r = await sb.from('fiches').delete().eq('id', fiche.id).select('id');
      verifier(r);
      if (!r.data?.length) throw new Error("La fiche n'a pas pu être retirée (droits insuffisants ?).");
      if (!fiche.chemin) return; // fiche LiSA : pas de fichier
      const { error } = await sb.storage.from('documents').remove([fiche.chemin]);
      if (error) console.warn('Fichier non supprimé du stockage :', error.message);
    },
    // ---------- Stages ----------
    // Base pas encore mise à jour (tables absentes) : listes vides plutôt qu'une erreur.
    async listeStages(promo) {
      const r = await sb.from('stages_listes').select('promo,titre,periode,version,postes,rotations').eq('promo', promo).maybeSingle();
      if (r.error && absente(r.error, 'stages_listes')) return null;
      return verifier(r);
    },
    async servicesStages() {
      const r = await toutLireBrut(() => sb.from('stages_services').select('cle,chef,specialite,hopital,hors_liste').order('cle'));
      if (r.error && absente(r.error, 'stages_services')) return {};
      return Object.fromEntries(verifier(r).map(({ hors_liste, ...x }) => [x.cle, { ...x, horsListe: hors_liste }]));
    },
    async avisStages() {
      const r = await toutLireBrut(() => sb.rpc('avis_stages'));
      if (r.error && absente(r.error, 'avis_stages')) return [];
      return verifier(r).map((a) => ({ ...a, note: a.note == null ? null : Number(a.note) }));
    },
    // Un avis par étudiant et par service : on remplace le sien s'il existe.
    // L'auteur, la promo et la date sont fixés par la base.
    async enregistrerAvisStage({ cle, note, periode, champs }) {
      const user_id = await moi();
      if (!user_id) throw new Error('Connectez-vous.');
      const existant = verifier(await sb.from('stages_avis').select('id').eq('user_id', user_id).eq('cle', cle).maybeSingle());
      if (existant) verifier(await sb.from('stages_avis').update({ note, periode, champs }).eq('id', existant.id));
      else verifier(await sb.from('stages_avis').insert({ cle, note, periode, champs }));
    },
    // Dates de ses propres évaluations (rappel de fin de stage).
    async mesDatesAvisStages() {
      const user_id = await moi();
      if (!user_id) return [];
      const r = await sb.from('stages_avis').select('date').eq('user_id', user_id);
      if (r.error && absente(r.error, 'stages_avis')) return [];
      return verifier(r).map((x) => x.date);
    },
    async supprimerAvisStage(cle) {
      const user_id = await moi();
      if (!user_id) throw new Error('Connectez-vous.');
      verifier(await sb.from('stages_avis').delete().eq('user_id', user_id).eq('cle', cle));
    },
    // ---------- EDN Tracker ----------
    // Base pas encore mise à jour (tables absentes) : listes vides plutôt qu'une erreur.
    // Liste d'une promo (la D1 et la D4 reprennent des matières des listes D2 et D3).
    async itemsProgramme(promo) {
      const sources = Object.keys(SOURCES_PROMO[promo] || {});
      if (!sources.length) return [];
      const r = await toutLireBrut(() =>
        sb.from('items_programme').select('id,promo,matiere,ordre,numero,cle,nom,priorite,college,ete,note').in('promo', sources).order('promo').order('ordre')
      );
      if (r.error && /items_programme/.test(r.error.message || '') && /exist|schema cache/i.test(r.error.message || '')) return [];
      return programmePour(promo, verifier(r));
    },
    async mesRevisions() {
      const r = await toutLireBrut(() => sb.from('revisions_items').select('cle,j0,j7,j30,j0_fait,j7_fait,j30_fait,supp').order('cle'));
      if (r.error && /revisions_items/.test(r.error.message || '') && /exist|schema cache/i.test(r.error.message || '')) return [];
      return verifier(r);
    },
    async enregistrerRevision(rev) {
      const { cle, j0, j7, j30, j0_fait, j7_fait, j30_fait, supp } = rev;
      verifier(await sb.from('revisions_items').upsert({ cle, j0, j7, j30, j0_fait, j7_fait, j30_fait, supp: supp || 0, maj: new Date().toISOString() }, { onConflict: 'user_id,cle' }));
    },
    async supprimerRevision(cle) {
      verifier(await sb.from('revisions_items').delete().eq('cle', cle));
    },
    // Nouvelle liste d'une promo (import Excel) : remplace l'ancienne d'un coup.
    async remplacerProgramme(promo, items) {
      const lignes = items.map(({ matiere, numero, cle, nom, priorite, college, ete, note }, ordre) => ({ matiere, numero, cle, nom, priorite, college, ete: !!ete, note: note || '', ordre }));
      verifier(await sb.rpc('remplacer_programme', { p_promo: promo, p_items: lignes }));
      return lignes.length;
    },
    async couvertureItems(promo) {
      const lignes = verifier(await sb.rpc('couverture_items', { p_promo: promo })) || [];
      const total = lignes.find((l) => l.cle === '*');
      return { etudiants: Number(total?.j0 || 0), parCle: lignes.filter((l) => l.cle !== '*').map((l) => ({ cle: l.cle, j0: Number(l.j0), j30: Number(l.j30) })) };
    },
    async publierAnnonce(texte, promos) {
      return verifier(await sb.from('annonces').insert({ texte, promos }).select().single());
    },
    async supprimerAnnonce(id) {
      verifier(await sb.from('annonces').delete().eq('id', id));
    },
  };
}

function traduireErreur(e) {
  const m = e.message || String(e);
  if (/Database error saving new user|non inscrite/i.test(m)) return "Cette adresse n'est pas inscrite à la MDEPi. Vérifiez-la ou contactez l'équipe.";
  if (/Signups not allowed/i.test(m)) return "Aucun compte n'est encore ouvert avec cette adresse. Pour une première visite, utilisez l'onglet « 1ère connexion ».";
  if (/Email not confirmed/i.test(m)) return "Compte pas encore activé : utilisez l'onglet « 1ère connexion ».";
  if (/Token has expired|invalid/i.test(m) && /otp|token/i.test(m)) return 'Code incorrect ou expiré. Demandez un nouveau code.';
  if (/Invalid login credentials/i.test(m)) return "Identifiant ou mot de passe incorrect. Première visite ? Utilisez l'onglet « 1ère connexion ».";
  if (/weak|pwned|leaked/i.test(m)) return 'Mot de passe trop facile à deviner : choisissez-en un autre.';
  if (/only request this after/i.test(m)) return 'Un code vient d\'être envoyé : attendez une minute avant d\'en redemander un.';
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (/Password should be at least/i.test(m)) return 'Mot de passe trop court (8 caractères minimum).';
  if (/Password should/i.test(m)) return 'Mot de passe refusé : ajoutez des majuscules, des chiffres ou des symboles.';
  if (/reauthenticat/i.test(m)) return 'Par sécurité, déconnectez-vous puis passez par « Mot de passe oublié » pour changer de mot de passe.';
  if (/row-level security/i.test(m)) return "Vous n'avez pas les droits pour cette action.";
  for (const t of ['Question pas encore accessible', 'Épreuve fermée', 'Copie déjà rendue', 'Question déjà validée', 'Copie introuvable', 'Épreuve introuvable', "Réservé à l'équipe"]) if (m.includes(t)) return t + '.';
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(m)) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Pas de connexion internet.';
    return `Serveur injoignable (${urlServeur}). Vérifiez l'adresse VITE_SUPABASE_URL et que le projet Supabase est actif. Détail : ${m}`;
  }
  if (/Invalid API key|No API key|JWT|apikey/i.test(m)) return `Clé Supabase refusée : vérifiez VITE_SUPABASE_ANON_KEY (clé « anon public »). Détail : ${m}`;
  return m;
}
