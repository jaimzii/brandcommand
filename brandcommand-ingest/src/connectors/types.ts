export type ConnectorProvider = 'posthog' | 'gsc' | 'omnisocials' | 'meta'

export type MetricRow = {
  brand_id: string
  provider: ConnectorProvider
  metric_key: string
  dimension: string | null
  value: number
  period_start: string
  period_end: string
}

export type DateRange = {
  /** Inclusive YYYY-MM-DD */
  start: string
  /** Exclusive YYYY-MM-DD */
  end: string
}

export type FetchMetricsInput = {
  brandId: string
  externalAccountId: string | null
  credentials: string
  range: DateRange
}

export type ConnectorAdapter = {
  provider: ConnectorProvider
  fetchMetrics: (input: FetchMetricsInput) => Promise<MetricRow[]>
}

export function inclusiveEnd(range: DateRange): string {
  if (range.end <= range.start) return range.start
  const d = new Date(`${range.end}T00:00:00.000Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

export function metricRow(
  input: FetchMetricsInput,
  provider: ConnectorProvider,
  metricKey: string,
  value: number,
  dimension: string | null = '',
): MetricRow {
  return {
    brand_id: input.brandId,
    provider,
    metric_key: metricKey,
    dimension,
    value,
    period_start: input.range.start,
    period_end: input.range.end,
  }
}
