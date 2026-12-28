import type { ConnectorAdapter } from './types.js'
import { metricRow } from './types.js'

/** Unused stub — social analytics is OmniSocials. */
export const meta: ConnectorAdapter = {
  provider: 'meta',
  async fetchMetrics(input) {
    return [metricRow(input, 'meta', 'reach', 0)]
  },
}
