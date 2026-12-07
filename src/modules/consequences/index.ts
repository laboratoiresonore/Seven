import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import { registerModuleKind } from '../../engine/library/moduleKinds'
import { consequencesKind } from './kind'
import { consequencesTools } from './tools'

registerModuleKind('consequences', consequencesKind)

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: { add(tool: ToolDef): void }): void {
      for (const tool of consequencesTools) tools.add(tool)
    }
  }

export default factory
