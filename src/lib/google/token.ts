import type { Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from '../supabase'

/** In-memory Google provider_token. Not React state, not localStorage. */
let googleAccessToken: string | null = null
let watching = false

export function getGoogleAccessToken(): string | null {
  return googleAccessToken
}

export function captureGoogleToken(session: Session | null): void {
  const next = session?.provider_token
  if (next) googleAccessToken = next
}

export function startGoogleTokenCapture(): void {
  if (watching || !isSupabaseConfigured()) return
  watching = true

  void supabase.auth.getSession().then(({ data }) => {
    captureGoogleToken(data.session)
  })

  supabase.auth.onAuthStateChange((_event, session) => {
    captureGoogleToken(session)
  })
}

const DRIVE_SCOPES =
  'openid email profile https://www.googleapis.com/auth/drive.readonly'

/** Link Google (Drive readonly) to the already-signed-in user. Do not use on Login. */
export async function connectGoogleDrive(): Promise<void> {
  const { error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      scopes: DRIVE_SCOPES,
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  })
  if (error) throw error
}
