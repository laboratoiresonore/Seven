import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import type { ServerTimings } from '@shared/types'
import { removePath } from '../util/fs'
import { childEnded, childStarted, endIfServer } from './children'
import { freePort, portTaken, sleep, waitWithAbort } from './net'
import type { KiwixServerLimits } from '../install/kiwixServer'

class PortTaken extends Error {}

const wait = (ms: number, signal: AbortSignal) => waitWithAbort(ms, signal, 'Loading was cancelled')

export interface KiwixServerOptions {
  exe: string
  version: string
  signal: AbortSignal
  limits: KiwixServerLimits
  onExit: (message: string) => void
  hold?: () => () => void
}

export interface KiwixServerStatus {
  port: number
  pid: number | null
  startedAt: number
  args: string[]
}

export class KiwixServer {
  readonly startedAt = Date.now()
  private tail: string[] = []
  private stopping = false
  private exited: Promise<void>
  private lastOutput = Date.now()

  private constructor(
    private child: ChildProcess,
    readonly port: number,
    readonly args: string[],
    readonly key: string,
    readonly version: string,
    private limits: KiwixServerLimits
  ) {
    this.exited = new Promise((resolve) => child.once('exit', () => resolve()))
    for (const stream of [child.stdout, child.stderr]) {
      let rest = ''
      stream?.on('data', (data: Buffer) => {
        const lines = (rest + data.toString()).split(/\r?\n/)
        rest = lines.pop() ?? ''
        for (const line of lines) this.keep(line)
      })
      stream?.on('end', () => {
        if (rest) this.keep(rest)
        rest = ''
      })
    }
  }

  get baseUrl(): string {
    return `http://127.0.0.1:${this.port}`
  }

  get pid(): number | null {
    return this.child.pid ?? null
  }

  private keep(raw: string): void {
    const line = raw.replace(/\x1b\[[0-9;]*m/g, '')
    if (!line.trim()) return
    this.lastOutput = Date.now()
    this.tail.push(line)
    if (this.tail.length > this.limits.logLines) this.tail.shift()
  }

  lastLines(): string {
    return this.tail.join('\n')
  }

  log(): string[] {
    return [...this.tail]
  }

  async ready(signal: AbortSignal): Promise<void> {
    for (;;) {
      if (this.child.exitCode !== null) {
        const message = `kiwix-serve stopped while loading (exit code ${this.child.exitCode}).${this.tail.length ? `\n${this.lastLines()}` : ''}`
        throw (await portTaken(this.port)) ? new PortTaken(message) : new Error(message)
      }
      const silent = Date.now() - this.lastOutput
      if (this.limits.stallSeconds > 0 && silent > this.limits.stallSeconds * 1000) {
        await this.stop()
        throw new Error(`kiwix-serve wrote nothing for ${this.limits.stallSeconds} seconds while loading, so Seven stopped it. The limit is in kiwix-serve settings.${this.tail.length ? `\n${this.lastLines()}` : ''}`)
      }
      try {
        const res = await fetch(`${this.baseUrl}/`, { signal })
        if (res.ok) break
      } catch (err) {
        if (signal.aborted) {
          await this.stop()
          throw new Error('Loading was cancelled')
        }
        void err
      }
      try {
        await wait(this.limits.healthPollMs, signal)
      } catch (err) {
        await this.stop()
        throw err
      }
    }
  }

  static async start(o: KiwixServerOptions): Promise<KiwixServer> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await KiwixServer.launch(o, await freePort())
      } catch (err) {
        if (!(err instanceof PortTaken) || attempt >= o.limits.portRetries) throw err
      }
    }
  }

  private static async launch(o: KiwixServerOptions, port: number): Promise<KiwixServer> {
    const key = crypto.randomBytes(24).toString('hex')
    const release = o.hold?.() ?? (() => undefined)
    const args = ['-d', '8080', '-w', '8080', '-r', '127.0.0.1', ...o.args]
    const server = await new Promise<KiwixServer>((resolve, reject) => {
      const child = spawn(o.exe, args, { cwd: path.dirname(o.exe), env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      child.once('error', (err) => {
        release()
        reject(new Error(`kiwix-serve could not start: ${err.message}`))
      })
      child.once('spawn', () => {
        if (child.pid) {
          const pid = child.pid
          childStarted(pid)
          child.once('exit', () => childEnded(pid))
        }
        resolve(new KiwixServer(child, port, o.args, key, o.version, o.limits))
      })
    })
    let readyDone = false
    server.child.once('exit', (code) => {
      release()
      if (server.stopping || !readyDone) return
      o.onExit(`kiwix-serve stopped (exit code ${code ?? 'unknown'}).${server.tail.length ? `\n${server.lastLines()}` : ''}`)
    })
    await server.ready(o.signal)
    readyDone = true
    return server
  }

  private async exitWithin(seconds: number): Promise<boolean> {
    return Promise.race([this.exited.then(() => true), sleep(seconds * 1000).then(() => false)])
  }

  async stop(): Promise<void> {
    this.stopping = true
    if (this.child.exitCode === null && this.child.signalCode === null) this.child.kill()
    if (!(await this.exitWithin(this.limits.stopSeconds)) && this.child.pid) {
      await endIfServer(this.child.pid, 'kiwix-serve')
      await this.exitWithin(this.limits.stopSeconds)
    }
    // No slotDir cleanup needed for kiwix-serve
  }
}
