// Supabase Edge Function: ai-assist
// Actions: suggest | improve | critique | interview | write
// suggest/improve/critique stay heuristic without a key.
// interview/write require XAI_API_KEY (fail closed — no fake captions).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

const INTERVIEWER_PROMPT = `You see one photo for a social post. Do not write a caption. Do not ask for CTA, hashtags, tone, or audience. Return JSON only: { "interviewer_notes": "1-3 sentences of what is visible", "guesses": { "who": "", "where": "", "what_happened": "" } }. Guesses are short. If unsure, leave the string empty — do not invent names.`

const COPYWRITER_PROMPT = `Write one social caption from interviewer_notes + backstory + optional voice. Rules: do not restate what the photo already shows; use the backstory (who/where/what happened) as the thing the viewer cannot see; match voice tone / dos / donts / examples when present; if voice is empty, write plainly and short; no hashtag soup; no "Excited to announce"; first line must work as the IG truncated preview; hard cap ~150 words, prefer under 80. Return { "caption": "..." } only.`

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function parseModelJson(raw: string): Record<string, unknown> {
  let text = raw.trim()
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) text = fence[1].trim()
  const parsed = JSON.parse(text) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Model did not return JSON')
  }
  return parsed as Record<string, unknown>
}

async function grokChat(
  messages: unknown[],
  withReasoning = true,
): Promise<string> {
  const key = Deno.env.get('XAI_API_KEY')
  if (!key) {
    throw Object.assign(
      new Error(
        'XAI_API_KEY is not set on ai-assist. Add it in Supabase Edge Function secrets.',
      ),
      { status: 503 },
    )
  }

  const payload: Record<string, unknown> = {
    model: 'grok-4.6',
    messages,
    response_format: { type: 'json_object' },
  }
  if (withReasoning) payload.reasoning_effort = 'low'

  const res = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (res.status === 400 && withReasoning) {
    return grokChat(messages, false)
  }

  if (!res.ok) {
    const errText = await res.text()
    throw Object.assign(
      new Error(`xAI request failed (${res.status}): ${errText.slice(0, 280)}`),
      { status: 502 },
    )
  }

  const data = await res.json()
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('xAI returned an empty caption')
  }
  return content
}

