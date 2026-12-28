import type { ConnectorAdapter, MetricRow } from './types.js'
import { metricRow } from './types.js'
import { asArray, asNumber, asRecord, readJson } from '../lib/http.js'

function posthogHost(): string {
  const raw = process.env.POSTHOG_HOST?.trim() || 'https://us.posthog.com'
  return raw.replace(/\/$/, '')
}

async function hogql(
  host: string,
  projectId: string,
  apiKey: string,
  query: string,
): Promise<{ columns: string[]; rows: unknown[][] }> {
  const res = await fetch(`${host}/api/projects/${projectId}/query/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: { kind: 'HogQLQuery', query },
    }),
  })
  const body = asRecord(await readJson(res, 'PostHog query'))
  const columns = asArray(body?.columns).map((c) => String(c))
  const rows = asArray(body?.results) as unknown[][]
  return { columns, rows }
}

function col(columns: string[], name: string): number {
  return columns.indexOf(name)
}

export const posthog: ConnectorAdapter = {
  provider: 'posthog',
  async fetchMetrics(input) {
    const projectId = input.externalAccountId?.trim()
    if (!projectId) {
      throw new Error('PostHog connector needs external_account_id (project ID)')
    }

    const host = posthogHost()
    const start = input.range.start
    const end = input.range.end
    const rows: MetricRow[] = []

    const totals = await hogql(
      host,
      projectId,
      input.credentials,
      `SELECT count() AS pageviews, count(DISTINCT person_id) AS users
       FROM events
       WHERE event = '$pageview'
         AND timestamp >= toDateTime('${start} 00:00:00')
         AND timestamp < toDateTime('${end} 00:00:00')`,
    )
    const first = totals.rows[0] ?? []
    const pageviews = asNumber(first[col(totals.columns, 'pageviews')] ?? first[0]) ?? 0
    const users = asNumber(first[col(totals.columns, 'users')] ?? first[1]) ?? 0
    rows.push(metricRow(input, 'posthog', 'pageviews', pageviews))
    rows.push(metricRow(input, 'posthog', 'users', users))

    const paths = await hogql(
      host,
      projectId,
      input.credentials,
      `SELECT
         coalesce(nullIf(toString(properties.$pathname), ''), toString(properties.$current_url)) AS path,
         count() AS pageviews
       FROM events
       WHERE event = '$pageview'
         AND timestamp >= toDateTime('${start} 00:00:00')
         AND timestamp < toDateTime('${end} 00:00:00')
       GROUP BY path
       ORDER BY pageviews DESC
       LIMIT 10`,
    )
    const pathIdx = col(paths.columns, 'path')
    const viewsIdx = col(paths.columns, 'pageviews')
    for (const row of paths.rows) {
      const path = String(row[pathIdx >= 0 ? pathIdx : 0] ?? '').trim()
      const value = asNumber(row[viewsIdx >= 0 ? viewsIdx : 1])
      if (!path || value === null) continue
      rows.push(metricRow(input, 'posthog', 'pageviews', value, path.slice(0, 240)))
    }

    return rows
  },
}
