import { EventEmitter } from 'node:events'
import type { KiwixServer } from './kiwixServer'
import { KiwixServer as KiwixServerClass } from './kiwixServer'
import { kiwixServerExe, kiwixServerVersion, kiwixServerLimits } from '../install/kiwixServer'
import { vaultEvents } from '../util/secure'
import { app } from 'electron'

class KiwixServerManager extends EventEmitter {
  private server: KiwixServer | null = null
  private starting = false

  get isRunning(): boolean {
    return this.server !== null && this.server.pid !== null
  }

  get baseUrl(): string | null {
    return this.server ? this.server.baseUrl : null
  }

  private killServer(): void {
    const s = this.server
    if (!s) return
    this.server = null
    void s.stop()
    this.emit('stopped')
  }

  async start(signal: AbortSignal): Promise<string> {
    if (this.isRunning) return this.baseUrl!
    if (this.starting) {
      await new Promise<void>((resolve, reject) => {
        const done = () => resolve()
        const err = (e: Error) => reject(e)
        this.once('started', done)
        this.once('error', err)
        setTimeout(() => {
          this.off('started', done)
          this.off('error', err)
          reject(new Error('Kiwix server start timeout'))
        }, 30000)
      })
      return this.baseUrl!
    }

    const exe = kiwixServerExe()
    const version = kiwixServerVersion()
    if (!exe || !version) throw new Error('kiwix-serve is not installed. Install it in Models > kiwix-serve.')

    this.starting = true
    try {
      const server = await KiwixServerClass.start({
        exe,
        version,
        signal,
        limits: kiwixServerLimits(),
        onExit: (message) => {
          this.emit('error', new Error(message))
          this.starting = false
          this.emit('stopped')
        }
      })
      this.server = server
      this.starting = false
      this.emit('started', server.baseUrl)
      return server.baseUrl
    } catch (err) {
      this.starting = false
      this.emit('error', err instanceof Error ? err : new Error(String(err)))
      throw err
    }
  }

  async stop(): Promise<void> {
    this.killServer()
  }
}

const manager = new KiwixServerManager()

vaultEvents.on('locked', () => void manager.stop())
app.on('before-quit', () => void manager.stop())

export function getKiwixManager(): KiwixServerManager {
  return manager
}
