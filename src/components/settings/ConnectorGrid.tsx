import { useEffect, useState } from 'react'
import { useBrandContext } from '../BrandProvider'
import { Card } from '../ui/Card'
import { StatusBadge } from '../ui/StatusBadge'
import { EmptyState } from '../ui/EmptyState'
import {
  disconnectBrandConnector,
  listConnectors,
  saveBrandConnector,
} from '../../lib/analytics/api'
import type { BrandConnector, ConnectorProvider } from '../../lib/database.types'

export type ProviderDef = {
  id: ConnectorProvider
  label: string
  blurb: string
  accountIdLabel?: string
  accountIdPlaceholder?: string
  accountIdRequired?: boolean
  secretLabel?: string
  secretPlaceholder?: string
}

export function ConnectorGrid({
  providers,
  emptyTitle,
  emptyDescription,
}: {
  providers: ProviderDef[]
  emptyTitle: string
  emptyDescription: string
}) {
  const { activeBrand } = useBrandContext()
  const [connectors, setConnectors] = useState<BrandConnector[]>([])
  const [error, setError] = useState<string | null>(null)
  const [secrets, setSecrets] = useState<Record<string, string>>({})
  const [accountIds, setAccountIds] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)

  const providerIds = providers.map((p) => p.id).join(',')

  useEffect(() => {
    if (!activeBrand) return
    const ids = new Set(providerIds.split(','))
    void (async () => {
      try {
        const all = await listConnectors(activeBrand.id)
        const filtered = all.filter((c) => ids.has(c.provider))
        setConnectors(filtered)
        const nextIds: Record<string, string> = {}
        for (const c of filtered) {
          if (c.external_account_id) nextIds[c.provider] = c.external_account_id
        }
        setAccountIds((prev) => ({ ...nextIds, ...prev }))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load')
      }
    })()
  }, [activeBrand, providerIds])

  function upsertLocal(next: BrandConnector) {
    setConnectors((prev) => {
      const others = prev.filter((c) => c.provider !== next.provider)
      return [...others, next]
    })
    setSecrets((prev) => ({ ...prev, [next.provider]: '' }))
  }

  async function connect(provider: ProviderDef) {
    if (!activeBrand) return
    const accountId = (accountIds[provider.id] ?? '').trim()
    if (provider.accountIdRequired && !accountId) {
      setError(`${provider.label} needs ${provider.accountIdLabel ?? 'an account id'}.`)
      return
    }
    const existing = connectors.find((c) => c.provider === provider.id)
    const secret = (secrets[provider.id] ?? '').trim()
    if (!secret && !existing?.secret_hint) {
      setError(`${provider.label} needs an API key.`)
      return
    }
    setSaving(`${provider.id}:active`)
    setError(null)
    try {
      const next = await saveBrandConnector({
        brand_id: activeBrand.id,
        provider: provider.id,
        external_account_id: accountId || undefined,
        secret: secret || undefined,
      })
      upsertLocal(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(null)
    }
  }

  async function disconnect(provider: ProviderDef) {
    if (!activeBrand) return
    setSaving(`${provider.id}:disconnected`)
    setError(null)
    try {
      const next = await disconnectBrandConnector({
        brand_id: activeBrand.id,
        provider: provider.id,
      })
      upsertLocal(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Disconnect failed')
    } finally {
      setSaving(null)
    }
  }

  if (!activeBrand) return null

  return (
    <div className="space-y-4">
      {error && (
        <p className="text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {providers.map((p) => {
          const existing = connectors.find((c) => c.provider === p.id)
          const busy = saving?.startsWith(`${p.id}:`)
          return (
            <Card key={p.id} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-neutral-100">
                    {p.label}
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-500">{p.blurb}</p>
                </div>
                {existing && <StatusBadge status={existing.status} />}
              </div>
              {p.accountIdLabel && (
                <label className="block text-xs text-neutral-400">
                  {p.accountIdLabel}
                  <input
                    value={accountIds[p.id] ?? ''}
                    onChange={(e) =>
                      setAccountIds((r) => ({ ...r, [p.id]: e.target.value }))
                    }
                    placeholder={p.accountIdPlaceholder}
                    autoComplete="off"
                    className="mt-1 w-full rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-neutral-200"
                  />
                </label>
              )}
              <label className="block text-xs text-neutral-400">
                {p.secretLabel ?? 'API key'}
                <input
                  type="password"
                  value={secrets[p.id] ?? ''}
                  onChange={(e) =>
                    setSecrets((r) => ({ ...r, [p.id]: e.target.value }))
                  }
                  placeholder={
                    existing?.secret_hint
                      ? 'Paste a new key to rotate'
                      : (p.secretPlaceholder ?? 'Paste key once — it is never shown again')
                  }
                  autoComplete="off"
                  className="mt-1 w-full rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-xs text-neutral-200"
                />
              </label>
              {existing?.secret_hint && (
                <p className="font-mono text-[11px] text-neutral-500">
                  Saved key {existing.secret_hint}
                </p>
              )}
              {existing?.last_error && existing.status === 'error' && (
                <p className="text-xs text-rose-300">{existing.last_error}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void connect(p)}
                  className="rounded-md bg-accent-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-500 disabled:opacity-60"
                >
                  {saving === `${p.id}:active` ? 'Connecting…' : 'Connect'}
                </button>
                {existing && existing.status !== 'disconnected' && (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void disconnect(p)}
                    className="rounded-md bg-neutral-800 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-700 disabled:opacity-60"
                  >
                    {saving === `${p.id}:disconnected`
                      ? 'Disconnecting…'
                      : 'Disconnect'}
                  </button>
                )}
              </div>
            </Card>
          )
        })}
      </div>
      {connectors.length === 0 && (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      )}
    </div>
  )
}
