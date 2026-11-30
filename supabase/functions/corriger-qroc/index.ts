// Fonction Supabase « corriger-qroc » : Claude corrige automatiquement les
// réponses de QROC que la correction tolérante ne reconnaît pas.
//
// Appelée par l'app quand un étudiant rend sa copie ou ouvre son résultat,
// et quand l'équipe ouvre « Correction des QROC ». Pour la série de l'épreuve,
// elle lit les réponses encore « à corriger » (qroc_pour_claude), demande
// l'avis de Claude et l'applique (appliquer_avis_qroc) : juste (1 point),
// acceptable (0,5) ou fausse (0), avec la raison gardée pour l'équipe.
// Une réponse déjà corrigée (par Claude ou l'équipe) n'est jamais renvoyée
// à Claude ni modifiée : l'équipe garde la main au back-office.
//
// Mise en place (une fois) :
//   1. Créer une clé API sur https://platform.claude.com (compte payant).
//   2. Supabase > Edge Functions > Secrets : ANTHROPIC_API_KEY = la clé.
//   3. Déployer : supabase functions deploy corriger-qroc
//      (ou coller ce fichier dans Supabase > Edge Functions > Deploy a new function).
//
// Entrée : { seance }  ·  Sortie : { corrigees, echecs } (ou { occupee: true })

import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const MODELE = 'claude-opus-5-5';
const MAX_QUESTIONS = 80;
const MAX_REPONSES = 150;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reponse = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const CONSIGNES = `Tu corriges des QROC (questions à réponse ouverte et courte) d'examens blancs de médecine (EDN, France), pour une prépa.
Pour chaque réponse d'étudiant, décide :
- "juste" : même sens médical qu'une réponse acceptée (synonyme, abréviation reconnue, formulation équivalente, précision en plus qui ne change pas le sens ni n'ajoute d'erreur).
- "partielle" : réponse incomplète ou imprécise mais pas fausse, qui mériterait la moitié des points.
- "fausse" : autre notion, notion contraire (hypo/hyper, droite/gauche…), réponse trop vague, ou réponse qui ajoute une erreur.
Les réponses acceptées, acceptables et refusées par l'équipe font foi : suis-les. Une réponse qui ne fait que s'en approcher par l'orthographe sans en avoir le sens est fausse.
En cas de doute réel entre deux décisions, choisis la plus sévère et dis-le dans la raison.
"raison" : une phrase courte en français, pour l'enseignant.
Réponds pour chaque réponse listée, en recopiant le texte de la réponse à l'identique.`;

const SCHEMA = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          reponse: { type: 'string' },
          decision: { type: 'string', enum: ['juste', 'partielle', 'fausse'] },
          raison: { type: 'string' },
        },
        required: ['reponse', 'decision', 'raison'],
        additionalProperties: false,
      },
    },
  },
  required: ['verdicts'],
  additionalProperties: false,
};

type Question = {
  id: string; contexte?: string; enonce: string; acceptees?: string[]; partielles?: string[];
  refusees?: string[]; commentaire?: string; reponses: string[];
};