async function fetchDriveBytes(
  fileId: string,
  googleToken: string,
): Promise<{ bytes: Uint8Array; mime: string }> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${googleToken}` } },
  )
  if (!res.ok) {
    throw Object.assign(
      new Error(`Drive download failed (${res.status})`),
      { status: res.status === 401 || res.status === 403 ? 401 : 400 },
    )
  }
  const mime = res.headers.get('content-type')?.split(';')[0]?.trim() ?? 'image/jpeg'
  const buf = new Uint8Array(await res.arrayBuffer())
  if (buf.byteLength > 20 * 1024 * 1024) {
    throw new Error('Drive file is over 20MB')
  }
  return { bytes: buf, mime }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return json({ error: 'Unauthorized' }, 401)

  const payload = await req.json()
  const action = payload.action as string
  const brandId = payload.brand_id as string

  const { data: voice } = await supabase
    .from('brand_voice_profiles')
    .select('*')
    .eq('brand_id', brandId)
    .maybeSingle()

  try {
    if (action === 'suggest') {
      const suggestions = [
        {
          title: 'Weekly insight for your audience',
          body: `Write in a ${voice?.tone ?? 'clear'} voice for ${voice?.audience ?? 'customers'}.`,
          rationale: 'Voice-profile grounded stub; wire OPENAI_API_KEY for live LLM.',
        },
        {
          title: 'Repurpose a win into a short post',
          body: 'Lead with the outcome, then one proof point, then a soft CTA.',
          rationale: 'Social proof pattern.',
        },
      ]

      const { data, error } = await supabase
        .from('ai_suggestions')
        .insert(
          suggestions.map((s) => ({
            brand_id: brandId,
            title: s.title,
            body: s.body,
            rationale: s.rationale,
            status: 'pending',
          })),
        )
        .select()

      if (error) return json({ error: error.message }, 400)
      return json({ suggestions: data })
    }

    if (action === 'improve') {
      const body = String(payload.body ?? '')
      const instruction = String(payload.instruction ?? 'Tighten')
      const improved = `${body.trim()}\n\n[${instruction} — AI assist]`
      return json({ body: improved })
    }

    if (action === 'critique') {
      const critique = [
        'Hook: open with a concrete claim or tension.',
        `Voice: align with tone "${voice?.tone ?? 'unset'}".`,
        'CTA: one clear next step.',
        'Advisory only — operator must set Ready.',
      ].join('\n')
      return json({ critique })
    }

    if (action === 'interview') {
      const sessionId = payload.session_id as string
      if (!brandId || !sessionId) return json({ error: 'Missing session' }, 400)

      const { data: session, error: sessionError } = await supabase
        .from('composer_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle()

      if (sessionError) return json({ error: sessionError.message }, 400)
      if (!session || session.brand_id !== brandId) {
        return json({ error: 'Session not found' }, 404)
      }

      let rawBase64 = typeof payload.image_base64 === 'string' ? payload.image_base64 : ''
      let mime = typeof payload.mime === 'string' ? payload.mime : 'image/jpeg'
      if (!rawBase64 && typeof payload.google_access_token === 'string') {
        const fileId = (payload.drive_file_id as string) || session.drive_file_id
        const fetched = await fetchDriveBytes(fileId, payload.google_access_token)
        rawBase64 = bytesToBase64(fetched.bytes)
        mime = fetched.mime === 'image/png' ? 'image/png' : 'image/jpeg'
      }
      if (!rawBase64) return json({ error: 'Missing image' }, 400)

      const content = await grokChat([
        { role: 'system', content: INTERVIEWER_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Fill guesses.' },
            {
              type: 'image_url',
              image_url: { url: `data:${mime};base64,${rawBase64}`, detail: 'low' },
            },
          ],
        },
      ])

      const parsed = parseModelJson(content)
      const guessesRaw = (parsed.guesses ?? {}) as Record<string, unknown>
      const guesses = {
        who: String(guessesRaw.who ?? ''),
        where: String(guessesRaw.where ?? ''),
        what_happened: String(guessesRaw.what_happened ?? ''),
      }
      const interviewer_notes = String(parsed.interviewer_notes ?? '')

      const { error: updateError } = await supabase
        .from('composer_sessions')
        .update({ interviewer_notes, guesses })
        .eq('id', sessionId)
      if (updateError) return json({ error: updateError.message }, 400)

      return json({ guesses, interviewer_notes })
    }

    if (action === 'write') {
      const sessionId = payload.session_id as string
      const backstoryIn = (payload.backstory ?? {}) as Record<string, unknown>
      const backstory = {
        who: String(backstoryIn.who ?? '').trim(),
        where: String(backstoryIn.where ?? '').trim(),
        what_happened: String(backstoryIn.what_happened ?? '').trim(),
      }
      if (!brandId || !sessionId) return json({ error: 'Missing session' }, 400)
      if (!backstory.what_happened) {
        return json({ error: 'what_happened is required' }, 400)
      }

      const { data: session, error: sessionError } = await supabase
        .from('composer_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle()

      if (sessionError) return json({ error: sessionError.message }, 400)
      if (!session || session.brand_id !== brandId) {
        return json({ error: 'Session not found' }, 404)
      }

      const { error: saveStoryError } = await supabase
        .from('composer_sessions')
        .update({ backstory })
        .eq('id', sessionId)
      if (saveStoryError) return json({ error: saveStoryError.message }, 400)

      const voiceFields = {
        tone: voice?.tone ?? '',
        audience: voice?.audience ?? '',
        dos: voice?.dos ?? '',
        donts: voice?.donts ?? '',
        examples: voice?.examples ?? '',
      }

      const content = await grokChat([
        { role: 'system', content: COPYWRITER_PROMPT },
        {
          role: 'user',
          content: JSON.stringify({
            interviewer_notes: session.interviewer_notes ?? '',
            backstory,
            voice: voiceFields,
          }),
        },
      ])

      const parsed = parseModelJson(content)
      const caption = String(parsed.caption ?? '').trim()
      if (!caption) return json({ error: 'Model did not return a caption' }, 400)

      const { error: completeError } = await supabase
        .from('composer_sessions')
        .update({ caption_draft: caption, status: 'complete' })
        .eq('id', sessionId)
      if (completeError) return json({ error: completeError.message }, 400)

      return json({ caption })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    const status = (err as { status?: number }).status ?? 500
    const message = err instanceof Error ? err.message : 'AI assist failed'
    return json({ error: message }, status)
  }
})
