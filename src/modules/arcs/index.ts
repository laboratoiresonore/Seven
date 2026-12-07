import type { ModuleFactory } from '../../engine/modules/sdk'
import type { ToolDef } from '../../engine/tools/types'
import { registerModuleKind } from '../../engine/library/moduleKinds'
import { arcsKind } from './arcsKind'
import { ARC_TOOLS } from './tools'

registerModuleKind('arcs', arcsKind)

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: { add(tool: ToolDef): void }): void {
      for (const tool of ARC_TOOLS) tools.add(tool)
    }
  }

export default factory
