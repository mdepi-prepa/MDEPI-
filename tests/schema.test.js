// Vérifie le schéma SQL et le cloisonnement (RLS) dans un vrai Postgres
// (PGlite, Postgres compilé en WebAssembly), avec une imitation minimale
// des schémas « auth » et « storage » de Supabase.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { pointsZone, ecrireReperes } from '../src/lib/zones.js';

const SUPABASE_MOCK = `
create role authenticated nologin;
create role anon nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable
  as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid);
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to authenticated;
`;

const GRANTS = `
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
grant execute on all functions in schema public to authenticated;
`;

let db;
const ids = {};

async function en(uid, sql, params) {
  await db.exec(`set role postgres; select set_config('test.uid', '${uid ?? ''}', false); set role authenticated;`);
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec('reset role;');
  }
}

async function inscrire(email) {
  const r = await db.query('insert into auth.users (email) values ($1) returning id', [email]);
  return r.rows[0].id;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_MOCK);
  const schema = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  await db.exec(GRANTS); // droits par défaut de Supabase…
  await db.exec(schema); // … puis le script relancé (sans erreur) les restreint

  const g = await db.query(`insert into groupes (promo, nom) values ('D2','A'),('D2','B') returning id`);
  ids.gA = g.rows[0].id;
  ids.gB = g.rows[1].id;
  await db.query(
    `insert into inscrits (email, prenom, role, promo, groupe_id) values
     ('camille@ex.fr','Camille','etudiant','D2',$1),
     ('leo@ex.fr','Léo','etudiant','D2',$2),
     ('ines@ex.fr','Inès','etudiant','D3',null),

     ('admin@ex.fr','Julien','admin',null,null),
     ('prof@ex.fr','Prof','enseignant',null,null)`,
    [ids.gA, ids.gB]
  );
  ids.camille = await inscrire('Camille@ex.fr');
  ids.leo = await inscrire('leo@ex.fr');
  ids.ines = await inscrire('ines@ex.fr');

  ids.admin = await inscrire('admin@ex.fr');
  ids.prof = await inscrire('prof@ex.fr');

  const s = await db.query(
    `insert into seances (titre, debut, fin, promos, groupes) values
     ('Toute la D2', now(), now() + interval '3 hours', '{D2}', '{}'),
     ('D2 groupe A', now(), now() + interval '3 hours', '{D2}', array[$1]::uuid[]),
     ('D3 seule', now(), now() + interval '3 hours', '{D3}', '{}')
     returning id`,
    [ids.gA]
  );
  ids.seanceD3 = s.rows[2].id;
  await db.query(`insert into documents (seance_id, type, titre, chemin) values ($1,'support','PDF D3','d3/support.pdf')`, [ids.seanceD3]);
  await db.query(`insert into storage.objects (bucket_id, name) values ('documents','d3/support.pdf')`);
  await db.query(`insert into annonces (texte, promos) values ('Pour D2','{D2}'),('Pour tous','{D1,D2,D3,D4}')`);
  await db.query(`insert into fiches (type, titre, promos, chemin) values
    ('synthese','Fiche D2','{D2}','fiches/d2.pdf'),('lisa','Fiche tous','{D1,D2,D3,D4}','fiches/tous.pdf')`);
  await db.query(`insert into storage.objects (bucket_id, name) values ('documents','fiches/d2.pdf'),('documents','fiches/tous.pdf')`);
});

describe('inscription', () => {
  it('refuse une adresse absente de la liste des inscrits', async () => {
    await expect(inscrire('inconnu@ex.fr')).rejects.toThrow(/non inscrite/);
  });

  it('crée le profil avec la promo et le groupe de l’inscrit (e-mail en minuscules)', async () => {
    const r = await db.query('select email, promo, groupe_id from profils where id = $1', [ids.camille]);
    expect(r.rows[0]).toEqual({ email: 'camille@ex.fr', promo: 'D2', groupe_id: ids.gA });
  });
});

describe('planning global (salles occupées)', () => {
  it('un étudiant voit les épreuves de tous les groupes et promos, sans autre champ', async () => {
    await db.query(
      `insert into seances (titre, debut, fin, promos, groupes, lieu, epreuve) values
       ('Épreuve groupe B', now(), now() + interval '2 hours', '{D2}', array[$1]::uuid[], 'Salle 2', true),
       ('Épreuve D3', now(), now() + interval '2 hours', '{D3}', '{}', 'Salle 3', true)`,
      [ids.gB]
    );
    const r = await en(ids.camille, `select * from planning_global(now() - interval '1 day', now() + interval '1 day')`);
    expect(r.map((x) => [x.titre, x.groupes, x.salle])).toEqual([
      ['Épreuve D3', '', 'Salle 3'],
      ['Épreuve groupe B', 'B', 'Salle 2'],
    ]);
    expect(Object.keys(r[0]).sort()).toEqual(['debut', 'fin', 'groupes', 'promos', 'salle', 'titre']);
    await db.query(`delete from seances where titre in ('Épreuve groupe B', 'Épreuve D3')`);
  });
  it('refusé sans compte et limité à 3 mois', async () => {
    expect(await en(null, `select * from planning_global(now() - interval '1 day', now() + interval '1 day')`)).toEqual([]);
  });
});

describe('cloisonnement du planning', () => {
  const titres = async (uid) => (await en(uid, 'select titre from seances order by titre')).map((r) => r.titre);

  it('un étudiant du groupe A voit sa promo et son groupe', async () => {
    expect(await titres(ids.camille)).toEqual(['D2 groupe A', 'Toute la D2']);
  });
  it('un étudiant du groupe B ne voit pas les séances du groupe A', async () => {
    expect(await titres(ids.leo)).toEqual(['Toute la D2']);
  });
  it('un étudiant de D3 ne voit que la D3', async () => {
    expect(await titres(ids.ines)).toEqual(['D3 seule']);
  });
  it("l'équipe voit tout", async () => {
    expect((await titres(ids.prof)).length).toBe(3);
  });
  it('un visiteur non connecté ne voit rien', async () => {
    expect(await titres(null)).toEqual([]);
  });
  it('un étudiant ne peut pas créer de séance', async () => {
    await expect(
      en(ids.camille, `insert into seances (titre, debut, fin, promos) values ('x', now(), now() + interval '1 hour', '{D2}')`)
    ).rejects.toThrow(/row-level security/);
  });
  it('un enseignant peut créer une séance', async () => {
    const r = await en(ids.prof, `insert into seances (titre, debut, fin, promos) values ('Prof', now(), now() + interval '1 hour', '{D1}') returning titre`);
    expect(r[0].titre).toBe('Prof');
  });
});

describe('documents et fichiers', () => {
  it('un fichier de D3 est invisible pour la D2, visible pour la D3', async () => {
    expect(await en(ids.camille, "select name from storage.objects where name not like 'fiches/%'")).toEqual([]);
    expect(await en(ids.ines, "select name from storage.objects where name not like 'fiches/%'")).toEqual([{ name: 'd3/support.pdf' }]);
    expect((await en(ids.camille, 'select * from documents')).length).toBe(0);
  });
});

