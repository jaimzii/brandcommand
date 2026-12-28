import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/shell/AppShell'
import { useBrandContext } from '../components/BrandProvider'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Tabs } from '../components/ui/Tabs'
import {
  dimensionRollup,
  formatMetricValue,
  latestMetric,
  listConnectors,
  listMetrics,
  metricsInDays,
  sumMetric,
} from '../lib/analytics/api'
import { demoConnectorsFallback } from '../lib/demoData'
import type {
  BrandConnector,
  ConnectorProvider,
  MetricSnapshot,
} from '../lib/database.types'

const RANGE_TABS = [
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
] as const

const SOURCES: { id: ConnectorProvider; label: string }[] = [
  { id: 'posthog', label: 'PostHog' },
  { id: 'gsc', label: 'Search Console' },
  { id: 'omnisocials', label: 'OmniSocials' },
]

function connectorFor(
  connectors: BrandConnector[],
  provider: ConnectorProvider,
): BrandConnector | undefined {
  return connectors.find((c) => c.provider === provider)
}

function MetricTable({
  title,
  dimensionLabel,
  rows,
  empty,
}: {
  title: string
  dimensionLabel: string
  rows: { dimension: string; total: number }[]
  empty: string
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">{empty}</p>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-800 text-left text-xs uppercase tracking-wide text-neutral-500">
                <th className="px-4 py-3">{dimensionLabel}</th>
                <th className="px-4 py-3 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 10).map((row) => (
                <tr
                  key={row.dimension}
                  className="border-b border-neutral-800/60 hover:bg-neutral-800/40"
                >
                  <td className="px-4 py-3 text-neutral-200">{row.dimension}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-neutral-100">
                    {formatMetricValue(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}

export default function Analytics() {
  const { activeBrand } = useBrandContext()
  const [metrics, setMetrics] = useState<MetricSnapshot[]>([])
  const [connectors, setConnectors] = useState<BrandConnector[]>([])
  const [error, setError] = useState<string | null>(null)
  const [rangeId, setRangeId] = useState<'7' | '30'>('7')

  useEffect(() => {
    if (!activeBrand) return
    void (async () => {
      try {
        setError(null)
        const [m, c] = await Promise.all([
          listMetrics(activeBrand.id, 2000),
          listConnectors(activeBrand.id),
        ])
        setMetrics(m)
        setConnectors(demoConnectorsFallback(c))
      } catch (err) {
        setConnectors(demoConnectorsFallback([]))
        setError(err instanceof Error ? err.message : 'Failed to load analytics')
      }
    })()
  }, [activeBrand])

  const days = rangeId === '7' ? 7 : 30
  const ranged = useMemo(() => metricsInDays(metrics, days), [metrics, days])

  const kpis = useMemo(
    () => [
      {
        label: 'Pageviews',
        value: sumMetric(ranged, 'posthog', 'pageviews'),
      },
      {
        label: 'Users',
        value: sumMetric(ranged, 'posthog', 'users'),
        hint: 'Sum of daily uniques',
      },
      {
        label: 'Search clicks',
        value: sumMetric(ranged, 'gsc', 'clicks'),
      },
      {
        label: 'Social impressions',
        value: sumMetric(ranged, 'omnisocials', 'impressions'),
      },
    ],
    [ranged],
  )

  const gscPosition = latestMetric(ranged, 'gsc', 'position')
  const paths = dimensionRollup(ranged, 'posthog', 'pageviews')
  const queries = dimensionRollup(ranged, 'gsc', 'clicks')
  const platforms = dimensionRollup(ranged, 'omnisocials', 'impressions')

  if (!activeBrand) return null

  const hasMetrics = metrics.length > 0

  return (
    <AppShell
      title="Analytics"
      subtitle="Ingested PostHog, Search Console, and OmniSocials snapshots"
    >
      {error && (
        <p className="mb-4 text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-2">
          {SOURCES.map((source) => {
            const row = connectorFor(connectors, source.id)
            return (
              <li key={source.id}>
                <Card className="flex items-center gap-2 py-2">
                  <span className="text-xs text-neutral-300">{source.label}</span>
                  <StatusBadge status={row?.status ?? 'disconnected'} />
                </Card>
              </li>
            )
          })}
        </ul>
        <Tabs
          tabs={[...RANGE_TABS]}
          activeId={rangeId}
          onChange={(id) => setRangeId(id === '30' ? '30' : '7')}
        />
      </div>

      {!hasMetrics ? (
        <EmptyState
          title="No metric snapshots yet"
          description="Connect sources in Settings, then run brandcommand-ingest. Numbers appear after the first pull."
          action={
            <Link
              to={`/${activeBrand.slug}/settings/analytics`}
              className="text-sm text-accent-400 hover:text-accent-300"
            >
              Open analytics settings
            </Link>
          }
        />
      ) : (
        <div className="space-y-10">
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map((kpi) => (
              <Card key={kpi.label}>
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">
                  {kpi.label}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-50">
                  {formatMetricValue(kpi.value)}
                </p>
                {'hint' in kpi && kpi.hint && (
                  <p className="mt-1 text-[11px] text-neutral-500">{kpi.hint}</p>
                )}
              </Card>
            ))}
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Web · PostHog
            </h2>
            <MetricTable
              title="Top paths"
              dimensionLabel="Path"
              rows={paths}
              empty="No path breakdowns in this range."
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Search · Google Search Console
            </h2>
            {gscPosition !== null && (
              <Card className="max-w-xs">
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">
                  Avg. position (latest day)
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {formatMetricValue(gscPosition)}
                </p>
              </Card>
            )}
            <MetricTable
              title="Top queries by clicks"
              dimensionLabel="Query"
              rows={queries}
              empty="No query breakdowns in this range."
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Social · OmniSocials
            </h2>
            <MetricTable
              title="Impressions by platform"
              dimensionLabel="Platform"
              rows={platforms}
              empty="No platform breakdowns in this range."
            />
          </section>
        </div>
      )}
    </AppShell>
  )
}
