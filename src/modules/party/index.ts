import type { ModuleFactory, ToolCollector } from '../../engine/modules/sdk'
import { createPartyTools } from './tools'

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: ToolCollector): void {
      for (const tool of createPartyTools({ dataDir: this.dataDir })) {
        tools.add(tool)
      }
    }
  }

export default factory

export {
  BOND_TYPES,
  COHESION_DECAY_RATE,
  COHESION_MODIFIER_TTL_MS,
  HIGH_COHESION_THRESHOLD,
  LOW_COHESION_THRESHOLD,
  PartyStore,
  STANDARD_ROLES,
  analyzeRoles,
  applyCohesionDecay,
  bondFromRelationship,
  calculateCohesion,
  isStandardRole,
  normalizeBondScore,
  pairBondId,
  sanitizeBondType,
  sanitizeMemberName,
  sanitizeRoleLabel,
  sevenSheetBridge,
  type BondType,
  type CohesionBand,
  type CohesionModifier,
  type CohesionSummary,
  type PartyMember,
  type PartyReport,
  type PartyState,
  type ResolvedBond,
  type RoleCoverage,
  type SheetContextHint,
  type SheetRelationshipBridge,
  type StandardRole
} from './party'
export { createPartyTools, type PartyToolsOptions } from './tools'
