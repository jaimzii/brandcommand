import { ConnectorGrid } from './ConnectorGrid'

export function AnalyticsSettingsPanel() {
  return (
    <ConnectorGrid
      providers={[
        {
          id: 'posthog',
          label: 'PostHog',
          blurb: 'Pageviews, users, top paths',
          accountIdLabel: 'Project ID',
          accountIdPlaceholder: '12345',
          accountIdRequired: true,
          secretLabel: 'Personal API key',
          secretPlaceholder: 'phx_…',
        },
        {
          id: 'gsc',
          label: 'Search Console',
          blurb: 'Clicks, impressions, position, top queries',
          accountIdLabel: 'Property URL',
          accountIdPlaceholder: 'sc-domain:example.com',
          accountIdRequired: true,
          secretLabel: 'Service account JSON',
          secretPlaceholder: '{ "type": "service_account", … }',
        },
        {
          id: 'omnisocials',
          label: 'OmniSocials',
          blurb: 'Impressions, engagement, reach by platform',
          accountIdLabel: 'Workspace label (optional)',
          accountIdPlaceholder: 'primary',
          secretLabel: 'API key',
          secretPlaceholder: 'omsk_…',
        },
      ]}
      emptyTitle="No analytics sources connected"
      emptyDescription="Paste each API key once. Keys are stored in Vault; this form only shows the last four characters after save."
    />
  )
}
