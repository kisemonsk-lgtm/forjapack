/**
 * Integração com IA para montar o plano do pack e o conteúdo criado do zero.
 *
 * Provedores:
 *  - anthropic  (Claude, padrão) — usa o SDK oficial @anthropic-ai/sdk (vendor/anthropic-sdk.min.js),
 *                com saída estruturada (JSON Schema) para o plano vir sempre no formato certo.
 *  - openai     — API da OpenAI (chat completions).
 *  - gemini     — API do Google Gemini.
 *  - compatible — qualquer API compatível com OpenAI (OpenRouter, Groq, servidor local…).
 *
 * A chave fica só no navegador do usuário (localStorage) e é enviada direto ao provedor.
 */
import { getSettings } from '../state/storage.js';
import { fetchWithRetry } from './http.js';

export const PROVIDERS = {
  anthropic: {
    label: 'Anthropic (Claude)',
    defaultModel: 'claude-opus-5-5',
    models: [
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (recomendado)' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (mais rápido e barato)' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (o mais barato)' },
      { id: 'claude-fable-5-2', label: 'Claude Fable 5.2 (o mais capaz, mais caro)' },
    ],
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyHint: 'Começa com sk-ant-',
  },
  openai: { label: 'OpenAI', defaultModel: '', models: [], keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'Começa com sk-' },
  gemini: { label: 'Google Gemini', defaultModel: '', models: [], keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'Chave do Google AI Studio' },
  compatible: { label: 'Compatível com OpenAI (OpenRouter, Groq, local…)', defaultModel: '', models: [], keyUrl: '', keyHint: 'Chave do serviço escolhido' },
};

/** Modelos que aceitam o "fallback" automático do servidor quando a resposta é recusada. */
const FALLBACK_MODELS = /^claude-(opus-5|opus-5-5|sonnet-5-5|fable-5)/;

export function isAiConfigured() {
  const s = getSettings();
  return s.aiProvider !== 'none' && Boolean(s.aiKey.trim()) && (s.aiProvider !== 'compatible' || Boolean(s.aiBaseUrl.trim()));
}

export function currentModel() {
  const s = getSettings();
  return s.aiModel.trim() || PROVIDERS[s.aiProvider]?.defaultModel || '';
}

export function aiLabel() {
  const s = getSettings();
  return `${PROVIDERS[s.aiProvider]?.label || 'IA'}${currentModel() ? ` · ${currentModel()}` : ''}`;
}

export class AiError extends Error {}

/** Extrai o objeto JSON de um texto (tolera ```json ... ``` e texto antes/depois). */
export function extractJson(text) {
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch { /* tenta extrair */ }
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch { /* segue */ } }
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(t.slice(start, end + 1)); } catch { /* segue */ }
  }
  throw new AiError('A IA respondeu, mas não em JSON válido. Tente gerar de novo.');
}

/**
 * Pede à IA uma resposta em JSON.
 * @param {{system:string, prompt:string, schema:object, onProgress?:(chars:number)=>void, signal?:AbortSignal, maxTokens?:number}} o
 */
export async function generateJson(o) {
  const s = getSettings();
  if (!isAiConfigured()) throw new AiError('Configure a chave da IA nas Configurações.');
  switch (s.aiProvider) {
    case 'anthropic': return anthropicJson(o, s);
    case 'openai': return openaiJson(o, s, 'https://api.openai.com/v1');
    case 'compatible': return openaiJson(o, s, s.aiBaseUrl.trim().replace(/\/+$/, ''));
    case 'gemini': return geminiJson(o, s);
    default: throw new AiError('Provedor de IA desconhecido.');
  }
}

/* ------------------------------------------------------------------ */
/* Anthropic (SDK oficial)                                             */
/* ------------------------------------------------------------------ */

let anthropicModule = null;
async function loadAnthropic() {
  if (!anthropicModule) anthropicModule = await import('../../vendor/anthropic-sdk.min.js');
  return anthropicModule.default;
}

