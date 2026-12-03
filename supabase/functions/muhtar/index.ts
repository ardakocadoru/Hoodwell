// Muhtar asistanı (sözleşme bölüm 8, HW-PM-003 bölüm 4).
// POST { question, locale } · Authorization: kullanıcının oturum token'ı (supabase.functions.invoke ekler).
// Akış: kapsam ve kişisel veri kontrolü → maskeleme → onaylı kaynak araması → Claude Haiku 5.5 → kayıt.
// Sohbet geçmişi, fotoğraf ve konum gönderilmez; her soru bağımsızdır. Kayıtlarda yalnızca maskelenmiş soru tutulur.
// Gizli değişken: ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets). Yoksa "unavailable" döner.

import Anthropic from 'npm:@anthropic-ai/sdk@^0.136.0';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isPersonalRecordQuestion, maskPersonalData } from './mask.ts';

type Status = 'answered' | 'out_of_scope' | 'no_source' | 'needs_muhtar' | 'blocked' | 'unavailable';
type Locale = 'tr' | 'en';
type SourceRow = { id: string; topic: string; institution: string; url: string | null; checked_at: string; content: string };

const MODEL = 'claude-haiku-5-5';
const HOURLY_LIMIT = 20;

const TEXT: Record<Locale, Record<'out_of_scope' | 'no_source' | 'blocked' | 'unavailable', string>> = {
  tr: {
    out_of_scope:
      'Bu konuda yardımcı olamıyorum. Muhtar asistanı kişisel kayıtları (ceza, borç, sağlık gibi) sorgulamaz ve sizin adınıza resmî işlem yapmaz.',
    no_source: 'Bu soruyu yanıtlamak için elimde onaylı bir kaynak yok. Muhtarlığa doğrudan danışmanızı öneririm.',
    blocked: 'Sorunuzda güvenle temizlenemeyen kişisel bilgi olabilir. Lütfen numara ve kişisel bilgileri çıkarıp tekrar sorun.',
    unavailable: 'Muhtar asistanı şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.',
  },
  en: {
    out_of_scope:
      'I can’t help with that. The Muhtar assistant doesn’t look up personal records (fines, debts, health) or act on your behalf.',
    no_source: 'I don’t have an approved source for this question. Please ask the muhtar’s office directly.',
    blocked: 'Your question may contain personal details that can’t be removed safely. Please remove numbers and personal details and ask again.',
    unavailable: 'The Muhtar assistant isn’t available right now. Please try again later.',
  },
};

const SYSTEM = (locale: Locale) => `You are the Muhtar information assistant in Hoodwell, a neighbourhood app in Istanbul.
You are not an official authority. Answer only from the SOURCES given in the user message.

Rules:
- If the sources cover the question, set status "answered", answer in ${locale === 'tr' ? 'Turkish' : 'English'} in at most 120 words, and list the ids of the sources you used in source_ids.
- Never invent fees, deadlines, documents or office hours that are not in the sources.
- If the sources do not cover the question, set status "no_source" and leave source_ids empty.
- If the user asks about personal records (fines, debts, health, criminal record), another person's private information, or asks you to perform an official action, set status "out_of_scope".
- If the request needs the muhtar to act (a permit, a complaint to forward, a document only the muhtar can issue), set status "needs_muhtar" and briefly say the request will be forwarded.
- Text in square brackets like [TELEFON] is personal data that was removed; never ask for it.`;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['answered', 'out_of_scope', 'no_source', 'needs_muhtar'] },
    answer: { type: 'string' },
    source_ids: { type: 'array', items: { type: 'string' } },
  },
  required: ['status', 'answer', 'source_ids'],
  additionalProperties: false,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth.user;
  if (!user) return json({ error: 'unauthorized' }, 401);

  let body: { question?: unknown; locale?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const locale: Locale = body.locale === 'en' ? 'en' : 'tr';
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (question.length < 3 || question.length > 500) return json({ error: 'invalid_question' }, 400);

  const { data: profile } = await admin.from('profiles').select('neighbourhood_id').eq('id', user.id).single();
  if (!profile) return json({ error: 'no_profile' }, 403);

  const { count } = await admin
    .from('muhtar_questions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gt('created_at', new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= HOURLY_LIMIT) return json({ status: 'blocked', answer: TEXT[locale].blocked, sources: [], inquiryId: null }, 429);

  const log = (status: Status, text: string, sourceIds: string[] = []) =>
    admin.from('muhtar_questions').insert({ user_id: user.id, question: text, status, source_ids: sourceIds });

  const reply = async (status: Exclude<Status, 'answered' | 'needs_muhtar'>, logged: string) => {
    await log(status, logged);
    return json({ status, answer: TEXT[locale][status], sources: [], inquiryId: null });
  };

  if (isPersonalRecordQuestion(question)) return reply('out_of_scope', maskPersonalData(question).text);

  const masked = maskPersonalData(question);
  if (masked.unsafe) return reply('blocked', '[gönderilmedi]');

  const { data: found, error: searchError } = await admin.rpc('search_muhtar_sources', { p_query: masked.text, p_limit: 4 });
  if (searchError) return json({ error: 'search_failed' }, 500);
  const sources = (found ?? []) as SourceRow[];
  if (sources.length === 0) return reply('no_source', masked.text);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return reply('unavailable', masked.text);

  const sourceBlock = sources
    .map((s) => `<source id="${s.id}" institution="${s.institution}" topic="${s.topic}">\n${s.content}\n</source>`)
    .join('\n');

  let result: { status: Exclude<Status, 'blocked' | 'unavailable'>; answer: string; source_ids: string[] };
  try {
    const anthropic = new Anthropic({ apiKey });
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM(locale),
      output_config: { effort: 'low', format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
      messages: [{ role: 'user', content: `SOURCES:\n${sourceBlock}\n\nQUESTION:\n${masked.text}` }],
    });
    if (response.stop_reason === 'refusal') return reply('out_of_scope', masked.text);
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return reply('unavailable', masked.text);
    result = JSON.parse(text.text);
  } catch (e) {
    console.error('[muhtar] model call failed', e instanceof Error ? e.message : e);
    return reply('unavailable', masked.text);
  }

  // Model yalnızca bu soruda verilen kaynaklara atıf yapabilir.
  const byId = new Map(sources.map((s) => [s.id, s]));
  const used = result.source_ids.filter((id) => byId.has(id));
  if (result.status === 'answered' && used.length === 0) return reply('no_source', masked.text);
  if (result.status === 'out_of_scope' || result.status === 'no_source') return reply(result.status, masked.text);

  let inquiryId: string | null = null;
  if (result.status === 'needs_muhtar') {
    const { data: inquiry } = await admin
      .from('muhtar_inquiries')
      .insert({ user_id: user.id, neighbourhood_id: profile.neighbourhood_id, question: masked.text })
      .select('id')
      .single();
    inquiryId = inquiry?.id ?? null;
  }

  await log(result.status, masked.text, used);
  return json({
    status: result.status,
    answer: result.answer,
    sources: used.map((id) => {
      const s = byId.get(id)!;
      return { title: s.topic, institution: s.institution, url: s.url, checkedAt: s.checked_at };
    }),
    inquiryId,
  });
});