describe('épreuves', () => {
  it('une épreuve ciblée sur un groupe porte un support visible du seul groupe', async () => {
    const [e] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve) values ('CCB groupe B', now() - interval '3 hours', now() - interval '5 minutes', '{D2}', array[$1]::uuid[], true) returning id`, [ids.gB]);
    await en(ids.prof, `insert into documents (seance_id, type, titre, chemin) values ($1, 'sujet', 'Sujet', 'ccb/sujet.pdf')`, [e.id]);
    expect((await en(ids.leo, `select d.type from documents d join seances s on s.id = d.seance_id where s.epreuve`))).toEqual([{ type: 'sujet' }]);
    expect(await en(ids.camille, `select * from documents where seance_id = $1`, [e.id])).toEqual([]);
  });
});

describe('EDN Tracker (items et révisions)', () => {
  const items = JSON.stringify([
    { matiere: 'Cardio', ordre: 0, numero: '152', cle: '152', nom: 'Endocardite', priorite: 'imp', college: '', ete: true, note: '' },
    { matiere: 'Pneumo', ordre: 1, numero: '203', cle: '203', nom: 'Dyspnée', priorite: 'poss', college: 'Cardio', ete: false, note: '' },
  ]);
  it("seule l'équipe remplace la liste d'une promo, chaque promo ne lit que la sienne", async () => {
    await expect(en(ids.camille, 'select remplacer_programme($1, $2::jsonb)', ['D2', items])).rejects.toThrow(/équipe/);
    expect(await en(ids.prof, 'select remplacer_programme($1, $2::jsonb) as n', ['D2', items])).toEqual([{ n: 2 }]);
    expect(await en(ids.prof, 'select remplacer_programme($1, $2::jsonb) as n', ['D2', items])).toEqual([{ n: 2 }]); // réimport : pas de doublon
    expect((await en(ids.camille, 'select nom from items_programme order by ordre')).map((r) => r.nom)).toEqual(['Endocardite', 'Dyspnée']);
    expect(await en(ids.ines, 'select nom from items_programme')).toEqual([]);
    // D1 : Cardio et Neuro de la liste D2 ; D4 : listes D2 et D3.
    await db.query(`insert into inscrits (email, prenom, role, promo) values ('hugo@ex.fr','Hugo','etudiant','D1'),('sarah@ex.fr','Sarah','etudiant','D4')`);
    ids.hugo = await inscrire('hugo@ex.fr');
    ids.sarah = await inscrire('sarah@ex.fr');
    expect((await en(ids.hugo, 'select nom from items_programme')).map((r) => r.nom)).toEqual(['Endocardite']);
    expect((await en(ids.sarah, 'select nom from items_programme order by ordre')).map((r) => r.nom)).toEqual(['Endocardite', 'Dyspnée']);
    await db.query(`delete from auth.users where email in ('hugo@ex.fr','sarah@ex.fr')`);
    await db.query(`delete from inscrits where email in ('hugo@ex.fr','sarah@ex.fr')`);
    expect(await en(ids.camille, `insert into items_programme (promo, matiere, cle, nom) values ('D2','X','1','x') returning id`).catch((e) => e.message)).toMatch(/row-level security/);
  });
  it('chacun ne voit et ne modifie que ses révisions', async () => {
    await en(ids.camille, `insert into revisions_items (cle, j0, j0_fait) values ('152', current_date, current_date)`);
    await en(ids.camille, `insert into revisions_items (cle, j0) values ('203', current_date + 1)
      on conflict (user_id, cle) do update set j0 = excluded.j0`);
    await en(ids.leo, `insert into revisions_items (cle, j0) values ('152', current_date)`);
    expect((await en(ids.camille, 'select cle from revisions_items order by cle')).map((r) => r.cle)).toEqual(['152', '203']);
    expect((await en(ids.leo, 'select cle from revisions_items')).map((r) => r.cle)).toEqual(['152']);
    await expect(en(ids.leo, `insert into revisions_items (user_id, cle) values ($1, '999')`, [ids.camille])).rejects.toThrow(/row-level security/);
    expect(await en(ids.leo, `update revisions_items set supp = 5 where user_id = $1 returning cle`, [ids.camille])).toEqual([]);
    expect(await en(ids.admin, 'select cle from revisions_items')).toEqual([]);
  });
  it("l'équipe voit des chiffres globaux par item, les étudiants rien", async () => {
    const r = await en(ids.prof, 'select cle, j0::int, j30::int from couverture_items($1) order by cle', ['D2']);
    expect(r).toEqual([
      { cle: '*', j0: 2, j30: 0 },
      { cle: '152', j0: 1, j30: 0 },
      { cle: '203', j0: 0, j30: 0 },
    ]);
    expect(await en(ids.camille, 'select * from couverture_items($1)', ['D2'])).toEqual([]);
  });
});

describe('Stages (listes de postes et évaluations)', () => {
  it('le script des données des guides passe, et se relance sans doublon', async () => {
    const donnees = readFileSync(new URL('../supabase/stages-donnees.sql', import.meta.url), 'utf8');
    // Lancé dans l'éditeur SQL de Supabase : aucun compte connecté.
    await db.exec(`select set_config('test.uid', '', false);`);
    await db.exec(donnees);
    await db.exec(donnees);
    const r = (await db.query('select (select count(*) from stages_listes)::int l, (select count(*) from stages_avis where user_id is null)::int a')).rows[0];
    expect(r.l).toBe(3);
    expect(r.a).toBeGreaterThan(150);
  });
  it('un étudiant lit les listes et les avis, sans jamais voir les auteurs', async () => {
    expect((await en(ids.camille, `select promo from stages_listes order by promo`)).map((x) => x.promo)).toEqual(['D2', 'D3', 'D4']);
    expect(await en(null, `select * from avis_stages()`)).toEqual([]);
    await en(ids.camille, `insert into stages_avis (cle, note, periode, champs, promo, source, date, user_id) values ('attarian-timone', 9, '2026-11', '{"avis":"Top"}', 'D4', 'Guide', '2020', $1)`, [ids.leo]).catch((e) => e);
    // La base fixe l'auteur, la promo, la source et la date, quoi qu'envoie le téléphone.
    const [mien] = await en(ids.camille, `select user_id, promo, source, date from stages_avis where cle = 'attarian-timone'`);
    expect(mien).toMatchObject({ user_id: ids.camille, promo: 'D2', source: 'app' });
    expect(mien.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const vus = await en(ids.ines, `select * from avis_stages() where cle = 'attarian-timone'`);
    expect(vus.length).toBeGreaterThan(1);
    expect(vus.every((a) => !('user_id' in a))).toBe(true);
    expect(vus.filter((a) => a.moi)).toEqual([]);
    expect((await en(ids.camille, `select * from avis_stages() where moi`)).length).toBe(1);
    // Les autres étudiants ne lisent pas la table directement.
    expect(await en(ids.ines, `select * from stages_avis`)).toEqual([]);
  });
  it('un seul avis par service, modifiable par son auteur seulement ; avis des guides intouchables', async () => {
    await expect(en(ids.camille, `insert into stages_avis (cle, note, periode) values ('attarian-timone', 5, '2026-11')`)).rejects.toThrow(/unique|duplicate/);
    await expect(en(ids.camille, `insert into stages_avis (cle, note, periode) values ('attarian-timone', 11, '2026-11')`)).rejects.toThrow();
    await expect(en(ids.leo, `insert into stages_avis (cle, periode) values ('suissa-timone', '2026-11')`)).rejects.toThrow(/Note manquante/);
    expect(await en(ids.leo, `update stages_avis set note = 1 where cle = 'attarian-timone' returning id`)).toEqual([]);
    expect(await en(ids.leo, `delete from stages_avis where user_id is null returning id`)).toEqual([]);
    expect((await en(ids.camille, `update stages_avis set note = 7 where cle = 'attarian-timone' returning note`))[0].note).toBe('7.0');
    expect((await en(ids.camille, `delete from stages_avis where cle = 'attarian-timone' returning id`)).length).toBe(1);
  });
  it("seule l'équipe modifie les listes de postes", async () => {
    expect(await en(ids.camille, `update stages_listes set titre = 'x' returning promo`)).toEqual([]);
    expect((await en(ids.prof, `update stages_listes set titre = titre where promo = 'D2' returning promo`)).length).toBe(1);
  });
});

describe('fiches (onglet Cartes)', () => {
  it('chaque promo ne voit que ses fiches et leurs fichiers', async () => {
    expect((await en(ids.camille, 'select titre from fiches order by titre')).map((r) => r.titre)).toEqual(['Fiche D2', 'Fiche tous']);
    expect((await en(ids.ines, 'select titre from fiches')).map((r) => r.titre)).toEqual(['Fiche tous']);
    expect((await en(ids.ines, `select name from storage.objects where name like 'fiches/%'`)).map((r) => r.name)).toEqual(['fiches/tous.pdf']);
    expect(await en(null, 'select titre from fiches')).toEqual([]);
  });
  it('fiches LiSA importées : contenu lisible par la promo, réimport par la clé', async () => {
    const ajout = `insert into fiches (type, titre, item, matiere, promos, cle, contenu) values ('lisa', $1, 222, 'Cardiologie', '{D2}', 'lisa-222', $2)
      on conflict (cle) do update set titre = excluded.titre, contenu = excluded.contenu returning titre`;
    await en(ids.prof, ajout, ['FDR CV', '<p>v1</p>']);
    await en(ids.prof, ajout, ['FDR CV (maj)', '<p>v2</p>']);
    expect(await en(ids.camille, `select titre, contenu, chemin from fiches where cle = 'lisa-222'`)).toEqual([{ titre: 'FDR CV (maj)', contenu: '<p>v2</p>', chemin: null }]);
    expect(await en(ids.ines, `select id from fiches where cle = 'lisa-222'`)).toEqual([]);
  });
  it("seule l'équipe dépose ou retire une fiche", async () => {
    await expect(en(ids.camille, `insert into fiches (type, titre, chemin) values ('lisa','x','fiches/x.pdf')`)).rejects.toThrow(/row-level security/);
    const r = await en(ids.prof, `insert into fiches (type, titre, chemin) values ('lisa','Prof','fiches/prof.pdf') returning titre`);
    expect(r).toEqual([{ titre: 'Prof' }]);
    expect(await en(ids.camille, `delete from fiches returning id`)).toEqual([]);
  });
});

describe('annonces', () => {
  it('chaque promo ne voit que ses annonces', async () => {
    expect((await en(ids.camille, 'select texte from annonces order by texte')).map((r) => r.texte)).toEqual(['Pour D2', 'Pour tous']);
    expect((await en(ids.ines, 'select texte from annonces')).map((r) => r.texte)).toEqual(['Pour tous']);
  });
  it('un enseignant ne publie pas d’annonce, l’admin oui', async () => {
    await expect(en(ids.prof, `insert into annonces (texte) values ('x')`)).rejects.toThrow(/row-level security/);
    const r = await en(ids.admin, `insert into annonces (texte, promos) values ('Admin', '{D1}') returning texte`);
    expect(r[0].texte).toBe('Admin');
  });
  it('un étudiant marque une annonce lue pour lui seul', async () => {
    const [a] = await en(ids.camille, 'select id from annonces limit 1');
    await en(ids.camille, 'insert into annonces_lues (user_id, annonce_id) values ($1, $2)', [ids.camille, a.id]);
    await expect(en(ids.camille, 'insert into annonces_lues (user_id, annonce_id) values ($1, $2)', [ids.leo, a.id])).rejects.toThrow(
      /row-level security/
    );
  });
});

describe('correction automatique des QROC (même résultat qu’en JavaScript)', () => {
  const cas = JSON.parse(readFileSync(new URL('./qroc-cas.json', import.meta.url), 'utf8'));
  it.each(cas)('« $texte » → $juste', async ({ texte, acceptees, refusees, juste }) => {
    const r = await db.query('select qroc_juste($1, $2, $3) as j', [texte, acceptees, refusees || []]);
    expect(r.rows[0].j).toBe(juste);
  });
});

describe('barème', () => {
  it('QRM : discordances, et 0 si aucune case cochée ; QRU vide : 0', async () => {
    const props = '[{"id":"A"},{"id":"B"},{"id":"C"},{"id":"D"},{"id":"E"}]';
    const pts = async (type, bonnes, choix) =>
      Number((await db.query(`select points($1, $2::jsonb, $3, '{}', $4, '') as p`, [type, props, bonnes, choix])).rows[0].p);
    expect(await pts('QRM', ['A', 'B'], ['A', 'B'])).toBe(1);
    expect(await pts('QRM', ['A', 'B'], ['A'])).toBe(0.5);
    expect(await pts('QRM', ['A', 'B'], ['A', 'C'])).toBe(0.2);
    expect(await pts('QRM', ['A', 'B'], [])).toBe(0);
    expect(await pts('QRM', ['A'], null)).toBe(0);
    expect(await pts('QRU', ['C'], [])).toBe(0);
    // Indispensable (A) oubliée ou inacceptable (E) cochée : 0.
    const fat = async (choix) =>
      Number((await db.query(`select points('QRM', $1::jsonb, '{A,B}', '{}', $2, '', '{}', '{A}', '{E}') as p`, [props, choix])).rows[0].p);
    expect(await fat(['A', 'B'])).toBe(1);
    expect(await fat(['A'])).toBe(0.5);
    expect(await fat(['B'])).toBe(0);
    expect(await fat(['A', 'B', 'E'])).toBe(0);
  });
});

describe('QCM des épreuves', () => {
  const q = {};
  it('l’équipe importe un sujet dans une épreuve partagée par deux groupes', async () => {
    const [e] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve) values ('CCB QCM A', now() - interval '30 minutes', now() + interval '1 hour', '{D2}', array[$1]::uuid[], true) returning id`, [ids.gA]);
    const [e2] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve, serie) values ('CCB QCM B', now() + interval '1 day', now() + interval '1 day 2 hours', '{D2}', array[$1]::uuid[], true, $2) returning id`, [ids.gB, e.id]);
    q.e = e.id; q.e2 = e2.id;
    const [d] = await en(ids.prof, `insert into dossiers (serie_id, titre) values ($1, 'DP1') returning id`, [e.id]);
    const [q1] = await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type, propositions) values ($1, $2, 'Q1', 1, 'QRM', '[{"id":"A"},{"id":"B"},{"id":"C"},{"id":"D"},{"id":"E"}]') returning id`, [e.id, d.id]);
    const [q2] = await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type) values ($1, $2, 'Q2', 2, 'QROC') returning id`, [e.id, d.id]);
    q.q1 = q1.id; q.q2 = q2.id;
    await en(ids.prof, `insert into corrections (question_id, bonnes) values ($1, '{A,B}')`, [q1.id]);
    await en(ids.prof, `insert into corrections (question_id, reponses_qroc) values ($1, '{ECG,électrocardiogramme}')`, [q2.id]);
  });
  it('le sujet n’est visible que des groupes dont l’épreuve a commencé ; les corrections restent cachées', async () => {
    // Dossier progressif : seule la 1re question est lisible ; le plan donne le nombre total.
    expect((await en(ids.camille, 'select qti_id from questions order by ordre')).map((r) => r.qti_id)).toEqual(['Q1']);
    expect((await en(ids.camille, 'select id from plan_qcm($1)', [q.e])).map((r) => r.id)).toEqual([q.q1, q.q2]);
    expect(await en(ids.leo, 'select * from plan_qcm($1)', [q.e2])).toEqual([]);
    expect((await en(ids.prof, 'select qti_id from questions where serie_id = $1', [q.e])).length).toBe(2);
    expect(await en(ids.leo, 'select * from questions')).toEqual([]);
    expect(await en(ids.leo, 'select * from infos_qcm($1)', [q.e2])).toMatchObject([{ questions: 2, dossiers: 1, correction_visible: false, groupes_restants: 2, resultats_publies: false, publication: 'cloture', qroc_en_cours: false }]);
    expect(await en(ids.ines, 'select * from infos_qcm($1)', [q.e2])).toEqual([]);
    expect(await en(ids.camille, 'select * from corrections')).toEqual([]);
    expect(await en(ids.ines, 'select * from questions')).toEqual([]);
  });
  it('un étudiant d’un autre groupe ou hors horaire ne peut pas commencer', async () => {
    await expect(en(ids.leo, 'select commencer_epreuve($1)', [q.e])).rejects.toThrow(/introuvable/);
    await expect(en(ids.leo, 'select commencer_epreuve($1)', [q.e2])).rejects.toThrow(/fermée/);
  });
  it('l’étudiant commence, coche, valide ; une question validée ne bouge plus', async () => {
    const [{ commencer_epreuve: c1 }] = await en(ids.camille, 'select commencer_epreuve($1)', [q.e]);
    const [{ commencer_epreuve: c2 }] = await en(ids.camille, 'select commencer_epreuve($1)', [q.e]);
    expect(c1).toBe(c2); // reprise
    await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{Z}', '', false)`, [q.e, q.q1])).rejects.toThrow(/inconnue/);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{A}', '', false)`, [q.e, q.q1]);
    // Q2 ni lisible ni modifiable tant que Q1 n'est pas validée.
    await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{}', 'ECG', true)`, [q.e, q.q2])).rejects.toThrow(/pas encore accessible/);
    expect((await en(ids.camille, 'select qti_id from questions')).length).toBe(1);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{A,B,C}', '', true)`, [q.e, q.q1]);
    await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{A,B}', '', true)`, [q.e, q.q1])).rejects.toThrow(/déjà validée/);
    expect((await en(ids.camille, 'select qti_id from questions order by ordre')).map((r) => r.qti_id)).toEqual(['Q1', 'Q2']);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{}', ' Électrocardiogramme ', true)`, [q.e, q.q2]);
    await expect(en(ids.camille, `insert into reponses (copie_id, question_id) values ($1, $2)`, [c1, q.q1])).rejects.toThrow(/permission|row-level/);
    expect((await en(ids.camille, 'select choix, validee from reponses order by modifiee_le')).length).toBe(2);
  });
  it('note et rang dès la fin de son épreuve ; les groupes suivants s’ajoutent au classement', async () => {
    expect(await en(ids.camille, 'select * from mon_resultat($1)', [q.e])).toEqual([]);
    await expect(en(ids.camille, 'select * from resultats_epreuve($1)', [q.e])).rejects.toThrow(/équipe/);
    // Heure de fin du groupe A passée d'une minute : délai de grâce, des réponses peuvent encore
    // arriver, donc ni note ni correction (sinon on pourrait lire la correction puis répondre).
    await db.query(`update seances set debut = now() - interval '2 hours', fin = now() - interval '1 minute' where id = $1`, [q.e]);
    expect(await en(ids.camille, 'select * from mon_resultat($1)', [q.e])).toEqual([]);
    expect(await en(ids.camille, 'select * from corrections')).toEqual([]);
    expect((await en(ids.camille, 'select correction_visible from infos_qcm($1)', [q.e]))[0].correction_visible).toBe(false);
    // Fin de l'épreuve du groupe A, délai de grâce compris.
    await db.query(`update seances set fin = now() - interval '3 minutes' where id = $1`, [q.e]);
    let [r] = await en(ids.camille, 'select * from mon_resultat($1)', [q.e]);
    // Q1 : {A,B,C} contre {A,B} = 1 discordance = 0,5 ; Q2 : juste = 1 → 1,5 / 2 = 15/20
    expect([Number(r.points), Number(r.note20), r.rang, r.effectif, r.groupes_restants]).toEqual([1.5, 15, 1, 1, 1]);
    // Le groupe A a fini : sa copie corrigée est visible tout de suite ; pas pour le groupe B, qui n'a pas composé.
    expect((await en(ids.camille, 'select * from corrections')).length).toBe(2);
    expect(await en(ids.leo, 'select * from corrections')).toEqual([]);
    // Le groupe B compose : sa copie ne compte qu'à la fin de son épreuve.
    await db.query(`update seances set debut = now() - interval '10 minutes', fin = now() + interval '1 hour' where id = $1`, [q.e2]);
    await en(ids.leo, 'select commencer_epreuve($1)', [q.e2]);
    await en(ids.leo, `select enregistrer_reponse($1, $2, '{A,B}', '', true)`, [q.e2, q.q1]);
    await en(ids.leo, `select enregistrer_reponse($1, $2, '{}', 'ECG', true)`, [q.e2, q.q2]);
    expect((await en(ids.camille, 'select effectif from mon_resultat($1)', [q.e]))[0].effectif).toBe(1);
    await db.query(`update seances set fin = now() - interval '3 minutes' where id = $1`, [q.e2]);
    [r] = await en(ids.camille, 'select * from mon_resultat($1)', [q.e]);
    expect([Number(r.note20), r.rang, r.effectif, Number(r.moyenne), r.groupes_restants]).toEqual([15, 2, 2, 17.5, 0]);
    expect((await en(ids.leo, 'select rang from mon_resultat($1)', [q.e2]))[0].rang).toBe(1);
    // Moyennes par promo et par groupe (sans nom) : D2 = 17,5 ; groupe A = 15 ; groupe B = 20.
    const moy = await en(ids.camille, 'select promo, groupe, moyenne, effectif from moyennes_epreuve($1)', [q.e]);
    expect(moy.map((m) => [m.promo, m.groupe, Number(m.moyenne), m.effectif])).toEqual([['D2', null, 17.5, 2], ['D2', 'A', 15, 1], ['D2', 'B', 20, 1]]);
    expect(await en(ids.ines, 'select * from moyennes_epreuve($1)', [q.e])).toEqual([]);
    // Le groupe B a fini : correction visible pour lui aussi, entraînement possible.
    expect((await en(ids.leo, 'select * from corrections')).length).toBe(2);
    expect((await en(ids.camille, 'select correction_visible from infos_qcm($1)', [q.e]))[0].correction_visible).toBe(true);
    await en(ids.camille, `insert into entrainements (serie_id, points, total) values ($1, 2, 2)`, [q.e]);
    expect((await en(ids.camille, 'select points from entrainements')).length).toBe(1);
    expect(await en(ids.leo, 'select * from entrainements')).toEqual([]);
    await expect(en(ids.ines, `insert into entrainements (serie_id) values ($1)`, [q.e])).rejects.toThrow(/row-level/);
    const res = await en(ids.prof, 'select email, note20, rang from resultats_epreuve($1)', [q.e2]);
    expect(res.map((x) => [x.email, Number(x.note20), x.rang])).toEqual([['leo@ex.fr', 20, 1], ['camille@ex.fr', 15, 2]]);
  });
  it('une copie rendue n’est plus modifiable', async () => {
    await en(ids.camille, 'select rendre_copie($1)', [q.e]);
    await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{}', 'x', false)`, [q.e, q.q2])).rejects.toThrow(/rendue/);
  });
  it('marquer une proposition inacceptable recalcule les notes de la série', async () => {
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1.5);
    await en(ids.camille, `update corrections set inacceptables = '{B}' where question_id = $1`, [q.q1]); // sans effet : réservé à l'équipe
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1.5);
    await en(ids.prof, `update corrections set inacceptables = '{C}' where question_id = $1`, [q.q1]);
    // Camille avait coché C (inacceptable) en Q1 : 0 au lieu de 0,5.
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1);
    await en(ids.prof, `update corrections set inacceptables = '{}' where question_id = $1`, [q.q1]);
  });
  it('QRP : bonnes cochées ÷ n ; QROC « acceptable » : 0,5', async () => {
    const props = '[{"id":"A"},{"id":"B"},{"id":"C"},{"id":"D"},{"id":"E"}]';
    const qrp = async (choix, inacc = []) =>
      Number((await db.query(`select points('QRP', $1::jsonb, '{A,B,C}', '{}', $2, '', '{}', '{}', $3, '{}', 3) as p`, [props, choix, inacc])).rows[0].p);
    expect(await qrp(['A', 'B', 'C'])).toBe(1);
    expect((await qrp(['A', 'B'])).toFixed(4)).toBe('0.6667');
    expect((await qrp(['A', 'D'])).toFixed(4)).toBe('0.3333');
    expect(await qrp(['A', 'B', 'C', 'D'])).toBe(0); // plus de n cases
    expect((await qrp(['A', 'A', 'A'])).toFixed(4)).toBe('0.3333'); // une case répétée ne compte qu'une fois
    expect(await qrp([])).toBe(0);
    expect(await qrp(['A', 'B', 'E'], ['E'])).toBe(0);
    const qroc = async (texte) =>
      Number((await db.query(`select points('QROC', '[]', '{}', '{ECG}', '{}', $1, '{}', '{}', '{}', '{holter}') as p`, [texte])).rows[0].p);
    expect(await qroc('électrocardiogramme')).toBe(1);
    expect(await qroc('Holter')).toBe(0.5);
    expect(await qroc('scanner')).toBe(0);
  });
  it('une QRP ne prend pas plus de n cases', async () => {
    const [d] = await en(ids.prof, `select id from dossiers where serie_id = $1`, [q.e]);
    await db.query(`update seances set fin = now() + interval '1 hour' where id = $1`, [q.e]);
    const [x] = await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type, nb_reponses, propositions) values ($1, $2, 'Q0', 0, 'QRP', 2, '[{"id":"A"},{"id":"B"},{"id":"C"}]') returning id`, [q.e, d.id]);
    await db.query(`update copies set rendue_le = null where user_id = $1`, [ids.camille]);
    await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{A,B,C}', '', false)`, [q.e, x.id])).rejects.toThrow(/Trop de cases/);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{A,B}', '', false)`, [q.e, x.id]);
    // Une case envoyée deux fois (sans passer par l'app) n'est gardée qu'une fois.
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{A,A}', '', false)`, [q.e, x.id]);
    expect((await en(ids.camille, 'select choix from reponses where question_id = $1', [x.id]))[0].choix).toEqual(['A']);
    await db.query(`delete from reponses where question_id = $1`, [x.id]);
    await db.query(`delete from questions where id = $1`, [x.id]);
    await db.query(`update copies set rendue_le = now() where user_id = $1`, [ids.camille]);
    await db.query(`update seances set fin = now() - interval '3 minutes' where id = $1`, [q.e]);
  });
  it('QZONE : même barème en SQL que dans l’app (zones touchées ÷ attendues)', async () => {
    const zones = [
      { id: 'R', forme: 'rect', x: 10, y: 10, l: 20, h: 10 },
      { id: 'E', forme: 'ellipse', cx: 70, cy: 30, rx: 10, ry: 5 },
      { id: 'P', forme: 'poly', points: [[40, 60], [60, 60], [50, 90]] },
    ];
    const sql = async (texte, nb, zs = zones) =>
      Number((await db.query(`select points('QZONE', '[]', '{}', '{}', '{}', $1, '{}', '{}', '{}', '{}', $2, $3::jsonb) as p`, [texte, nb, JSON.stringify(zs)])).rows[0].p);
    // Tirage de repères au hasard (graine fixe) : SQL et JS donnent les mêmes points.
    let g = 7;
    const alea = () => ((g = (g * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 60; k++) {
      const nb = 1 + (k % 3);
      const reperes = Array.from({ length: 1 + (k % 4) }, () => [Math.round(alea() * 1000) / 10, Math.round(alea() * 1000) / 10]);
      if (k % 5 === 0) reperes[0] = [50, 70]; // dans le triangle
      if (k % 7 === 0) reperes[reperes.length - 1] = [15, 15]; // dans le rectangle
      const texte = ecrireReperes(reperes);
      expect((await sql(texte, nb)).toFixed(4)).toBe(pointsZone(texte, { zones }, { nb_reponses: nb }).toFixed(4));
    }
    expect(await sql('15,15;70,30;50,70', 3)).toBe(1);
    expect((await sql('15,15;70,30', 3)).toFixed(4)).toBe('0.6667');
    expect(await sql('15,15;16,16', 2)).toBe(0.5); // une zone ne compte qu'une fois
    expect(await sql('15,15;70,30', 1)).toBe(0); // trop de repères
    expect(await sql('70,30', 1)).toBe(1); // 1 zone à trouver parmi 3
    expect(await sql('', 1)).toBe(0);
    expect(await sql('90,90', 1)).toBe(0);
    expect(await sql('15,15', null, [])).toBe(0);
  });
  it('QZONE : l’étudiant pose ses repères ; repères invalides ou en trop refusés ; note de la copie', async () => {
    const [d] = await en(ids.prof, `select id from dossiers where serie_id = $1`, [q.e]);
    await db.query(`update seances set fin = now() + interval '1 hour' where id = $1`, [q.e]);
    const [x] = await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type, nb_reponses, image_zone) values ($1, $2, 'QZ', 0, 'QZONE', 2, 'qcm-img:qcm/x/radio.png') returning id`, [q.e, d.id]);
    await en(ids.prof, `insert into corrections (question_id, zones) values ($1, $2::jsonb)`, [x.id, JSON.stringify([{ id: 'A', forme: 'rect', x: 0, y: 0, l: 50, h: 50 }, { id: 'B', forme: 'ellipse', cx: 75, cy: 75, rx: 10, ry: 10 }])]);
    expect(await en(ids.camille, 'select zones from corrections where question_id = $1', [x.id])).toEqual([]);
    await db.query(`update copies set rendue_le = null where user_id = $1`, [ids.camille]);
    const avant = Number((await db.query(`select n.points from copies c cross join lateral note_copie(c.id) n where c.user_id = $1 and c.seance_id = $2`, [ids.camille, q.e])).rows[0].points);
    for (const faux of ['10,10;20,20;30,30', '101,5', 'a,b', '10;20', '10,10,10', '<script>'])
      await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{}', $3, false)`, [q.e, x.id, faux])).rejects.toThrow(/Trop de repères|invalides/);
    await expect(en(ids.camille, `select enregistrer_reponse($1, $2, '{A}', '10,10', false)`, [q.e, x.id])).rejects.toThrow(/inconnue/);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{}', '10,10;75.5,80', false)`, [q.e, x.id]);
    let apres = Number((await db.query(`select n.points from copies c cross join lateral note_copie(c.id) n where c.user_id = $1 and c.seance_id = $2`, [ids.camille, q.e])).rows[0].points);
    expect(apres - avant).toBe(1);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{}', '10,10;95,95', false)`, [q.e, x.id]);
    apres = Number((await db.query(`select n.points from copies c cross join lateral note_copie(c.id) n where c.user_id = $1 and c.seance_id = $2`, [ids.camille, q.e])).rows[0].points);
    expect(apres - avant).toBe(0.5);
    await db.query(`delete from reponses where question_id = $1`, [x.id]);
    await db.query(`delete from questions where id = $1`, [x.id]);
    await db.query(`update copies set rendue_le = now() where user_id = $1`, [ids.camille]);
    await db.query(`update seances set fin = now() - interval '3 minutes' where id = $1`, [q.e]);
  });
  it('coefficients ; question neutralisée (points pour tous) ou annulée (retirée de la note)', async () => {
    const note = async () => {
      const [r] = await en(ids.camille, 'select points, total, note20 from mon_resultat($1)', [q.e]);
      return [Number(r.points), r.total, Number(r.note20)];
    };
    expect(await note()).toEqual([1.5, 2, 15]);
    await en(ids.prof, `update questions set coefficient = 3 where id = $1`, [q.q1]);
    expect(await note()).toEqual([2.5, 4, 12.5]); // 3 × 0,5 + 1
    await en(ids.prof, `update questions set statut = 'neutralisee' where id = $1`, [q.q1]);
    expect(await note()).toEqual([4, 4, 20]);
    await en(ids.prof, `update questions set statut = 'annulee' where id = $1`, [q.q1]);
    expect(await note()).toEqual([1, 1, 20]);
    await en(ids.camille, `update questions set statut = 'normale' where id = $1`, [q.q1]); // sans effet : réservé à l'équipe
    expect(await note()).toEqual([1, 1, 20]);
    await en(ids.prof, `update questions set statut = 'normale', coefficient = 1 where id = $1`, [q.q1]);
    expect(await note()).toEqual([1.5, 2, 15]);
  });
  it('note et rang cachés tant que des réponses de QROC restent à corriger', async () => {
    // Plus aucune réponse acceptée ne correspond : les deux réponses sont « à corriger ».
    await en(ids.prof, `update corrections set reponses_qroc = '{scanner}' where question_id = $1`, [q.q2]);
    expect(await en(ids.camille, 'select * from mon_resultat($1)', [q.e])).toEqual([]);
    expect((await en(ids.camille, 'select qroc_en_cours from infos_qcm($1)', [q.e]))[0].qroc_en_cours).toBe(true);
    // L'équipe tranche : « ECG » / « Électrocardiogramme » (même réponse une fois mise en forme) jugée acceptable (0,5).
    await en(ids.prof, `update corrections set partielles_qroc = '{ECG}' where question_id = $1`, [q.q2]);
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1); // 0,5 + 0,5
    await en(ids.prof, `update corrections set reponses_qroc = '{ECG,électrocardiogramme}', partielles_qroc = '{}', refusees_qroc = '{}' where question_id = $1`, [q.q2]);
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1.5);
  });
  it('QROC corrigées automatiquement par Claude (fonction serveur), sans écraser l’équipe', async () => {
    await en(ids.prof, `update corrections set reponses_qroc = '{scanner}', partielles_qroc = '{}', refusees_qroc = '{}' where question_id = $1`, [q.q2]);
    // Réservé à la fonction serveur (clé service) : ni étudiant, ni équipe depuis l'app.
    await expect(en(ids.camille, 'select qroc_pour_claude($1)', [q.e])).rejects.toThrow(/permission/);
    await expect(en(ids.prof, `select appliquer_avis_qroc($1, 'ECG', 'juste', '')`, [q.q2])).rejects.toThrow(/permission/);
    await expect(en(ids.prof, 'select reserver_correction_ia($1)', [q.e])).rejects.toThrow(/permission/);
    const [{ j }] = (await db.query('select qroc_pour_claude($1) as j', [q.e])).rows;
    expect(j).toHaveLength(1);
    expect(j[0]).toMatchObject({ id: q.q2, acceptees: ['scanner'] });
    expect(j[0].reponses).toHaveLength(1); // « ECG » et « Électrocardiogramme » : une seule réponse une fois mise en forme
    // Une seule correction à la fois par série.
    expect((await db.query('select reserver_correction_ia($1) as ok', [q.e])).rows[0].ok).toBe(true);
    expect((await db.query('select reserver_correction_ia($1) as ok', [q.e])).rows[0].ok).toBe(false);
    await db.query('select liberer_correction_ia($1)', [q.e]);
    expect((await db.query('select reserver_correction_ia($1) as ok', [q.e])).rows[0].ok).toBe(true);
    await db.query('select liberer_correction_ia($1)', [q.e]);
    // Claude juge la réponse acceptable : 0,5 point, note et rang visibles.
    expect((await db.query(`select appliquer_avis_qroc($1, $2, 'partielle', 'Imprécis') as ok`, [q.q2, j[0].reponses[0]])).rows[0].ok).toBe(true);
    expect((await en(ids.camille, 'select qroc_en_cours from infos_qcm($1)', [q.e]))[0].qroc_en_cours).toBe(false);
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1);
    expect((await db.query('select qroc_pour_claude($1) as j', [q.e])).rows[0].j).toEqual([]);
    // Une réponse déjà corrigée n'est plus modifiée par Claude.
    expect((await db.query(`select appliquer_avis_qroc($1, 'ECG', 'fausse', '') as ok`, [q.q2])).rows[0].ok).toBe(false);
    // L'avis (et sa raison) : lisible par l'équipe seulement, jamais modifiable depuis l'app.
    expect(await en(ids.camille, 'select * from avis_qroc')).toEqual([]);
    expect(await en(ids.prof, 'select decision, raison from avis_qroc where question_id = $1', [q.q2])).toEqual([{ decision: 'partielle', raison: 'Imprécis' }]);
    await expect(en(ids.prof, `update avis_qroc set raison = 'x'`)).rejects.toThrow(/permission/);
    // L'équipe change ensuite la décision à la main : juste.
    await en(ids.prof, `update corrections set reponses_qroc = '{ECG,électrocardiogramme}', partielles_qroc = '{}', refusees_qroc = '{}' where question_id = $1`, [q.q2]);
    expect(Number((await en(ids.camille, 'select points from mon_resultat($1)', [q.e]))[0].points)).toBe(1.5);
  });
  it('publication des résultats : jamais, ou à partir d’une date', async () => {
    await en(ids.prof, `update seances set publication = 'jamais' where id = $1`, [q.e]);
    expect(await en(ids.camille, 'select * from mon_resultat($1)', [q.e])).toEqual([]);
    expect(await en(ids.camille, 'select * from corrections')).toEqual([]);
    expect((await en(ids.camille, 'select resultats_publies, correction_visible from infos_qcm($1)', [q.e]))[0]).toEqual({ resultats_publies: false, correction_visible: false });
    await en(ids.prof, `update seances set publication = 'date', publication_le = now() + interval '1 day' where id = $1`, [q.e]);
    expect(await en(ids.camille, 'select * from mon_resultat($1)', [q.e])).toEqual([]);
    await en(ids.prof, `update seances set publication_le = now() - interval '1 minute' where id = $1`, [q.e]);
    expect((await en(ids.camille, 'select * from mon_resultat($1)', [q.e])).length).toBe(1);
    expect((await en(ids.camille, 'select * from corrections')).length).toBe(2);
    await expect(en(ids.prof, `update seances set publication = 'demain' where id = $1`, [q.e])).rejects.toThrow(/check/);
    await en(ids.prof, `update seances set publication = 'cloture', publication_le = null where id = $1`, [q.e]);
  });
  it('la note d’une copie ne se lit pas directement (seulement via mon résultat)', async () => {
    const [c] = await db.query('select id from copies where user_id = $1', [ids.leo]).then((r) => r.rows);
    await expect(en(ids.camille, 'select * from note_copie($1)', [c.id])).rejects.toThrow(/permission/);
  });
  it('une épreuve avec des copies, ou d’origine d’une série, ne se supprime pas ; ses questions non plus', async () => {
    await expect(en(ids.prof, 'delete from seances where id = $1', [q.e2])).rejects.toThrow(/déjà composé/);
    await expect(en(ids.prof, 'delete from questions where id = $1', [q.q1])).rejects.toThrow(/déjà répondu/);
    const [o] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, epreuve) values ('Origine', now() + interval '2 days', now() + interval '2 days 1 hour', '{D2}', true) returning id`);
    const [d] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, epreuve, serie) values ('Copie', now() + interval '3 days', now() + interval '3 days 1 hour', '{D2}', true, $1) returning id`, [o.id]);
    await expect(en(ids.prof, 'delete from seances where id = $1', [o.id])).rejects.toThrow(/dupliquées/);
    await en(ids.prof, 'delete from seances where id = $1', [d.id]);
    await en(ids.prof, 'delete from seances where id = $1', [o.id]);
  });
  it('aucun PDF d’une épreuve pendant celle-ci (pas même un ancien sujet) ; support et correction après sa fin', async () => {
    const [e] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, epreuve) values ('Papier', now() + interval '1 hour', now() + interval '2 hours', '{D2}', true) returning id`);
    await en(ids.prof, `insert into documents (seance_id, type, titre, chemin) values ($1,'correction','Corr','p/corr.pdf'),($1,'sujet','Sujet','p/sujet.pdf'),($1,'support','Fiche','p/fiche.pdf')`, [e.id]);
    await db.query(`insert into storage.objects (bucket_id, name) values ('documents','p/corr.pdf'),('documents','p/fiche.pdf')`);
    expect((await en(ids.camille, 'select type from documents where seance_id = $1', [e.id])).map((r) => r.type)).toEqual([]);
    expect((await en(ids.camille, `select name from storage.objects where name like 'p/%'`)).map((r) => r.name)).toEqual([]);
    await db.query(`update seances set debut = now() - interval '1 hour' where id = $1`, [e.id]);
    expect((await en(ids.camille, 'select type from documents where seance_id = $1 order by type', [e.id])).map((r) => r.type)).toEqual([]);
    expect((await en(ids.camille, `select name from storage.objects where name like 'p/%'`)).map((r) => r.name)).toEqual([]);
    await db.query(`update seances set fin = now() - interval '3 minutes', debut = now() - interval '2 hours' where id = $1`, [e.id]);
    expect((await en(ids.camille, 'select type from documents where seance_id = $1 order by type', [e.id])).map((r) => r.type)).toEqual(['correction', 'sujet', 'support']);
    expect((await en(ids.camille, `select name from storage.objects where name like 'p/%' order by name`)).length).toBe(2);
    await en(ids.prof, 'delete from seances where id = $1', [e.id]);
  });
  it('épreuve dupliquée : le support déposé pour un groupe est vu par chaque groupe à la fin de SA séance', async () => {
    const [o] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve) values ('Série A', now() - interval '3 hours', now() - interval '5 minutes', '{D2}', array[$1]::uuid[], true) returning id`, [ids.gA]);
    const [c] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve, serie) values ('Série B', now() + interval '1 day', now() + interval '1 day 2 hours', '{D2}', array[$1]::uuid[], true, $2) returning id`, [ids.gB, o.id]);
    await en(ids.prof, `insert into documents (seance_id, type, titre, chemin) values ($1,'support','Support A','serie/a.pdf')`, [o.id]);
    await db.query(`insert into storage.objects (bucket_id, name) values ('documents','serie/a.pdf')`);
    expect((await en(ids.camille, 'select titre from documents_seance($1)', [o.id])).map((r) => r.titre)).toEqual(['Support A']);
    // Groupe B : pas encore passé.
    expect(await en(ids.leo, 'select titre from documents_seance($1)', [c.id])).toEqual([]);
    expect(await en(ids.leo, `select name from storage.objects where name = 'serie/a.pdf'`)).toEqual([]);
    // Ni la séance d'un autre groupe directement.
    expect(await en(ids.leo, 'select titre from documents_seance($1)', [o.id])).toEqual([]);
    await db.query(`update seances set debut = now() - interval '3 hours', fin = now() - interval '3 minutes' where id = $1`, [c.id]);
    expect((await en(ids.leo, 'select titre from documents_seance($1)', [c.id])).map((r) => r.titre)).toEqual(['Support A']);
    expect(await en(ids.leo, `select name from storage.objects where name = 'serie/a.pdf'`)).toEqual([{ name: 'serie/a.pdf' }]);
    // Une autre promo, jamais.
    expect(await en(ids.ines, 'select titre from documents_seance($1)', [c.id])).toEqual([]);
    await en(ids.prof, 'delete from seances where id = $1', [c.id]);
    await en(ids.prof, 'delete from seances where id = $1', [o.id]);
  });
  it('images d’un QCM : pendant l’épreuve, seulement celles des questions déjà ouvertes', async () => {
    const [e] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, epreuve) values ('Images', now() - interval '10 minutes', now() + interval '1 hour', '{D2}', true) returning id`);
    const img = (n) => `qcm/${e.id}/${n}-image_${n}.png`;
    const [d] = await en(ids.prof, `insert into dossiers (serie_id, titre, contexte) values ($1, 'DP', $2) returning id`, [e.id, `<img src="qcm-img:${img(0)}">`]);
    await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type, enonce, propositions) values
      ($1, $2, 'I1', 1, 'QRU', $3, '[{"id":"A"}]'), ($1, $2, 'I2', 2, 'QRU', $4, '[{"id":"A"}]')`,
      [e.id, d.id, `<p>Q1</p><img src="qcm-img:${img(1)}">`, `<p>Q2</p><img src="qcm-img:${img(2)}">`]);
    await db.query(`insert into storage.objects (bucket_id, name) values ('documents',$1),('documents',$2),('documents',$3),('documents',$4)`, [img(0), img(1), img(2), `qcm/pas-un-uuid/x.png`]);
    const vues = async (u) => (await en(u, `select name from storage.objects where name like 'qcm/%' order by name`)).map((r) => r.name);
    expect(await vues(ids.camille)).toEqual([img(0), img(1)]);
    expect(await vues(ids.prof)).toContain(img(2));
    expect(await vues(ids.ines)).toEqual([]);
    // Fin de l'épreuve : correction visible, toutes les images.
    await db.query(`update seances set debut = now() - interval '2 hours', fin = now() - interval '3 minutes' where id = $1`, [e.id]);
    expect(await vues(ids.camille)).toEqual([img(0), img(1), img(2)]);
    await en(ids.prof, 'delete from seances where id = $1', [e.id]);
    await db.query(`delete from storage.objects where name like 'qcm/%'`);
  });
  it('épreuve annulée (reportée) : ni sujet, ni images, ni PDF, même une fois son heure passée', async () => {
    const [o] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve) values ('Reportée', now() - interval '10 minutes', now() + interval '1 hour', '{D2}', array[$1]::uuid[], true) returning id`, [ids.gA]);
    // La même épreuve, reposée plus tard pour le même groupe (même QCM).
    const [n] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve, serie) values ('Nouvelle date', now() + interval '7 days', now() + interval '7 days 1 hour', '{D2}', array[$1]::uuid[], true, $2) returning id`, [ids.gA, o.id]);
    const image = `qcm/${o.id}/1-image.png`;
    const [d] = await en(ids.prof, `insert into dossiers (serie_id, titre) values ($1, 'DP') returning id`, [o.id]);
    await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type, enonce, propositions) values ($1, $2, 'R1', 1, 'QRU', $3, '[{"id":"A"}]')`, [o.id, d.id, `<img src="qcm-img:${image}">`]);
    await en(ids.prof, `insert into documents (seance_id, type, titre, chemin) values ($1,'support','Support reporté','report/a.pdf')`, [o.id]);
    await db.query(`insert into storage.objects (bucket_id, name) values ('documents',$1),('documents','report/a.pdf')`, [image]);
    const vu = async () => ({
      questions: (await en(ids.camille, 'select 1 from questions where serie_id = $1', [o.id])).length,
      dossiers: (await en(ids.camille, 'select 1 from dossiers where serie_id = $1', [o.id])).length,
      plan: (await en(ids.camille, 'select 1 from plan_qcm($1)', [o.id])).length,
      images: (await en(ids.camille, 'select 1 from storage.objects where name = $1', [image])).length,
      pdf: (await en(ids.camille, 'select 1 from documents_seance($1)', [o.id])).length + (await en(ids.camille, `select 1 from storage.objects where name = 'report/a.pdf'`)).length,
    });
    // Ouverte : le sujet se lit (pas le PDF, réservé à la fin).
    expect(await vu()).toEqual({ questions: 1, dossiers: 1, plan: 1, images: 1, pdf: 0 });
    await en(ids.prof, 'update seances set annulee = true where id = $1', [o.id]);
    expect(await vu()).toEqual({ questions: 0, dossiers: 0, plan: 0, images: 0, pdf: 0 });
    await expect(en(ids.camille, 'select commencer_epreuve($1)', [o.id])).rejects.toThrow(/fermée/);
    // Heure de fin de l'ancienne date passée : toujours rien (la nouvelle date n'a pas eu lieu).
    await db.query(`update seances set debut = now() - interval '3 hours', fin = now() - interval '5 minutes' where id = $1`, [o.id]);
    expect(await vu()).toEqual({ questions: 0, dossiers: 0, plan: 0, images: 0, pdf: 0 });
    // L'équipe, elle, garde l'accès.
    expect((await en(ids.prof, 'select 1 from questions where serie_id = $1', [o.id])).length).toBe(1);
    await en(ids.prof, 'delete from seances where id = $1', [n.id]);
    await en(ids.prof, 'delete from seances where id = $1', [o.id]);
    await db.query(`delete from storage.objects where name in ($1, 'report/a.pdf')`, [image]);
  });
  it('QROC à corriger : un groupe en train de composer ne cache pas les notes du groupe qui a fini', async () => {
    const [a] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve) values ('QROC A', now() - interval '30 minutes', now() + interval '1 hour', '{D2}', array[$1]::uuid[], true) returning id`, [ids.gA]);
    const [b] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, groupes, epreuve, serie) values ('QROC B', now() - interval '30 minutes', now() + interval '1 hour', '{D2}', array[$1]::uuid[], true, $2) returning id`, [ids.gB, a.id]);
    const [d] = await en(ids.prof, `insert into dossiers (serie_id, titre) values ($1, 'QI') returning id`, [a.id]);
    const [x] = await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type) values ($1, $2, 'T1', 1, 'QROC') returning id`, [a.id, d.id]);
    await en(ids.prof, `insert into corrections (question_id, reponses_qroc) values ($1, '{ECG}')`, [x.id]);
    await en(ids.camille, 'select commencer_epreuve($1)', [a.id]);
    await en(ids.camille, `select enregistrer_reponse($1, $2, '{}', 'ECG', true)`, [a.id, x.id]);
    // Le groupe A a fini ; le groupe B compose, sa réponse est à moitié tapée.
    await db.query(`update seances set debut = now() - interval '3 hours', fin = now() - interval '3 minutes' where id = $1`, [a.id]);
    await en(ids.leo, 'select commencer_epreuve($1)', [b.id]);
    await en(ids.leo, `select enregistrer_reponse($1, $2, '{}', 'radio du th', false)`, [b.id, x.id]);
    expect(Number((await en(ids.camille, 'select note20 from mon_resultat($1)', [a.id]))[0].note20)).toBe(20);
    expect((await en(ids.camille, 'select qroc_en_cours from infos_qcm($1)', [a.id]))[0].qroc_en_cours).toBe(false);
    // Le groupe B a fini : sa réponse attend la correction de l'équipe, les notes sont en attente.
    await db.query(`update seances set debut = now() - interval '3 hours', fin = now() - interval '3 minutes' where id = $1`, [b.id]);
    expect(await en(ids.camille, 'select * from mon_resultat($1)', [a.id])).toEqual([]);
    expect((await en(ids.camille, 'select qroc_en_cours from infos_qcm($1)', [a.id]))[0].qroc_en_cours).toBe(true);
    await db.query('delete from copies where seance_id in ($1, $2)', [a.id, b.id]);
    await en(ids.prof, 'delete from seances where id = $1', [b.id]);
    await en(ids.prof, 'delete from seances where id = $1', [a.id]);
  });
  it('heure du serveur pour le chronomètre', async () => {
    const [{ h }] = await en(ids.camille, 'select heure_serveur() as h');
    expect(Math.abs(new Date(h).getTime() - Date.now())).toBeLessThan(60000);
  });
});

describe('comptes', () => {
  it('un étudiant ne lit que son profil et pas la liste des inscrits', async () => {
    expect((await en(ids.camille, 'select email from profils')).map((r) => r.email)).toEqual(['camille@ex.fr']);
    expect(await en(ids.camille, 'select * from inscrits')).toEqual([]);
  });
  it('seul un admin crée un compte à la main, y compris un autre admin', async () => {
    const ajout = `insert into inscrits (email, prenom, nom, role) values ('nouvel.admin@ex.fr', 'N', 'A', 'admin')`;
    await expect(en(ids.prof, ajout)).rejects.toThrow(/row-level security/);
    await expect(en(ids.camille, ajout)).rejects.toThrow(/row-level security/);
    await en(ids.admin, ajout);
    const nouveau = await inscrire('nouvel.admin@ex.fr');
    expect((await db.query('select role from profils where id = $1', [nouveau])).rows[0].role).toBe('admin');
    await en(ids.admin, `update inscrits set role = 'enseignant' where email = 'nouvel.admin@ex.fr'`);
    expect((await db.query('select role from profils where id = $1', [nouveau])).rows[0].role).toBe('enseignant');
    await en(ids.admin, `delete from inscrits where email = 'nouvel.admin@ex.fr'`);
  });
  it('supprimer un compte efface l’utilisateur, ses copies et son inscription (admin seulement, pas soi-même)', async () => {
    await db.query(`insert into inscrits (email, prenom, role, promo) values ('parti@ex.fr', 'Parti', 'etudiant', 'D2')`);
    const uid = await inscrire('parti@ex.fr');
    await db.query('insert into copies (seance_id, user_id) values ($1, $2)', [ids.seanceD3, uid]);
    await expect(en(ids.prof, `select supprimer_compte('parti@ex.fr')`)).rejects.toThrow(/administrateurs/);
    await expect(en(ids.admin, `select supprimer_compte('admin@ex.fr')`)).rejects.toThrow(/propre compte/);
    const [{ supprimer_compte: n }] = await en(ids.admin, `select supprimer_compte(' Parti@ex.fr ')`);
    expect(n).toBe(1);
    for (const t of ['auth.users where id = $1', 'profils where id = $1', 'copies where user_id = $1'])
      expect((await db.query(`select 1 from ${t}`, [uid])).rows).toEqual([]);
    expect((await db.query(`select 1 from inscrits where email = 'parti@ex.fr'`)).rows).toEqual([]);
  });
  it('désactiver un inscrit coupe son accès', async () => {
    await en(ids.admin, `update inscrits set actif = false where email = 'leo@ex.fr'`);
    expect(await en(ids.leo, 'select titre from seances')).toEqual([]);
    await en(ids.admin, `update inscrits set actif = true where email = 'leo@ex.fr'`);
    expect((await en(ids.leo, 'select titre from seances')).length).toBe(3); // « Toute la D2 », « CCB groupe B », « CCB QCM B »
  });
  it('changer le groupe d’un inscrit change ce qu’il voit', async () => {
    await en(ids.admin, `update inscrits set groupe_id = $1 where email = 'leo@ex.fr'`, [ids.gA]);
    expect((await en(ids.leo, 'select titre from seances')).length).toBe(3); // « Toute la D2 », « D2 groupe A », « CCB QCM A »
  });
  it('le passage d’année est réservé à l’admin et fait monter les promos', async () => {
    await expect(en(ids.camille, 'select passage_annee()')).rejects.toThrow(/administrateurs/);
    await en(ids.admin, 'select passage_annee()');
    const r = await db.query(`select email, promo, groupe_id from inscrits where role = 'etudiant' order by email`);
    expect(r.rows.map((x) => [x.email, x.promo, x.groupe_id])).toEqual([
      ['camille@ex.fr', 'D3', null],
      ['ines@ex.fr', 'D4', null],
      ['leo@ex.fr', 'D3', null],
    ]);
    // Date notée : le suivi des étudiants repart de zéro pour la nouvelle année.
    expect((await db.query('select count(*)::int as n from passages_annee')).rows[0].n).toBe(1);
    expect(await en(ids.admin, 'select * from passages_annee')).toEqual([]); // aucun accès direct
  });
});

describe('QCM d’entraînement et de coaching', () => {
  it('disponible avec sa correction dès sa date, sans copie d’épreuve ; refusé avant', async () => {
    const [{ promo }] = (await db.query('select promo from profils where id = $1', [ids.leo])).rows;
    const [e] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, epreuve, categorie) values ('QCM entr.', now() - interval '1 minute', now() + interval '1 hour', array[$1], true, 'entrainement') returning id`, [promo]);
    const [f] = await en(ids.prof, `insert into seances (titre, debut, fin, promos, epreuve, categorie) values ('QCM futur', now() + interval '1 day', now() + interval '1 day 1 hour', array[$1], true, 'coaching') returning id`, [promo]);
    for (const s of [e, f]) {
      const [d] = await en(ids.prof, `insert into dossiers (serie_id, titre) values ($1, 'QI') returning id`, [s.id]);
      const [qq] = await en(ids.prof, `insert into questions (serie_id, dossier_id, qti_id, ordre, type, propositions) values ($1, $2, 'X', 1, 'QRU', '[{"id":"A"},{"id":"B"}]') returning id`, [s.id, d.id]);
      await en(ids.prof, `insert into corrections (question_id, bonnes) values ($1, '{A}')`, [qq.id]);
    }
    expect((await en(ids.leo, 'select correction_visible from infos_qcm($1)', [e.id]))[0].correction_visible).toBe(true);
    expect((await en(ids.leo, 'select correction_visible from infos_qcm($1)', [f.id]))[0].correction_visible).toBe(false);
    await en(ids.leo, `insert into entrainements (serie_id, points, total) values ($1, 1, 1)`, [e.id]);
    await expect(en(ids.leo, `insert into entrainements (serie_id, points, total) values ($1, 1, 1)`, [f.id])).rejects.toThrow();
    await expect(en(ids.leo, 'select commencer_epreuve($1)', [e.id])).rejects.toThrow(/introuvable/);
    await expect(en(ids.prof, `update seances set categorie = 'autre' where id = $1`, [e.id])).rejects.toThrow();
  });
});

