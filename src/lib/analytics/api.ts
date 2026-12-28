import { supabase } from '../supabase'
import type {
  BrandConnector,
  ConnectorProvider,
  MetricSnapshot,
} from '../database.types'

export async function listConnectors(
  brandId: string,
): Promise<BrandConnector[]> {
  const { data, error } = await supabase
    .from('brand_connectors')
    .select('*')
    .eq('brand_id', brandId)
    .order('provider')

  if (error) throw error
  return data ?? []
}

export async function saveBrandConnector(input: {
  brand_id: string
  provider: ConnectorProvider
  external_account_id?: string
  secret?: string
  display_label?: string
}): Promise<BrandConnector> {
  const { data, error } = await supabase.rpc('save_brand_connector', {
    p_brand_id: input.brand_id,
    p_provider: input.provider,
    p_external_account_id: input.external_account_id ?? undefined,
    p_secret: input.secret ?? undefined,
    p_display_label: input.display_label ?? undefined,
  })

  if (error) throw error
  return data
}

export async function disconnectBrandConnector(input: {
  brand_id: string
  provider: ConnectorProvider
}): Promise<BrandConnector> {
  const { data, error } = await supabase.rpc('disconnect_brand_connector', {
    p_brand_id: input.brand_id,
    p_provider: input.provider,
  })

  if (error) throw error
  return data
}

export async function listMetrics(
  brandId: string,
  limit = 200,
): Promise<MetricSnapshot[]> {
  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('*')
    .eq('brand_id', brandId)
    .order('period_start', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data ?? []
}

export async function listMetricsAllBrands(
  limit = 500,
): Promise<MetricSnapshot[]> {
  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('*')
    .order('period_start', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data ?? []
}

export function rollupByKey(
  metrics: MetricSnapshot[],
): { key: string; provider: string; total: number }[] {
  const map = new Map<string, { key: string; provider: string; total: number }>()
  for (const m of metrics) {
    const id = `${m.provider}:${m.metric_key}`
    const prev = map.get(id) ?? {
      key: m.metric_key,
      provider: m.provider,
      total: 0,
    }
    prev.total += m.value
    map.set(id, prev)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}

export function isTotalRow(m: MetricSnapshot): boolean {
  return m.dimension == null || m.dimension === ''
}

export function metricsInDays(
  metrics: MetricSnapshot[],
  days: number,
): MetricSnapshot[] {
  const cutoff = new Date()
  cutoff.setUTCHours(0, 0, 0, 0)
  cutoff.setUTCDate(cutoff.getUTCDate() - days)
  const since = cutoff.toISOString().slice(0, 10)
  return metrics.filter((m) => m.period_start >= since)
}

export function sumMetric(
  metrics: MetricSnapshot[],
  provider: ConnectorProvider,
  key: string,
  totalsOnly = true,
): number {
  let total = 0
  for (const m of metrics) {
    if (m.provider !== provider || m.metric_key !== key) continue
    if (totalsOnly && !isTotalRow(m)) continue
    total += m.value
  }
  return total
}

export function latestMetric(
  metrics: MetricSnapshot[],
  provider: ConnectorProvider,
  key: string,
): number | null {
  const rows = metrics
    .filter(
      (m) =>
        m.provider === provider && m.metric_key === key && isTotalRow(m),
    )
    .sort((a, b) => b.period_start.localeCompare(a.period_start))
  return rows[0] ? rows[0].value : null
}

export function dimensionRollup(
  metrics: MetricSnapshot[],
  provider: ConnectorProvider,
  key: string,
): { dimension: string; total: number }[] {
  const map = new Map<string, number>()
  for (const m of metrics) {
    if (m.provider !== provider || m.metric_key !== key) continue
    if (isTotalRow(m) || !m.dimension) continue
    map.set(m.dimension, (map.get(m.dimension) ?? 0) + m.value)
  }
  return [...map.entries()]
    .map(([dimension, total]) => ({ dimension, total }))
    .sort((a, b) => b.total - a.total)
}

export function formatMetricValue(value: number): string {
  if (Number.isInteger(value)) return value.toLocaleString()
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 })
}
