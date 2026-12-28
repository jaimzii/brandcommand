import { useCallback, useEffect, useState } from 'react'
import type { Brand } from '../../lib/database.types'
import {
  DriveAuthError,
  listDrivePhotos,
  type DrivePhoto,
} from '../../lib/assets/drive'
import { connectGoogleDrive, getGoogleAccessToken } from '../../lib/google/token'
import { EmptyState } from '../ui/EmptyState'
import { cn } from '../../lib/cn'

export function ComposerDesignsPanel({
  brand,
  selectedFileId,
  onPick,
}: {
  brand: Brand
  selectedFileId?: string | null
  onPick: (file: DrivePhoto) => void
}) {
  const [hasToken, setHasToken] = useState(() => Boolean(getGoogleAccessToken()))
  const [photos, setPhotos] = useState<DrivePhoto[]>([])
  const [errorKind, setErrorKind] = useState<'auth' | 'other' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [connecting, setConnecting] = useState(false)

  const load = useCallback(async () => {
    if (!brand.drive_folder_id) return
    if (!getGoogleAccessToken()) {
      setHasToken(false)
      setPhotos([])
      return
    }
    setHasToken(true)
    setBusy(true)
    setError(null)
    setErrorKind(null)
    try {
      setPhotos(await listDrivePhotos(brand.drive_folder_id))
    } catch (err) {
      setPhotos([])
      if (err instanceof DriveAuthError) {
        setErrorKind('auth')
        setHasToken(false)
        setError(err.message)
      } else {
        setErrorKind('other')
        setError(err instanceof Error ? err.message : 'Could not list Drive')
      }
    } finally {
      setBusy(false)
    }
  }, [brand.drive_folder_id])

  useEffect(() => {
    void load()
  }, [load])

  async function handleConnect() {
    setConnecting(true)
    setError(null)
    try {
      await connectGoogleDrive()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Google')
      setConnecting(false)
    }
  }

  const connectButton = (
    <button
      type="button"
      onClick={() => void handleConnect()}
      disabled={connecting}
      className="rounded-md bg-accent-600 px-3 py-1.5 text-xs font-medium text-neutral-950 hover:bg-accent-500 disabled:opacity-50"
    >
      {connecting ? 'Redirecting…' : errorKind === 'auth' ? 'Reconnect' : 'Connect Google Drive'}
    </button>
  )

  return (
    <div className="flex h-full flex-col gap-3 px-4 py-5">
      <div>
        <h3 className="text-sm font-semibold text-neutral-100">Designs</h3>
        <p className="mt-1 text-xs text-neutral-500">
          Finalized designs from the brand&apos;s Drive folder — pick one to
          insert into the draft.
        </p>
      </div>

      {!brand.drive_folder_id ? (
        <EmptyState
          title="No folder id"
          description="Set drive_folder_id on this brand in Settings → Assets, then come back here."
        />
      ) : !hasToken ? (
        <EmptyState
          title="Connect Google Drive"
          description="Links Drive (read-only) to your existing BrandCommand login. The Google account must have access to this brand's folder."
          action={connectButton}
        />
      ) : busy ? (
        <p className="text-sm text-neutral-400">Loading photos…</p>
      ) : errorKind === 'auth' ? (
        <EmptyState
          title="Reconnect"
          description={error ?? 'Drive access expired.'}
          action={connectButton}
        />
      ) : error ? (
        <EmptyState title="Could not list folder" description={error} />
      ) : photos.length === 0 ? (
        <EmptyState
          title="No photos in this folder"
          description="Only JPEG and PNG files show up here."
        />
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {photos.map((photo) => {
            const selected = photo.id === selectedFileId
            return (
              <li key={photo.id}>
                <button
                  type="button"
                  onClick={() => onPick(photo)}
                  className={cn(
                    'w-full overflow-hidden rounded-lg border text-left transition',
                    selected
                      ? 'border-accent-500 ring-1 ring-accent-500'
                      : 'border-neutral-700 hover:border-neutral-500',
                  )}
                >
                  {photo.thumbnailLink ? (
                    <img
                      src={photo.thumbnailLink}
                      alt=""
                      className="h-24 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-24 items-center justify-center bg-neutral-900 text-xs text-neutral-500">
                      No preview
                    </div>
                  )}
                  <span className="block truncate px-2 py-1.5 text-[11px] text-neutral-300">
                    {photo.name}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
