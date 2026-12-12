import path from 'node:path';
import { open } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { config } from './config.js';

const MAX_CONTEXT = 7500;
const MAX_FILE_READ = 2 * 1024 * 1024;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function tidy(value) {
  return String(value || '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ').replace(/\s+/g, ' ').trim();
}

function pdfText(buffer) {
  // Read PDF text operators without allocating a second full document buffer.
  // This handles uncompressed text streams; when no text can be recovered the
  // caller still gets useful metadata context.
  let source = buffer.toString('latin1');
  // Common PDFs compress page text streams. Inflate only bounded streams so a
  // small uploaded PDF cannot expand without limit in the 1 GB deployment.
  for (const match of source.matchAll(/\/Filter\s*\/FlateDecode[\s\S]{0,120}?stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      source += `\n${inflateSync(Buffer.from(match[1], 'latin1'), { maxOutputLength: 1024 * 1024 }).toString('latin1')}`;
    } catch { /* Unsupported or oversized stream; continue with remaining text. */ }
    if (source.length > MAX_FILE_READ * 2) break;
  }
  const parts = [];
  for (const match of source.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:.|\n)*?)\]\s*TJ/g)) {
    const text = match[1] ?? match[2];
    parts.push(text.replace(/\\([()\\])/g, '$1').replace(/\\[nrt]/g, ' '));
    if (parts.join(' ').length >= MAX_CONTEXT) break;
  }
  return tidy(parts.join(' ')).slice(0, MAX_CONTEXT);
}

export async function extractResourceContext(resource) {
  const subject = resource.subject?.name || resource.subject?.code || '';
  const tags = Array.isArray(resource.tags) ? resource.tags.join(', ') : '';
  const metadata = [resource.title, subject, tags, resource.cloInfo?.description, resource.description]
    .map(tidy).filter(Boolean).join('\n');
  let extracted = '';
  const storageName = String(resource.storageName || '');
  if (/^[a-f\d-]{20,}\.([a-z0-9]+)$/i.test(storageName)) {
    const extension = path.extname(storageName).toLowerCase();
    if (['.txt', '.pdf'].includes(extension)) {
      let handle;
      try {
        handle = await open(path.join(config.uploadDir, path.basename(storageName)), 'r');
        const buffer = Buffer.alloc(Math.min(MAX_FILE_READ, resource.size || MAX_FILE_READ));
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
        extracted = extension === '.txt'
          ? tidy(new TextDecoder('utf-8', { fatal: false }).decode(buffer.subarray(0, bytesRead))).slice(0, MAX_CONTEXT)
          : pdfText(buffer.subarray(0, bytesRead));
      } catch { /* Metadata remains a safe fallback for missing/unreadable files. */ }
      finally { await handle?.close().catch(() => {}); }
    }
  }
  return [metadata, extracted].filter(Boolean).join('\n\n').slice(0, MAX_CONTEXT);
}

function upstreamError(status, message) {
  const error = new Error(status === 429
    ? 'The AI service is busy right now. Please wait a moment and try again.'
    : message || 'The AI service could not complete this request. Please try again.');
  error.status = status === 429 ? 429 : 502;
  return error;
}

async function requestJson(url, headers, body) {
  let response;
  try {
    response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  } catch { throw upstreamError(502, 'Could not reach the AI service. Please try again shortly.'); }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw upstreamError(response.status, payload.error?.message);
  return payload;
}

async function gemini(prompt) {
  if (!config.geminiApiKey) throw Object.assign(new Error('Gemini key unavailable'), { noKey: true });
  const payload = await requestJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`,
    { 'Content-Type': 'application/json' },
    { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } },
  );
  const text = payload.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
  if (!text) throw upstreamError(502);
  try { return JSON.parse(text); } catch { throw upstreamError(502, 'The AI returned an unreadable result. Please try again.'); }
}

async function groq(messages, json = false) {
  if (!config.groqApiKey) throw Object.assign(new Error('Groq key unavailable'), { noKey: true });
  const payload = await requestJson('https://api.groq.com/openai/v1/chat/completions',
    { Authorization: `Bearer ${config.groqApiKey}`, 'Content-Type': 'application/json' },
    { model: 'llama-3.3-70b-versatile', messages, temperature: 0.3, ...(json ? { response_format: { type: 'json_object' } } : {}) });
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw upstreamError(502);
  if (!json) return content;
  try { return JSON.parse(content); } catch { throw upstreamError(502, 'The AI returned an unreadable result. Please try again.'); }
}

export async function generateStructured(prompt) {
  if (config.geminiApiKey) return gemini(prompt);
  if (config.groqApiKey) return groq([{ role: 'system', content: 'Return only valid JSON matching the requested structure.' }, { role: 'user', content: prompt }], true);
  throw Object.assign(new Error('AI study features are unavailable until an administrator configures a Gemini or Groq API key.'), { status: 503 });
}

export async function askTutor(context, message, history) {
  const system = `You are ExamPrep's study tutor. Answer using the current resource context. If it does not contain the answer, say so clearly and offer a general explanation labeled as such. Be concise and helpful.\n\nResource context:\n${context}`;
  const prior = history.slice(-8).map(item => ({ role: item.role, content: item.content }));
  if (config.groqApiKey) return groq([{ role: 'system', content: system }, ...prior, { role: 'user', content: message }]);
  if (config.geminiApiKey) {
    const contents = [...prior, { role: 'user', content: message }].map(item => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: [{ text: item.content }] }));
    const payload = await requestJson(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`,
      { 'Content-Type': 'application/json' }, { systemInstruction: { parts: [{ text: system }] }, contents });
    const answer = payload.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('');
    if (answer) return answer;
    throw upstreamError(502);
  }
  throw Object.assign(new Error('AI study features are unavailable until an administrator configures a Gemini or Groq API key.'), { status: 503 });
}
