import { supabase } from '../supabase'
import { getGoogleAccessToken } from '../google/token'
import type { ComposerBackstory, ComposerSession } from '../database.types'

async function invokeAssist<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ai-assist', { body })

  if (error) {
    let message = error.message
    const context = (error as { context?: Response }).context
    if (context && typeof context.json === 'function') {
      try {
        const payload = (await context.json()) as { error?: string }
        if (payload.error) message = payload.error
      } catch {
        /* keep message */
      }
    }
    throw new Error(message)
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as { error: string }).error))
  }

  return data as T
}

export async function createComposerSession(input: {
  brandId: string
  driveFileId: string
  driveFileName?: string
}): Promise<ComposerSession> {
  const { data, error } = await supabase
    .from('composer_sessions')
    .insert({
      brand_id: input.brandId,
      drive_file_id: input.driveFileId,
      drive_file_name: input.driveFileName ?? null,
      status: 'open',
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function startOverComposerSession(input: {
  brandId: string
  previous: ComposerSession
}): Promise<ComposerSession> {
  const { data, error } = await supabase
    .from('composer_sessions')
    .insert({
      brand_id: input.brandId,
      drive_file_id: input.previous.drive_file_id,
      drive_file_name: input.previous.drive_file_name,
      interviewer_notes: input.previous.interviewer_notes,
      guesses: input.previous.guesses,
      status: 'open',
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function linkSessionToItem(
  sessionId: string,
  contentItemId: string,
): Promise<void> {
  const { error } = await supabase
    .from('composer_sessions')
    .update({ content_item_id: contentItemId })
    .eq('id', sessionId)
  if (error) throw error
}

export async function attachDriveAsset(input: {
  brandId: string
  contentItemId: string
  driveFileId: string
  name?: string | null
}): Promise<void> {
  const { error } = await supabase.from('content_item_assets').insert({
    brand_id: input.brandId,
    content_item_id: input.contentItemId,
    drive_file_id: input.driveFileId,
    name: input.name ?? null,
    url: `https://drive.google.com/file/d/${input.driveFileId}/view`,
  })
  if (error) throw error
}

export async function interviewSession(input: {
  brandId: string
  sessionId: string
  imageBase64?: string
  mime?: string
  driveFileId?: string
}): Promise<{ guesses: ComposerBackstory; interviewer_notes: string }> {
  return invokeAssist({
    action: 'interview',
    brand_id: input.brandId,
    session_id: input.sessionId,
    image_base64: input.imageBase64,
    mime: input.mime ?? 'image/jpeg',
    drive_file_id: input.driveFileId,
    google_access_token: input.imageBase64 ? undefined : getGoogleAccessToken(),
  })
}

export async function writeCaption(input: {
  brandId: string
  sessionId: string
  backstory: ComposerBackstory
}): Promise<{ caption: string }> {
  return invokeAssist({
    action: 'write',
    brand_id: input.brandId,
    session_id: input.sessionId,
    backstory: input.backstory,
  })
}
