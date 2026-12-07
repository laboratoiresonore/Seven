import {
  ToolBlocked,
  optBool,
  optStr,
  str,
  type ToolContext,
  type ToolDef
} from '../../engine/tools/types'
import { formatRelationshipChange } from '../../engine/relationships'
import { isPaused } from '../../engine/safety/weaverCare'
import {
  BOND_TYPES,
  PartyStore,
  STANDARD_ROLES,
  sevenSheetBridge,
  type SheetRelationshipBridge
} from './party'

function assertWeaverCareActive(ctx?: Pick<ToolContext, 'sessionId'>): void {
  if (ctx?.sessionId && isPaused(ctx.sessionId)) {
    throw new ToolBlocked(
      'Party tools are disabled while the session is paused by Weaver Care.',
      'weaver_care_paused'
    )
  }
}

function optNum(params: Record<string, unknown>, key: string): number | null {
  const value = params[key]
  if (value === undefined || value === null) return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export interface PartyToolsOptions {
  dataDir: string
  bridge?: SheetRelationshipBridge
  store?: PartyStore
}

export function createPartyTools(options: PartyToolsOptions): ToolDef[] {
  const store = options.store ?? new PartyStore(options.dataDir, options.bridge ?? sevenSheetBridge)

  const partyAdd: ToolDef = {
    name: 'party_add',
    group: 'party',
    category: 'Party Dynamics',
    needsWorkspace: false,
    permission: 'none',
    activity: (params) => `adding ${typeof params.member === 'string' && params.member.trim() ? params.member.trim() : 'member'} to party`,
    intent: 'Add a character to the active party, optionally with an initial tactical role (tank, face, scout, healer, leader, or a short custom label).',
    params: {
      type: 'object',
      properties: {
        member: {
          type: 'string',
          description: 'Character name, id, or @sheet:id reference (concise label only)'
        },
        role: {
          type: 'string',
          description: `Optional initial role (${STANDARD_ROLES.join(', ')}, or a short custom label)`
        }
      },
      required: ['member']
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const memberRef = str(params, 'member')
      const role = optStr(params, 'role')
      const result = store.addMember(memberRef, {
        role,
        ctx: { sessionId: ctx.sessionId, agentId: ctx.agentId }
      })

      return JSON.stringify(
        {
          success: true,
          added: result.added,
          alreadyInParty: !result.added,
          member: {
            id: result.member.id,
            name: result.member.name,
            role: result.member.role,
            sheetLinked: result.member.sheetId !== null
          },
          partySize: result.partySize
        },
        null,
        2
      )
    }
  }

  const partyRemove: ToolDef = {
    name: 'party_remove',
    group: 'party',
    category: 'Party Dynamics',
    needsWorkspace: false,
    permission: 'none',
    activity: (params) => `removing ${typeof params.member === 'string' && params.member.trim() ? params.member.trim() : 'member'} from party`,
    intent: 'Remove a character from the active party and clear any non-sheet fallback bonds tied to them.',
    params: {
      type: 'object',
      properties: {
        member: {
          type: 'string',
          description: 'Party member name or id to remove'
        }
      },
      required: ['member']
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const memberRef = str(params, 'member')
      const result = store.removeMember(memberRef)

      return JSON.stringify(
        {
          success: true,
          removed: {
            id: result.removed.id,
            name: result.removed.name
          },
          removedFallbackBonds: result.removedFallbackBonds,
          partySize: result.partySize
        },
        null,
        2
      )
    }
  }

  const setBond: ToolDef = {
    name: 'set_bond',
    group: 'party',
    category: 'Party Dynamics',
    needsWorkspace: false,
    permission: 'none',
    activity: () => 'updating party bond',
    intent: 'Set or update the bond between two party members (alliance, rivalry, or neutral) and its strength score, reusing Seven character-sheet relationships when available.',
    params: {
      type: 'object',
      properties: {
        member_a: {
          type: 'string',
          description: 'First party member name or id'
        },
        member_b: {
          type: 'string',
          description: 'Second party member name or id'
        },
        bond: {
          type: 'string',
          enum: [...BOND_TYPES],
          description: `Bond kind: ${BOND_TYPES.join(', ')}`
        },
        strength: {
          type: 'number',
          minimum: -100,
          maximum: 100,
          description: 'Bond strength score (0-100 intensity, or signed -100..100; default 50 for alliance/rivalry, 0 for neutral)'
        }
      },
      required: ['member_a', 'member_b', 'bond']
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const memberA = str(params, 'member_a')
      const memberB = str(params, 'member_b')
      const bond = str(params, 'bond')
      const strength = optNum(params, 'strength')

      const result = store.setBond(memberA, memberB, bond, strength, {
        ctx: { sessionId: ctx.sessionId, agentId: ctx.agentId }
      })

      const summary = formatRelationshipChange(
        result.created ? 'Added' : 'Updated',
        `${result.memberA.name}'s`,
        result.entry
      )

      return JSON.stringify(
        {
          success: true,
          created: result.created,
          memberA: result.memberA.name,
          memberB: result.memberB.name,
          bond: result.bond,
          strength: result.strength,
          affinity: result.affinity,
          stance: result.stance,
          storage: result.storage,
          relationshipId: result.entry.id,
          summary,
          cohesion: result.cohesion
        },
        null,
        2
      )
    }
  }

  const assignRole: ToolDef = {
    name: 'assign_role',
    group: 'party',
    category: 'Party Dynamics',
    needsWorkspace: false,
    permission: 'none',
    activity: () => 'assigning party role',
    intent: 'Assign a tactical or narrative role to a party member (tank, face, scout, healer, leader, or a concise custom role label).',
    params: {
      type: 'object',
      properties: {
        member: {
          type: 'string',
          description: 'Party member name or id'
        },
        role: {
          type: 'string',
          description: `Standard role (${STANDARD_ROLES.join(', ')}) or a short custom label (1-3 words)`
        },
        locked: {
          type: 'boolean',
          description: 'Optional: lock this assignment against automatic role changes'
        }
      },
      required: ['member', 'role']
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const memberRef = str(params, 'member')
      const role = str(params, 'role')
      const locked = optBool(params, 'locked')

      const result = store.assignRole(memberRef, role, { locked })

      return JSON.stringify(
        {
          success: true,
          member: result.member.name,
          previousRole: result.previousRole,
          role: result.member.role,
          isStandardRole: result.isStandard,
          roleLocked: result.member.roleLocked,
          coverage: result.coverage
        },
        null,
        2
      )
    }
  }

  const partyReport: ToolDef = {
    name: 'party_report',
    group: 'party',
    category: 'Party Dynamics',
    needsWorkspace: false,
    permission: 'none',
    activity: () => 'building party dynamics report',
    intent: 'Report the current party roster, assigned roles and coverage gaps, pairwise bonds, and overall party cohesion score.',
    params: {
      type: 'object',
      properties: {
        include_prompt_hint: {
          type: 'boolean',
          description: 'Include a compact narrator guidance tag summarizing cohesion and role gaps'
        }
      }
    },
    async execute(params, ctx) {
      assertWeaverCareActive(ctx)
      const includePromptHint = optBool(params, 'include_prompt_hint') === true
      const report = store.buildReport({
        includePromptHint,
        ctx: { sessionId: ctx.sessionId, agentId: ctx.agentId }
      })

      return JSON.stringify(report, null, 2)
    }
  }

  return [partyAdd, partyRemove, setBond, assignRole, partyReport]
}
