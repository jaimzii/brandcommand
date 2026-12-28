import type { BrandConnector, ConnectorProvider } from './database.types'
import { SKIP_AUTH } from './devFlags'

const DEMO_BRAND_ID = '00000000-0000-4000-8000-000000000001'
const now = new Date().toISOString()

function demoConnector(
  suffix: string,
  provider: ConnectorProvider,
  status: BrandConnector['status'],
  extra: Partial<BrandConnector> = {},
): BrandConnector {
  return {
    id: `00000000-0000-4000-8000-${suffix}`,
    brand_id: DEMO_BRAND_ID,
    provider,
    external_account_id: null,
    display_label: null,
    vault_secret_id: null,
    secret_hint: '••••demo',
    status,
    last_error: null,
    last_synced_at: status === 'active' ? now : null,
    created_at: now,
    updated_at: now,
    ...extra,
  }
}

/** Demo social / analytics connectors when auth is skipped. */
export const DEMO_CONNECTORS: BrandConnector[] = [
  demoConnector('000000000101', 'meta', 'active', {
    external_account_id: '@demobrand',
  }),
  demoConnector('000000000102', 'posthog', 'active', {
    external_account_id: '12345',
  }),
  demoConnector('000000000103', 'gsc', 'error', {
    external_account_id: 'sc-domain:demobrand.com',
    last_error: 'Search Console auth failed',
  }),
  demoConnector('000000000105', 'omnisocials', 'active', {
    external_account_id: 'demo-workspace',
  }),
]

export type DriveFolder = {
  id: string
  name: string
  drive_folder_id: string
}

export const DEMO_DRIVE_FOLDERS: DriveFolder[] = [
  {
    id: 'folder-assets',
    name: 'Brand Assets',
    drive_folder_id: 'demo-drive-assets',
  },
  {
    id: 'folder-campaigns',
    name: 'Campaign Creative',
    drive_folder_id: 'demo-drive-campaigns',
  },
]

export type InboxItemKind = 'dm' | 'comment' | 'review'

export type InboxItem = {
  id: string
  kind: InboxItemKind
  channel: string
  from: string
  preview: string
  received_at: string
  unread: boolean
}

export const DEMO_INBOX: InboxItem[] = [
  {
    id: 'in-1',
    kind: 'dm',
    channel: 'Instagram',
    from: '@jordan.lee',
    preview: 'Loved the new drop — when’s restock?',
    received_at: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    unread: true,
  },
  {
    id: 'in-2',
    kind: 'comment',
    channel: 'Facebook',
    from: 'Sam Rivera',
    preview: 'This is exactly what we needed. Tagging my team.',
    received_at: new Date(Date.now() - 1000 * 60 * 55).toISOString(),
    unread: true,
  },
  {
    id: 'in-3',
    kind: 'review',
    channel: 'Google',
    from: 'Alex Chen',
    preview: '★★★★★ Fast response and clear results.',
    received_at: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    unread: false,
  },
  {
    id: 'in-4',
    kind: 'comment',
    channel: 'Instagram',
    from: '@studio.north',
    preview: 'Can you share the template you used here?',
    received_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    unread: false,
  },
]

export function demoConnectorsFallback(
  connectors: BrandConnector[],
): BrandConnector[] {
  if (connectors.length > 0) return connectors
  return SKIP_AUTH ? DEMO_CONNECTORS : connectors
}
