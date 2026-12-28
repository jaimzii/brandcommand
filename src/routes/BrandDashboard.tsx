import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/shell/AppShell'
import { useBrandContext } from '../components/BrandProvider'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { listItems } from '../lib/planner/api'
import {
  formatMetricValue,
  listMetrics,
  metricsInDays,
  sumMetric,
} from '../lib/analytics/api'
import type { ContentItem, MetricSnapshot } from '../lib/database.types'

export default function BrandDashboard() {
  const { activeBrand } = useBrandContext()
  const [metrics, setMetrics] = useState<MetricSnapshot[]>([])
  const [items, setItems] = useState<ContentItem[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!activeBrand) return
    void (async () => {
      try {
        setError(null)
        const [m, i] = await Promise.all([
          listMetrics(activeBrand.id, 500),
          listItems(activeBrand.id),
        ])
        setMetrics(m)
        setItems(i)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard')
      }
    })()
  }, [activeBrand])

  const week = useMemo(() => metricsInDays(metrics, 7), [metrics])
  const kpis = useMemo(
    () => [
      {
        label: 'Pageviews',
        value: sumMetric(week, 'posthog', 'pageviews'),
      },
      {
        label: 'Search clicks',
        value: sumMetric(week, 'gsc', 'clicks'),
      },
      {
        label: 'Social impressions',
        value: sumMetric(week, 'omnisocials', 'impressions'),
      },
    ],
    [week],
  )
  const pipeline = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of items) {
      counts[item.status] = (counts[item.status] ?? 0) + 1
    }
    return counts
  }, [items])

  if (!activeBrand) return null

  return (
    <AppShell
      title={activeBrand.name}
      subtitle="Pipeline snapshot + last 7 days of ingested analytics"
    >
      {error && (
        <p className="mb-4 text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}

      <section className="mb-10 space-y-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
            Pipeline
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            Content items by status — open Planner to work the queue.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(pipeline).map(([status, count]) => (
            <Card key={status}>
              <p className="text-[10px] uppercase tracking-wider text-neutral-500">
                {status}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-50">
                {count}
              </p>
            </Card>
          ))}
          {Object.keys(pipeline).length === 0 && (
            <EmptyState
              title="No pipeline yet"
              description="Create Planned items in the Planner."
              action={
                <Link
                  to={`/${activeBrand.slug}/planner`}
                  className="text-sm text-accent-400 hover:text-accent-300"
                >
                  Open Planner
                </Link>
              }
            />
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
              Analytics
            </h2>
            <p className="mt-1 text-xs text-neutral-500">
              Last 7 days from ingested snapshots.
            </p>
          </div>
          <Link
            to={`/${activeBrand.slug}/analytics`}
            className="text-sm text-accent-400 hover:text-accent-300"
          >
            Open Analytics
          </Link>
        </div>
        {week.length === 0 ? (
          <EmptyState
            title="No metric snapshots yet"
            description="Connect PostHog, Search Console, and OmniSocials, then run ingest."
            action={
              <Link
                to={`/${activeBrand.slug}/settings/analytics`}
                className="text-sm text-accent-400 hover:text-accent-300"
              >
                Connect sources
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {kpis.map((kpi) => (
              <Card key={kpi.label}>
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">
                  {kpi.label}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-50">
                  {formatMetricValue(kpi.value)}
                </p>
              </Card>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  )
}