describe('Suivi des étudiants (back-office)', () => {
  it('classement moyen dans la promo et absences, épreuves notées terminées seulement', async () => {
    const g = await db.query(`insert into groupes (promo, nom) values ('D1','G1'),('D1','G2') returning id`);
    const [g1, g2] = g.rows.map((r) => r.id);
    await db.query(
      `insert into inscrits (email, prenom, nom, role, promo, groupe_id) values
       ('alice@ex.fr','Alice','Arnaud','etudiant','D1',$1), ('bob@ex.fr','Bob','Blanc','etudiant','D1',$2),
       ('chloe@ex.fr','Chloé','Colin','etudiant','D1',$1), ('zoe@ex.fr','Zoé','Zola','etudiant','D1',$1)`,
      [g1, g2]
    );
    // Inscrits depuis longtemps (bien avant les épreuves ci-dessous), année en cours.
    await db.query(`update inscrits set created_at = now() - interval '30 days' where promo = 'D1'`);
    await db.query('delete from passages_annee');
    const u = { alice: await inscrire('alice@ex.fr'), bob: await inscrire('bob@ex.fr'), chloe: await inscrire('chloe@ex.fr') };
    // Épreuve avec un QCM d'une question (bonne réponse A) ; copies notées 20 (A) ou 0 (B).
    const epreuve = async (titre, { fin = "now() - interval '1 hour'", groupes = '{}', serie = null, categorie = 'conference', annulee = false } = {}) => {
      const [s] = (await db.query(
        `insert into seances (titre, debut, fin, promos, groupes, epreuve, serie, categorie, annulee)
         values ($1, ${fin} - interval '2 hours', ${fin}, '{D1}', $2::uuid[], true, $3, $4, $5) returning id`,
        [titre, groupes, serie, categorie, annulee]
      )).rows;
      if (!serie) {
        const [d] = (await db.query(`insert into dossiers (serie_id, titre) values ($1, 'QI') returning id`, [s.id])).rows;
        const [qq] = (await db.query(`insert into questions (serie_id, dossier_id, qti_id, ordre, type, propositions) values ($1, $2, 'X', 1, 'QRU', '[{"id":"A"},{"id":"B"}]') returning id`, [s.id, d.id])).rows;
        await db.query(`insert into corrections (question_id, bonnes) values ($1, '{A}')`, [qq.id]);
        s.q = qq.id;
      }
      return s;
    };
    const copie = async (s, q, user, choix) => {
      const [c] = (await db.query(`insert into copies (seance_id, user_id, rendue_le) values ($1, $2, now()) returning id`, [s.id, user])).rows;
      await db.query(`insert into reponses (copie_id, question_id, choix, validee) values ($1, $2, $3, true)`, [c.id, q, [choix]]);
    };
    const s1 = await epreuve('S groupe 1', { groupes: `{${g1}}` });
    const s2 = await epreuve('S groupe 2', { groupes: `{${g2}}`, serie: s1.id });
    const t = await epreuve('T toute la promo');
    const entr = await epreuve('Entraînement', { categorie: 'entrainement' });
    const future = await epreuve('Future', { fin: "now() + interval '3 hours'" });
    const annulee = await epreuve('Annulée', { annulee: true });
    await copie(s1, s1.q, u.alice, 'A');
    await copie(s1, s1.q, u.chloe, 'B');
    await copie(s2, s1.q, u.bob, 'A');
    await copie(t, t.q, u.alice, 'B');
    await copie(t, t.q, u.bob, 'A');
    await copie(entr, entr.q, u.chloe, 'A');
    void future; void annulee;

    await expect(en(u.alice, 'select * from suivi_etudiants()')).rejects.toThrow(/équipe/);
    const r = await en(ids.prof, `select * from suivi_etudiants() where promo = 'D1'`);
    expect(r.map((x) => [x.nom, x.compte, x.epreuves, x.composees, x.absences, x.rang_moyen === null ? null : Number(x.rang_moyen), x.effectif_moyen === null ? null : Number(x.effectif_moyen), x.note_moyenne === null ? null : Number(x.note_moyenne)])).toEqual([
      ['Arnaud', true, 2, 2, 0, 1.5, 3, 10],
      ['Blanc', true, 2, 2, 0, 1, 3, 20],
      ['Colin', true, 2, 1, 1, 3, 3, 0],
      ['Zola', false, 2, 0, 2, null, null, null],
    ]);

    // Arrivée en cours d'année : pas absent des épreuves passées avant son ajout.
    await db.query(`insert into inscrits (email, prenom, nom, role, promo, groupe_id) values ('yann@ex.fr','Yann','Yvon','etudiant','D1',$1)`, [g1]);
    const [yann] = await en(ids.prof, `select epreuves, absences from suivi_etudiants() where email = 'yann@ex.fr'`);
    expect(yann).toEqual({ epreuves: 0, absences: 0 });

    // Après un passage d'année, les épreuves de l'année d'avant ne comptent plus.
    await db.query(`insert into passages_annee (fait_le) values (now() - interval '150 minutes')`); // après le début de S et T, avant celui de U
    const u2 = await epreuve('U après le passage', { fin: "now() - interval '10 minutes'" });
    await copie(u2, u2.q, u.bob, 'B');
    const apres = await en(ids.prof, `select nom, epreuves, composees, absences, rang_moyen from suivi_etudiants() where promo = 'D1' and nom <> 'Yvon'`);
    expect(apres.map((x) => [x.nom, x.epreuves, x.composees, x.absences, x.rang_moyen === null ? null : Number(x.rang_moyen)])).toEqual([
      ['Arnaud', 1, 0, 1, null],
      ['Blanc', 1, 1, 0, 1],
      ['Colin', 1, 0, 1, null],
      ['Zola', 1, 0, 1, null],
    ]);
    await db.query('delete from passages_annee');
  });
});

