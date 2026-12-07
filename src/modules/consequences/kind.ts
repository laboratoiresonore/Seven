import type { ModuleKind } from '../../engine/modules/sdk'

export const consequencesKind: ModuleKind = {
  id: 'consequences',
  label: 'Consequences',
  description: 'Record player decisions and propagate ripple effects',
  permission: 'none'
}
