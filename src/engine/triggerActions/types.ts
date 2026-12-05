/**
 * Game execution context passed to trigger action handlers.
 *
 * Provides access to world state, engine IPC, and helper methods
 * for manipulating game state when a trigger action fires.
 */

import type { EngineRequestName, EngineRequests } from '@shared/protocol'

export interface GameExecutionContext {
  /** Active world ID */
  world: string

  /** Active map ID */
  map: string

  /** Active player character sheet ID */
  sheet: string

  /** Array of party character sheet IDs */
  party: string[]

  /** Live key-value store of world flags */
  flags: Record<string, unknown>

  /**
   * Active session ID (when executing in a session context).
   * Used for emitting session-scoped events like care.pause/care.resume.
   */
  sessionId?: string

  /**
   * Full access to Seven engine IPC endpoints.
   * Usage: await ctx.engine('method.name', { param: 'value' })
   */
  engine: <T extends EngineRequestName>(
    method: T,
    payload: EngineRequests[T]['params']
  ) => Promise<EngineRequests[T]['result']>

  /** Teleport player to a map at coordinates or marker */
  warp: (mapId: string, at?: { x: number; y: number }) => Promise<void>

  /** Add item(s) and/or gold currency to inventory */
  giveItem: (itemId: string, count: number, gold: number) => Promise<void>

  /** Consume/remove item(s) from inventory */
  removeItem: (itemId: string, count: number) => Promise<void>

  /** Mutate a world flag in the save file */
  setFlag: (flag: string, value: unknown) => Promise<void>

  /** Damage or heal (player, party, or target) */
  modifyHealth: (target: 'player' | 'party' | string, amount: number) => Promise<void>

  /** Place a live creature token onto the map */
  spawnCreature: (creatureId: string, factionId: string | null, at?: { x: number; y: number }) => Promise<void>

  /** Trigger tactical turn-based battle overlay */
  startCombat: (encounterId: string) => Promise<void>

  /** Trigger screen shake, flashes, or audio SFX */
  playCue: (cueId: string, sound: string) => Promise<void>

  /** Surface a HUD feedback toast to the player */
  notify: (text: string, tone?: 'success' | 'danger' | 'info') => Promise<void>
}
