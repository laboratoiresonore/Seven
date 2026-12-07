import type { ModuleFactory, ToolCollector } from '../../engine/modules/sdk'
import { createEffectsTools } from './tools'

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(tools: ToolCollector): void {
      for (const tool of createEffectsTools({ dataDir: this.dataDir })) {
        tools.add(tool)
      }
    }
  }

export default factory

export * from './effects'
export { createEffectsTools, type EffectsToolsOptions } from './tools'
