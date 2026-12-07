/**
 * Trigger Action Handler Registry
 *
 * Allows registering custom handlers for trigger actions that can be invoked
 * from story, cards, or other game events without requiring a chat prompt.
 */

import type { ComponentType } from 'react'
import type { GameExecutionContext } from './types'

export interface TriggerActionHandler<P = Record<string, unknown>> {
  /** Unique action identifier (e.g. 'care_pause', 'care_resume') */
  type: string

  /** Display label for menus and kind pickers */
  label: string

  /** Technical description shown in the Data editor */
  description: string

  /** Optional lucide icon name */
  icon?: string

  /**
   * UI Editor component rendered inside the Trigger Action editor.
   * MUST use Seven UI components (Field, Input, Segmented, etc.).
   */
  Editor?: ComponentType<{
    params: P
    onChange: (next: P) => void
  }>

  /**
   * Deterministic execution function run when this action fires.
   */
  execute: (params: P, ctx: GameExecutionContext) => Promise<void> | void
}

const handlers = new Map<string, TriggerActionHandler>()

/**
 * Register a new trigger action handler.
 *
 * Handlers are keyed by their `type` field and used by the engine to execute
 * trigger actions when they are invoked from story, cards, or other events.
 */
export function registerTriggerActionHandler<P = Record<string, unknown>>(handler: TriggerActionHandler<P>): void {
  handlers.set(handler.type, handler as TriggerActionHandler)
}

/**
 * Get a registered handler by type.
 */
export function getHandler(type: string): TriggerActionHandler | undefined {
  return handlers.get(type)
}

/**
 * List all registered handler types.
 */
export function listTypes(): string[] {
  return Array.from(handlers.keys())
}
