// Fonction Supabase « corriger-qroc » : Claude propose la correction des
// réponses de QROC que la correction automatique ne reconnaît pas.
//
// Appelée depuis le back-office (écran « Correction des QROC ») par un membre
// de l'équipe. Elle ne modifie RIEN dans la base : elle renvoie des
// propositions (juste / acceptable / fausse + raison) que l'équipe valide.
//
// Mise en place (une fois) :
//   1. Créer une clé API sur https://platform.claude.com (compte payant).
//   2. Supabase > Edge Functions > Secrets : ANTHROPIC_API_KEY = la clé.
//   3. Déployer : supabase functions deploy corriger-qroc
//      (ou copier ce fichier dans Supabase > Edge Functions > Deploy a new function).
//
// Entrée  : { questions: [{ id, contexte, enonce, acceptees, partielles, refusees, commentaire, reponses: [texte] }] }
// Sortie  : { propositions: { [id]: [{ reponse, decision, raison }] }, jetons: { entree, sortie } }

import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODELE = 'claude-opus-5-5';
const MAX_QUESTIONS = 60;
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reponse({ erreur: 'Méthode non permise.' }, 405);

  // Seule l'équipe (admin, enseignant) peut demander une correction.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: equipe, error } = await sb.rpc('est_equipe');
  if (error || !equipe) return reponse({ erreur: "Réservé à l'équipe." }, 403);

  const cleApi = Deno.env.get('ANTHROPIC_API_KEY');
  if (!cleApi) return reponse({ erreur: "La clé API de Claude n'est pas encore réglée (secret ANTHROPIC_API_KEY dans Supabase)." }, 503);

  let questions: Question[];
  try {
    questions = ((await req.json())?.questions ?? []) as Question[];
  } catch {
    return reponse({ erreur: 'Demande illisible.' }, 400);
  }
  questions = questions
    .filter((q) => q && typeof q.id === 'string' && typeof q.enonce === 'string' && Array.isArray(q.reponses) && q.reponses.length)
    .slice(0, MAX_QUESTIONS)
    .map((q) => ({ ...q, reponses: q.reponses.map(String).slice(0, MAX_REPONSES) }));
  if (!questions.length) return reponse({ propositions: {}, jetons: { entree: 0, sortie: 0 } });

  const client = new Anthropic({ apiKey: cleApi });
  const jetons = { entree: 0, sortie: 0 };
  const propositions: Record<string, unknown[]> = {};
  const echecs: string[] = [];

  const corriger = async (q: Question) => {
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
      jetons.entree += r.usage?.input_tokens ?? 0;
      jetons.sortie += r.usage?.output_tokens ?? 0;
      if (r.stop_reason === 'refusal' || r.stop_reason === 'max_tokens') throw new Error(r.stop_reason);
      const texte = r.content.filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
      propositions[q.id] = JSON.parse(texte).verdicts ?? [];
    } catch (e) {
      console.error('corriger-qroc', q.id, e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : String(e));
      echecs.push(q.id);
    }
  };

  // 4 questions à la fois, pour rester sous les limites de débit.
  for (let i = 0; i < questions.length; i += 4) await Promise.all(questions.slice(i, i + 4).map(corriger));

  return reponse({ propositions, jetons, echecs });
});
