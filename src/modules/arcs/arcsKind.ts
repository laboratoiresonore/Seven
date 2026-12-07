import { ARC_PHASES } from './tools'

export const arcsKind = {
  id: 'arcs',
  name: 'Arts & Narrative',
  description: 'Emotional arc and story progression tracking',
  icon: 'fa-heart-pulse',
  permissions: [],
  module: () => import('./index'),
}

export function getTensionLevel(value: number) {
  const levels = {
    serene: { min: 0, max: 0.2, label: 'Serene', color: '#3498db' },
    calm: { min: 0.2, max: 0.4, label: 'Calm', color: '#27ae60' },
    building: { min: 0.4, max: 0.6, label: 'Building', color: '#f39c12' },
    tense: { min: 0.6, max: 0.8, label: 'Tense', color: '#e67e22' },
    climactic: { min: 0.8, max: 1, label: 'Climactic', color: '#e74c3c' },
  }
  for (const [key, config] of Object.entries(levels)) {
    if (value >= config.min && value < config.max) {
      return { key: key as keyof typeof levels, ...config }
    }
  }
  return { key: 'climactic', ...levels.climactic }
}
