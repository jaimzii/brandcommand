import { ConnectorGrid } from './ConnectorGrid'

export function SocialsPanel() {
  return (
    <ConnectorGrid
      providers={[
        {
          id: 'meta',
          label: 'Meta (FB + IG)',
          blurb: 'Facebook Page & Instagram publishing + insights',
          accountIdLabel: 'Page ID (optional)',
          accountIdPlaceholder: '1234567890',
          secretLabel: 'Access token',
        },
      ]}
      emptyTitle="No social accounts connected"
      emptyDescription="Paste a Meta access token once. It is stored in Vault and never shown again."
    />
  )
}
