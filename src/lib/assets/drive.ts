import { getGoogleAccessToken } from '../google/token'

export class DriveAuthError extends Error {
  constructor(message = 'Google Drive access expired. Reconnect and try again.') {
    super(message)
    this.name = 'DriveAuthError'
  }
}

export class DriveCorsError extends Error {
  constructor(message = 'Browser could not download the Drive file.') {
    super(message)
    this.name = 'DriveCorsError'
  }
}

export type DrivePhoto = {
  id: string
  name: string
  mimeType: string
  thumbnailLink?: string
}

type FilesListResponse = {
  files?: Array<{
    id?: string
    name?: string
    mimeType?: string
    thumbnailLink?: string
  }>
}

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png'])

export async function listDrivePhotos(folderId: string): Promise<DrivePhoto[]> {
  const token = getGoogleAccessToken()
  if (!token) throw new DriveAuthError('Connect Google Drive to list this folder.')

  const q = `'${folderId}' in parents and trashed = false and (mimeType = 'image/jpeg' or mimeType = 'image/png')`
  const params = new URLSearchParams({
    q,
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    corpora: 'allDrives',
    fields: 'files(id,name,mimeType,thumbnailLink)',
    pageSize: '100',
  })

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )

  if (res.status === 401 || res.status === 403) throw new DriveAuthError()
  if (!res.ok) {
    throw new Error(`Drive list failed (${res.status})`)
  }

  const json = (await res.json()) as FilesListResponse
  return (json.files ?? [])
    .filter(
      (f): f is { id: string; name: string; mimeType: string; thumbnailLink?: string } =>
        Boolean(f.id && f.name && f.mimeType && IMAGE_MIMES.has(f.mimeType)),
    )
    .map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      thumbnailLink: f.thumbnailLink,
    }))
}

export async function downloadDriveFile(fileId: string): Promise<Blob> {
  const token = getGoogleAccessToken()
  if (!token) throw new DriveAuthError()

  let res: Response
  try {
    res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
  } catch {
    throw new DriveCorsError()
  }

  if (res.status === 401 || res.status === 403) throw new DriveAuthError()
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`)

  const mime = res.headers.get('content-type')?.split(';')[0]?.trim()
  if (mime && !IMAGE_MIMES.has(mime) && mime !== 'application/octet-stream') {
    throw new Error(`Unsupported file type: ${mime}`)
  }

  return res.blob()
}