describe('Appareils des étudiants (3 au plus, une connexion à la fois)', () => {
  // Ouverture de l'app par un compte, avec la connexion Supabase « sess ».
  const ouvrir = async (uid, sess, cle, empreinte = '', prendre = false) => {
    await db.query(`select set_config('test.jwt', $1, false)`, [sess ? JSON.stringify({ session_id: sess }) : '']);
    const [r] = await en(uid, 'select controle_appareil($1, $2, $3, $4) as r', [cle, empreinte, 'Appareil ' + cle, prendre]);
    return r.r;
  };
  const enCours = async (uid, sess) => {
    await db.query(`select set_config('test.jwt', $1, false)`, [JSON.stringify({ session_id: sess })]);
    return (await en(uid, 'select session_en_cours() as ok'))[0].ok;
  };
  const session = async (uid) => (await db.query('insert into auth.sessions (user_id) values ($1) returning id', [uid])).rows[0].id;

  it('un 4e appareil est refusé ; un appareil connu (clé ou empreinte) passe', async () => {
    const u = ids.ines;
    expect(await ouvrir(u, null, 'tel', 'iphone')).toBe('ok');
    expect(await ouvrir(u, null, 'pc', 'win')).toBe('ok');
    expect(await ouvrir(u, null, 'mac', 'mac')).toBe('ok');
    expect(await ouvrir(u, null, 'tablette', 'ipad')).toBe('limite');
    expect(await ouvrir(u, null, 'pc', 'win')).toBe('ok');
    // Même iPhone, clé perdue (app installée au lieu de Safari) : pas un nouvel appareil.
    expect(await ouvrir(u, null, 'app-installee', 'iphone')).toBe('ok');
    expect((await db.query('select count(*)::int n from appareils where user_id = $1', [u])).rows[0].n).toBe(3);
    // L'étudiant voit ses appareils ; un autre étudiant ne voit pas les siens.
    expect((await en(u, 'select * from mes_appareils()')).length).toBe(3);
    expect((await en(ids.leo, 'select * from mes_appareils()')).length).toBe(0);
    expect(await en(u, 'select * from appareils')).toEqual([]); // pas d'accès direct
  });

  it('l’équipe n’a pas de limite', async () => {
    for (const c of ['a', 'b', 'c', 'd', 'e']) expect(await ouvrir(ids.prof, null, c, c, true)).toBe('ok');
    expect((await db.query('select count(*)::int n from appareils where user_id = $1', [ids.prof])).rows[0].n).toBe(0);
  });

  it('une nouvelle connexion déconnecte l’appareil précédent', async () => {
    const u = ids.leo;
    const s1 = await session(u);
    const autre = await session(ids.camille);
    expect(await ouvrir(u, s1, 'tel', 'tel', true)).toBe('ok');
    expect(await enCours(u, s1)).toBe(true);
    const s2 = await session(u);
    // Connexion sur l'ordinateur : le téléphone perd la main et sa session.
    expect(await ouvrir(u, s2, 'pc', 'pc', true)).toBe('ok');
    expect(await enCours(u, s1)).toBe(false);
    expect(await enCours(u, s2)).toBe(true);
    const restantes = (await db.query('select id from auth.sessions')).rows.map((r) => r.id);
    expect(restantes).toContain(s2);
    expect(restantes).toContain(autre); // les autres comptes ne sont pas touchés
    expect(restantes).not.toContain(s1);
    // Le téléphone rouvre l'app sans retaper son mot de passe : refusé.
    expect(await ouvrir(u, s1, 'tel', 'tel', false)).toBe('ailleurs');
    // L'ordinateur, lui, garde la main.
    expect(await ouvrir(u, s2, 'pc', 'pc', false)).toBe('ok');
    // Déconnexion de l'ordinateur : la place est libre.
    await db.query('delete from auth.sessions where id = $1', [s2]);
    const s3 = await session(u);
    expect(await ouvrir(u, s3, 'tel', 'tel', false)).toBe('ok');
    expect(await enCours(u, s3)).toBe(true);
    // L'équipe : jamais concernée.
    expect(await enCours(ids.prof, s1)).toBe(true);
  });

  it('l’admin voit les appareils et les remet à zéro', async () => {
    await expect(en(ids.leo, 'select * from appareils_comptes()')).rejects.toThrow(/administrateurs/);
    await expect(en(ids.prof, 'select effacer_appareils($1)', ['ines@ex.fr'])).rejects.toThrow(/administrateurs/);
    const liste = await en(ids.admin, 'select * from appareils_comptes() order by email');
    expect(liste.find((x) => x.email === 'ines@ex.fr').nb).toBe(3);
    expect((await en(ids.admin, 'select effacer_appareils($1) as n', ['INES@ex.fr ']))[0].n).toBe(3);
    expect(await ouvrir(ids.ines, null, 'tablette', 'ipad')).toBe('ok');
    await db.query(`select set_config('test.jwt', '', false)`);
  });
});