// Texte sans balises HTML (énoncés stockés en HTML).
const texteBrut = (h?: string) =>
  String(h ?? '')
    .replace(/<img[^>]*>/gi, ' [image] ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

const liste = (l?: string[]) => (l && l.length ? l.map((x) => `- ${x}`).join('\n') : '(aucune)');

function demande(q: Question) {
  return [
    q.contexte ? `Cas clinique :\n${q.contexte}` : '',
    `Question :\n${q.enonce}`,
    `Réponses acceptées par l'équipe (1 point) :\n${liste(q.acceptees)}`,
    `Réponses jugées acceptables (0,5 point) :\n${liste(q.partielles)}`,
    `Réponses refusées par l'équipe (0 point) :\n${liste(q.refusees)}`,
    q.commentaire ? `Commentaire de correction :\n${q.commentaire}` : '',
    `Réponses d'étudiants à corriger :\n${q.reponses.map((r, i) => `${i + 1}. ${r}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');
}

async function corrigerSerie(admin: SupabaseClient, client: Anthropic, serie: string) {
  const { data: questions, error } = await admin.rpc('qroc_pour_claude', { p_serie: serie });
  if (error) throw error;
  let corrigees = 0;
  const echecs: string[] = [];
  const corriger = async (q: Question) => {
    q = { ...q, contexte: texteBrut(q.contexte).slice(0, 4000), enonce: texteBrut(q.enonce).slice(0, 3000), commentaire: texteBrut(q.commentaire).slice(0, 3000), reponses: q.reponses.slice(0, MAX_REPONSES) };
    try {
      const r = await client.beta.messages.create({
        model: MODELE,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        system: [{ type: 'text', text: CONSIGNES, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: demande(q) }],
      } as never);
      if (r.stop_reason === 'refusal' || r.stop_reason === 'max_tokens') throw new Error(r.stop_reason);
      const texte = r.content.filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
      const verdicts = (JSON.parse(texte).verdicts ?? []) as { reponse: string; decision: string; raison: string }[];
      // Seules les réponses envoyées sont appliquées, chacune une fois.
      const voulues = new Set(q.reponses);
      for (const v of verdicts) {
        if (!voulues.delete(v.reponse)) continue;
        const { data: ok } = await admin.rpc('appliquer_avis_qroc', { p_question: q.id, p_texte: v.reponse, p_decision: v.decision, p_raison: v.raison });
        if (ok) corrigees++;
      }
    } catch (e) {
      console.error('corriger-qroc', q.id, e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : String(e));
      echecs.push(q.id);
    }
  };
  const liste = ((questions ?? []) as Question[]).slice(0, MAX_QUESTIONS);
  // 5 questions à la fois, pour rester sous les limites de débit.
  for (let i = 0; i < liste.length; i += 5) await Promise.all(liste.slice(i, i + 5).map(corriger));
  return { corrigees, echecs, vues: liste.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reponse({ erreur: 'Méthode non permise.' }, 405);

  // Tout compte actif de la MDEPi (la fonction ne renvoie aucune donnée).
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: actif } = await sb.rpc('est_actif');
  if (!actif) return reponse({ erreur: 'Connexion requise.' }, 403);

  const cleApi = Deno.env.get('ANTHROPIC_API_KEY');
  if (!cleApi) return reponse({ erreur: "La clé API de Claude n'est pas encore réglée (secret ANTHROPIC_API_KEY dans Supabase)." }, 503);

  let seance = '';
  try {
    seance = String((await req.json())?.seance ?? '');
  } catch { /* corps vide */ }
  if (!/^[0-9a-f-]{36}$/i.test(seance)) return reponse({ erreur: 'Épreuve inconnue.' }, 400);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: s } = await admin.from('seances').select('id, serie, epreuve').eq('id', seance).maybeSingle();
  if (!s?.epreuve) return reponse({ erreur: 'Épreuve inconnue.' }, 404);
  const serie = s.serie || s.id;

  // Une seule correction à la fois par série.
  const { data: libre } = await admin.rpc('reserver_correction_ia', { p_serie: serie });
  if (!libre) return reponse({ occupee: true });
  try {
    // Des copies rendues pendant la correction : un 2e (puis 3e) passage les prend.
    const client = new Anthropic({ apiKey: cleApi });
    let corrigees = 0;
    let echecs: string[] = [];
    for (let passage = 0; passage < 3; passage++) {
      const r = await corrigerSerie(admin, client, serie);
      corrigees += r.corrigees;
      echecs = r.echecs;
      if (!r.vues || r.vues === r.echecs.length) break;
    }
    return reponse({ corrigees, echecs });
  } catch (e) {
    console.error('corriger-qroc', String(e));
    return reponse({ erreur: 'Correction impossible pour le moment.' }, 500);
  } finally {
    await admin.rpc('liberer_correction_ia', { p_serie: serie });
  }
});
