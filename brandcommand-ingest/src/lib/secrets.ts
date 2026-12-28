import type { SupabaseClient } from '@supabase/supabase-js'

export async function readConnectorSecret(
  supabase: SupabaseClient,
  connectorId: string,
): Promise<string> {
  const { data, error } = await supabase.rpc('read_connector_secret', {
    p_connector_id: connectorId,
  })
  if (error) throw error
  if (typeof data !== 'string' || !data.trim()) {
    throw new Error('No secret stored for this connector')
  }
  return data
}
