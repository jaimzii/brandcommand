import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppShell } from '../components/shell/AppShell'
import { useBrandContext } from '../components/BrandProvider'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import {
  createBrand,
  isReservedBrandSlug,
  slugifyBrandName,
} from '../lib/session'

export default function Admin() {
  const navigate = useNavigate()
  const { brands, isOwner, refresh } = useBrandContext()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canCreate = isOwner || brands.length === 0

  if (!canCreate) {
    return (
      <AppShell title="Admin" subtitle="Brand registry">
        <p className="text-sm text-neutral-400">Owner access required.</p>
      </AppShell>
    )
  }

  function onNameChange(value: string) {
    setName(value)
    if (!slugTouched) setSlug(slugifyBrandName(value))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const cleanedName = name.trim()
    const cleanedSlug = slugifyBrandName(slug) || slugifyBrandName(cleanedName)
    if (!cleanedName) {
      setError('Name is required.')
      return
    }
    if (!cleanedSlug) {
      setError('Slug is required.')
      return
    }
    if (isReservedBrandSlug(cleanedSlug)) {
      setError('That slug is reserved.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const brand = await createBrand({
        name: cleanedName,
        slug: cleanedSlug,
      })
      await refresh()
      void navigate(`/${brand.slug}/dashboard`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create brand')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell
      title="Admin"
      subtitle="Add a brand. You become its owner."
    >
      <div className="mx-auto max-w-xl space-y-6">
        <Card>
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
            <label className="block text-xs text-neutral-400">
              Name
              <input
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Acme Co"
                autoComplete="off"
                className="mt-1 w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-200"
              />
            </label>
            <label className="block text-xs text-neutral-400">
              Slug
              <input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  setSlug(e.target.value.toLowerCase())
                }}
                placeholder="acme"
                autoComplete="off"
                className="mt-1 w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-200"
              />
              <span className="mt-1 block text-[11px] text-neutral-500">
                URL path: /{slugifyBrandName(slug) || 'slug'}/dashboard
              </span>
            </label>
            {error && (
              <p className="text-sm text-rose-300" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-accent-600 px-4 py-2 text-sm font-medium text-white hover:bg-accent-500 disabled:opacity-60"
            >
              {saving ? 'Creating…' : 'Add brand'}
            </button>
          </form>
        </Card>

        {brands.length === 0 ? (
          <EmptyState
            title="No brands yet"
            description="Create the first one above. You will be signed in as owner."
          />
        ) : (
          <Card className="p-0">
            <ul className="divide-y divide-neutral-800">
              {brands.map((b) => (
                <li key={b.id}>
                  <Link
                    to={`/${b.slug}/dashboard`}
                    className="flex items-center justify-between px-4 py-3 text-sm hover:bg-neutral-800/40"
                  >
                    <span className="text-neutral-100">{b.name}</span>
                    <span className="font-mono text-xs text-neutral-500">
                      /{b.slug}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </AppShell>
  )
}
