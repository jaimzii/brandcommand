import type { ConnectorAdapter, MetricRow } from './types.js'
import { inclusiveEnd, metricRow } from './types.js'
import { asArray, asNumber, asRecord, readJson } from '../lib/http.js'

const TOTAL_KEYS = [
  'impressions',
  'engagement',
  'reach',
  'followers',
  'likes',
  'comments',
  'shares',
  'clicks',
] as const

function pullTotals(obj: Record<string, unknown>): { key: string; value: number }[] {
  const metrics = asRecord(obj.metrics) ?? obj
  const out: { key: string; value: number }[] = []
  for (const key of TOTAL_KEYS) {
    const value = asNumber(metrics[key])
    if (value !== null) out.push({ key, value })
  }
  return out
}

function platformOf(obj: Record<string, unknown>): string {
  const raw =
    obj.platform ?? obj.network ?? obj.provider ?? obj.name ?? obj.account
  return String(raw ?? 'unknown')
}

export const omnisocials: ConnectorAdapter = {
  provider: 'omnisocials',
  async fetchMetrics(input) {
    const start = input.range.start
    const endInclusive = inclusiveEnd(input.range)
    const headers = {
      Authorization: `Bearer ${input.credentials}`,
      Accept: 'application/json',
    }
    const rows: MetricRow[] = []

    const overviewRes = await fetch(
      `https://api.omnisocials.com/v1/analytics/overview?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(endInclusive)}`,
      { headers },
    )
    const overviewBody = asRecord(
      await readJson(overviewRes, 'OmniSocials overview'),
    )
    const overviewData =
      asRecord(overviewBody?.data) ?? overviewBody ?? {}
    const totalsSource =
      asRecord(overviewData.totals) ?? overviewData
    for (const { key, value } of pullTotals(totalsSource)) {
      rows.push(metricRow(input, 'omnisocials', key, value))
    }

    const accountsRes = await fetch(
      `https://api.omnisocials.com/v1/analytics/accounts?date=${encodeURIComponent(start)}`,
      { headers },
    )
    const accountsBody = asRecord(
      await readJson(accountsRes, 'OmniSocials accounts'),
    )
    const data = accountsBody?.data
    const dataRecord = asRecord(data)
    const accounts = asArray(
      Array.isArray(data)
        ? data
        : (dataRecord?.accounts ?? dataRecord?.items ?? data),
    )
    for (const item of accounts) {
      const rec = asRecord(item)
      if (!rec) continue
      const platform = platformOf(rec).slice(0, 80)
      for (const { key, value } of pullTotals(rec)) {
        rows.push(metricRow(input, 'omnisocials', key, value, platform))
      }
    }

    return rows
  },
}