function anthropicErrorMessage(Anthropic, err) {
  if (err instanceof Anthropic.AuthenticationError) return 'Chave da Anthropic inválida. Confira nas Configurações.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'A chave não tem permissão para usar este modelo.';
  if (err instanceof Anthropic.NotFoundError) return 'Modelo não encontrado. Escolha outro nas Configurações.';
  if (err instanceof Anthropic.RateLimitError) return 'Limite de uso da IA atingido. Espere um pouco e tente de novo.';
  if (err instanceof Anthropic.BadRequestError) return `A IA recusou o pedido: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return 'Sem conexão com a API da Anthropic. Verifique a internet.';
  if (err instanceof Anthropic.APIError) return `Erro da API da Anthropic (${err.status ?? '?'}): ${err.message}`;
  return err?.message || String(err);
}

async function anthropicJson({ system, prompt, schema, onProgress, signal, maxTokens = 32000 }, s) {
  const Anthropic = await loadAnthropic();
  const client = new Anthropic({ apiKey: s.aiKey.trim(), dangerouslyAllowBrowser: true });
  const model = currentModel();
  const params = {
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: prompt }],
    output_config: { effort: s.aiEffort || 'medium', format: { type: 'json_schema', schema } },
  };
  if (FALLBACK_MODELS.test(model)) {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }
  let message;
  try {
    const stream = client.beta.messages.stream(params, { signal });
    let chars = 0;
    stream.on('text', (delta) => {
      chars += delta.length;
      onProgress?.(chars);
    });
    message = await stream.finalMessage();
  } catch (err) {
    if (signal?.aborted) throw new AiError('Geração cancelada.');
    throw new AiError(anthropicErrorMessage(Anthropic, err));
  }
  if (message.stop_reason === 'refusal') {
    throw new AiError('A IA não quis responder a este pedido. Tente reescrever a descrição.');
  }
  if (message.stop_reason === 'max_tokens') {
    throw new AiError('A resposta da IA ficou grande demais e foi cortada. Peça um pack menor ou tente de novo.');
  }
  const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return extractJson(text);
}

/* ------------------------------------------------------------------ */
/* OpenAI e compatíveis                                                */
/* ------------------------------------------------------------------ */

async function openaiJson({ system, prompt, schema, signal, onProgress }, s, baseUrl) {
  const model = s.aiModel.trim();
  if (!model) throw new AiError('Informe o nome do modelo nas Configurações (use "Carregar modelos").');
  const messages = [
    { role: 'system', content: `${system}\n\nResponda somente com um objeto JSON válido.` },
    { role: 'user', content: prompt },
  ];
  const attempts = [
    { type: 'json_schema', json_schema: { name: 'forjapack_plan', schema, strict: true } },
    { type: 'json_object' },
    null,
  ];
  let lastErr;
  for (const responseFormat of attempts) {
    const body = { model, messages };
    if (responseFormat) body.response_format = responseFormat;
    onProgress?.(0);
    try {
      const res = await fetchWithRetry(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.aiKey.trim()}` },
        body: JSON.stringify(body),
        timeout: 180000,
        retries: 1,
        signal,
      });
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content || '';
      onProgress?.(text.length);
      return extractJson(text);
    } catch (err) {
      lastErr = err;
      if (err.status === 401) throw new AiError('Chave da IA inválida. Confira nas Configurações.');
      if (err.status === 400) continue; // formato de resposta não suportado: tenta o próximo
      throw new AiError(err.message || String(err));
    }
  }
  throw new AiError(lastErr?.message || 'Falha ao chamar a IA.');
}

/* ------------------------------------------------------------------ */
/* Google Gemini                                                       */
/* ------------------------------------------------------------------ */

async function geminiJson({ system, prompt, signal, onProgress }, s) {
  const model = s.aiModel.trim();
  if (!model) throw new AiError('Informe o nome do modelo do Gemini nas Configurações (use "Carregar modelos").');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`;
  try {
    const res = await fetchWithRetry(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.aiKey.trim() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
      timeout: 180000,
      retries: 1,
      signal,
    });
    const data = await res.json();
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    onProgress?.(text.length);
    return extractJson(text);
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err.status === 400 || err.status === 403) throw new AiError('O Gemini recusou a chave ou o modelo. Confira nas Configurações.');
    throw new AiError(err.message || String(err));
  }
}

/* ------------------------------------------------------------------ */
/* Utilidades para a página de Configurações                           */
/* ------------------------------------------------------------------ */

/** Lista os modelos disponíveis para a chave informada. */
export async function listModels(settings = getSettings()) {
  const key = settings.aiKey.trim();
  if (!key) throw new AiError('Coloque a chave primeiro.');
  if (settings.aiProvider === 'anthropic') {
    const Anthropic = await loadAnthropic();
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    try {
      const ids = [];
      for await (const m of client.models.list({ limit: 100 })) ids.push(m.id);
      return ids;
    } catch (err) {
      throw new AiError(anthropicErrorMessage(Anthropic, err));
    }
  }
  if (settings.aiProvider === 'gemini') {
    const res = await fetchWithRetry('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, retries: 0 });
    const data = await res.json();
    return (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
  }
  const baseUrl = settings.aiProvider === 'openai' ? 'https://api.openai.com/v1' : settings.aiBaseUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) throw new AiError('Informe a URL base da API.');
  const res = await fetchWithRetry(`${baseUrl}/models`, { headers: { Authorization: `Bearer ${key}` }, retries: 0 });
  const data = await res.json();
  return (data.data || []).map((m) => m.id).sort();
}

/** Teste rápido de conexão: pede um JSON mínimo. */
export async function testConnection() {
  const out = await generateJson({
    system: 'Você testa conexões. Responda apenas com o JSON pedido.',
    prompt: 'Responda {"ok": true, "mensagem": "<uma saudação curta em português>"}',
    schema: {
      type: 'object',
      properties: { ok: { type: 'boolean' }, mensagem: { type: 'string' } },
      required: ['ok', 'mensagem'],
      additionalProperties: false,
    },
    maxTokens: 2000,
  });
  return out;
}
