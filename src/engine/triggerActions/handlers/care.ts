import { registerTriggerActionHandler } from '../registry'
import { resume } from '../../safety/weaverCare'

interface CarePauseParams {
  /** Optional: Pause reason (for logging) */
  reason?: string
}

interface CareResumeParams {
  /** Optional: Resume reason (for logging) */
  reason?: string
}

registerTriggerActionHandler<CarePauseParams>({
  type: 'care_pause',
  label: 'Care: Pause',
  description: 'Pause the story for safety check (care.pause event)',
  icon: 'shield-alert',

  execute: async (_params, ctx) => {
    const sessionId = ctx.sessionId
    if (!sessionId) {
      ctx.notify(`Cannot pause: no active session`, 'danger')
      return
    }
    await ctx.engine('care.pause', { sessionId })
    ctx.notify(`Safety check triggered. Story paused.`, 'info')
  }
})

registerTriggerActionHandler<CareResumeParams>({
  type: 'care_resume',
  label: 'Care: Resume',
  description: 'Resume the story after safety pause (care.resume event)',
  icon: 'play',

  execute: async (_params, ctx) => {
    const sessionId = ctx.sessionId
    if (!sessionId) {
      ctx.notify(`Cannot resume: no active session`, 'danger')
      return
    }
    await ctx.engine('care.resume', { sessionId })
    resume(sessionId)
    ctx.notify(`Story resumed.`, 'success')
  }
})
