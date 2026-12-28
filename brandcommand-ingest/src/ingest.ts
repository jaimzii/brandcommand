import { createClient } from '@supabase/supabase-js'
import { gsc } from './connectors/gsc.js'
import { omnisocials } from './connectors/omnisocials.js'
import { posthog } from './connectors/posthog.js'
import type {
  ConnectorAdapter,
  ConnectorProvider,
  MetricRow,
} from './connectors/types.js'
import { loadDotEnv } from './lib/env.js'
import { readConnectorSecret } from './lib/secrets.js'

loadDotEnv()

const adapters: Partial<Record<ConnectorProvider, ConnectorAdapter>> = {
  posthog,
  gsc,
  omnisocials,
}

function yesterdayRange() {
  const end = new Date()
  end.setUTCHours(0, 0, 0, 0)
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - 1)
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  }
}

async function main() {
  const url = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required')
  }

  const supabase = createClient(url, serviceKey)
  const range = yesterdayRange()

  const { data: connectors, error } = await supabase
    .from('brand_connectors')
    .select('*')
    .eq('status', 'active')

  if (error) throw error

  const rows: MetricRow[] = []
  for (const c of connectors ?? []) {
    const provider = c.provider as ConnectorProvider
    const adapter = adapters[provider]
    if (!adapter) {
      console.log(`Skipping ${provider} — no ingest adapter`)
      continue
    }
    if (!c.vault_secret_id) {
      console.error(`${provider} ${c.brand_id} failed: no Vault secret`)
      const { error: statusError } = await supabase
        .from('brand_connectors')
        .update({ status: 'error', last_error: 'No Vault secret for this connector' })
        .eq('id', c.id)
      if (statusError) {
        console.error(`Failed to mark ${provider} error:`, statusError.message)
      }
      continue
    }
    try {
      const credentials = await readConnectorSecret(supabase, c.id as string)
      const metrics = await adapter.fetchMetrics({
        brandId: c.brand_id as string,
        externalAccountId: (c.external_account_id as string | null) ?? null,
        credentials,
        range,
      })
      rows.push(...metrics)
      const { error: statusError } = await supabase
        .from('brand_connectors')
        .update({
          status: 'active',
          last_error: null,
          last_synced_at: new Date().toISOString(),
        })
        .eq('id', c.id)
      if (statusError) {
        console.error(`Failed to keep ${provider} active:`, statusError.message)
      }
      console.log(`${provider} ${c.brand_id}: ${metrics.length} rows`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      console.error(`${provider} ${c.brand_id} failed:`, message)
      const { error: statusError } = await supabase
        .from('brand_connectors')
        .update({ status: 'error', last_error: message })
        .eq('id', c.id)
      if (statusError) {
        console.error(`Failed to mark ${provider} error:`, statusError.message)
      }
    }
  }

  if (rows.length === 0) {
    console.log('No metrics to upsert')
    return
  }

  const { error: upsertError } = await supabase.from('metric_snapshots').upsert(rows, {
    onConflict:
      'brand_id,provider,metric_key,dimension,period_start,period_end',
  })

  if (upsertError) throw upsertError
  console.log(`Upserted ${rows.length} metric snapshots`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
