import { readFileSync } from 'node:fs'
import { JWT } from 'google-auth-library'
import type { ConnectorAdapter, MetricRow } from './types.js'
import { inclusiveEnd, metricRow } from './types.js'
import { asArray, asNumber, asRecord, readJson } from '../lib/http.js'

type ServiceAccount = {
  client_email: string
  private_key: string
}

function parseServiceAccount(raw: string): ServiceAccount {
  const trimmed = raw.trim()
  const json = trimmed.startsWith('{')
    ? trimmed
    : readFileSync(trimmed, 'utf8')
  const parsed = asRecord(JSON.parse(json) as unknown)
  const email = parsed?.client_email
  const key = parsed?.private_key
  if (typeof email !== 'string' || typeof key !== 'string') {
    throw new Error('Service account JSON must include client_email and private_key')
  }
  return { client_email: email, private_key: key }
}

type GscRow = {
  keys?: string[]
  clicks?: number
  impressions?: number
  position?: number
}

async function querySearchAnalytics(
  token: string,
  siteUrl: string,
  startDate: string,
  endDate: string,
  dimensions: string[],
): Promise<GscRow[]> {
  const encoded = encodeURIComponent(siteUrl)
  const res = await fetch(
    `https://searchconsole.googleapis.com/webmasters/v3/sites/${encoded}/searchAnalytics/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        startDate,
        endDate,
        dimensions,
        rowLimit: dimensions.length > 0 ? 10 : 1,
      }),
    },
  )
  const body = asRecord(await readJson(res, 'GSC searchAnalytics'))
  return asArray(body?.rows) as GscRow[]
}

export const gsc: ConnectorAdapter = {
  provider: 'gsc',
  async fetchMetrics(input) {
    const siteUrl = input.externalAccountId?.trim()
    if (!siteUrl) {
      throw new Error(
        'GSC connector needs external_account_id (property URL, e.g. sc-domain:example.com)',
      )
    }

    const sa = parseServiceAccount(input.credentials)
    const client = new JWT({
      email: sa.client_email,
      key: sa.private_key,
      scopes: ['https://www.googleapis.com/auth/webmasters.readonly'],
    })
    const tokenRes = await client.getAccessToken()
    const token = tokenRes.token
    if (!token) throw new Error('Failed to obtain Google access token')

    const start = input.range.start
    const endDate = inclusiveEnd(input.range)
    const rows: MetricRow[] = []

    const totals = await querySearchAnalytics(token, siteUrl, start, endDate, [])
    const total = totals[0]
    rows.push(metricRow(input, 'gsc', 'clicks', asNumber(total?.clicks) ?? 0))
    rows.push(
      metricRow(input, 'gsc', 'impressions', asNumber(total?.impressions) ?? 0),
    )
    rows.push(
      metricRow(input, 'gsc', 'position', asNumber(total?.position) ?? 0),
    )

    const queries = await querySearchAnalytics(
      token,
      siteUrl,
      start,
      endDate,
      ['query'],
    )
    for (const row of queries) {
      const query = String(row.keys?.[0] ?? '').trim()
      if (!query) continue
      const clicks = asNumber(row.clicks)
      const impressions = asNumber(row.impressions)
      if (clicks !== null) {
        rows.push(metricRow(input, 'gsc', 'clicks', clicks, query.slice(0, 240)))
      }
      if (impressions !== null) {
        rows.push(
          metricRow(
            input,
            'gsc',
            'impressions',
            impressions,
            query.slice(0, 240),
          ),
        )
      }
    }

    return rows
  },
}
