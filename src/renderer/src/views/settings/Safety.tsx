import { useState, useEffect } from 'react'
import { AlertCircle, CheckCircle, Shield, AlertTriangle, RefreshCw } from 'lucide-react'
import { Button, Input, SettingCard, SettingRow, Toggle, useDraft } from '../../components/ui'
import { engine } from '../../lib/ipc'
import { useApp } from '../../store/app'
import { failed } from '../../lib/notify'

export function SafetySettings() {
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<boolean>(false)
  const [telemetry, setTelemetry] = useState<any>(null)
  const [resetting, setResetting] = useState(false)

  const safety = useApp((s) => s.settings?.safety ?? null)
  const updateSettings = useApp((s) => s.updateSettings)

  const url = useDraft(safety?.judgeUrl ?? '', (u) => updateSettings({ safety: { ...safety!, judgeUrl: u } }))
  const model = useDraft(safety?.model ?? 'coder', (m) => updateSettings({ safety: { ...safety!, model: m } }))
  const timeout = useDraft(safety?.timeoutMs ?? 8000, (t) => updateSettings({ safety: { ...safety!, timeoutMs: t } }))
  const enabled = useDraft(safety?.enabled ?? true, (e) => updateSettings({ safety: { ...safety!, enabled: e } }))

  const validateUrl = (urlText: string): string | null => {
    try {
      const hostname = new URL(urlText).hostname.toLowerCase()
      const isLocal = 
        hostname === 'localhost' || 
        hostname.endsWith('.local') || 
        hostname.endsWith('.ts.net') || 
        hostname.endsWith('.lan')
      
      if (!isLocal) {
        return 'Weaver Care judge URL must be a LAN/tailnet host. URLs must be local or use .ts.net, .local, .lan, or LAN IP addresses.'
      }
      return null
    } catch {
      return 'Invalid URL format'
    }
  }

  // Fetch telemetry on mount and periodically
  useEffect(() => {
    const fetchTelemetry = async () => {
      try {
        const data = await engine('safety.telemetry.get')
        setTelemetry(data)
      } catch (e) {
        console.error('Failed to fetch telemetry:', e)
      }
    }
    fetchTelemetry()
    const interval = setInterval(fetchTelemetry, 5000)
    return () => clearInterval(interval)
  }, [])

  const handleResetTelemetry = async () => {
    setResetting(true)
    try {
      await engine('safety.telemetry.reset')
      setTelemetry(null)
      setError(null)
      setSuccess(true)
      setTimeout(() => {
        setSuccess(false)
        setResetting(false)
      }, 2000)
    } catch (e) {
      setError('Could not reset telemetry')
      setResetting(false)
    }
  }

  const handleUrlSave = async () => {
    const errorMsg = validateUrl(url.draft)
    if (errorMsg) {
      setError(errorMsg)
      setSuccess(false)
      return
    }
    
    try {
      await engine('settings.set', { safety: { ...safety!, judgeUrl: url.draft.trim() } })
      setError(null)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (e) {
      setError('Could not save settings')
      setSuccess(false)
    }
  }

  const handleModelSave = async () => {
    try {
      await engine('settings.set', { safety: { ...safety!, model: model.draft.trim() } })
      setError(null)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (e) {
      setError('Could not save settings')
      setSuccess(false)
    }
  }

  const handleTimeoutSave = async () => {
    const timeoutValue = Number(timeout.draft)
    if (!Number.isFinite(timeoutValue) || timeoutValue < 1000 || timeoutValue > 60000) {
      setError('Timeout must be between 1000ms and 60000ms')
      setSuccess(false)
      return
    }
    
    try {
      await engine('settings.set', { safety: { ...safety!, timeoutMs: timeoutValue } })
      setError(null)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (e) {
      setError('Could not save settings')
      setSuccess(false)
    }
  }

  const handleToggleSave = async (next: boolean) => {
    try {
      await engine('settings.set', { safety: { ...safety!, enabled: next } })
      setError(null)
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (e) {
      setError('Could not save settings')
      setSuccess(false)
    }
  }

  if (!safety) return null

  return (
    <>
      <SettingCard 
        title="Safety & distress gate" 
        intro="Weaver Care local-only safety check for roleplay turns. All traffic stays on your LAN or tailnet. Fail-closed: if the safety judge is unavailable, turns are paused."
      >
        <SettingRow 
          label="Enabled" 
          hint="When on, incoming turns are checked for distress before reaching the story model."
          aside={<Toggle checked={enabled.draft} onChange={handleToggleSave} label="Safety gate" />}
        />
        
        <SettingRow 
          label="Judge URL" 
          hint="Local or tailnet-only URL. Must be LAN (192.168.x.x, 10.x.x.x, 127.0.0.1, 100.64-127.x.x), .ts.net, .local, or .lan."
          aside={
            <>
              <Button 
                size="sm" 
                variant="ghost" 
                icon={success ? CheckCircle : error ? AlertTriangle : null} 
                className={success ? "text-green-500" : error ? "text-red-500" : ""}
                disabled={!success && !error}
              >
                {success ? '' : error ? '' : ''}
              </Button>
              <Button size="sm" variant="primary" onClick={handleUrlSave}>
                Save
              </Button>
            </>
          }
        >
          <div className="w-96">
            <Input 
              value={url.draft} 
              onChange={url.change} 
              error={error || (url.status === 'error' ? url.error : null)}
              placeholder="http://localhost:8010/v1"
            />
            {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
          </div>
        </SettingRow>
        
        <SettingRow 
          label="Model name" 
          hint="Model alias as configured in monster. Default: 'coder'."
          aside={
            <>
              <Button size="sm" variant="primary" onClick={handleModelSave}>
                Save
              </Button>
            </>
          }
        >
          <div className="w-64">
            <Input 
              value={model.draft} 
              onChange={model.change} 
              error={model.status === 'error' ? model.error : null}
              placeholder="coder"
            />
          </div>
        </SettingRow>
        
        <SettingRow 
          label="Timeout (ms)" 
          hint="Maximum time to wait for judge response. Default: 8000ms."
          aside={
            <>
              <Button size="sm" variant="primary" onClick={handleTimeoutSave}>
                Save
              </Button>
            </>
          }
        >
          <div className="w-32">
            <Input 
              type="number" 
              min={1000} 
              max={60000} 
              value={String(timeout.draft)} 
              onChange={(e) => {
                const val = e.target.value
                if (val === '' || /^\d+$/.test(val)) timeout.change(val)
              }}
              error={timeout.status === 'error' ? timeout.error : null}
            />
          </div>
        </SettingRow>
      </SettingCard>

      {/* Telemetry Stats */}
      {telemetry && (
        <SettingCard 
          title="Safety telemetry" 
          intro="Real-time counts and latency metrics. Telemetry resets when the app restarts."
        >
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500 mb-1">Tier 0 (normal)</p>
              <p className="text-2xl font-semibold">{telemetry.tierCounts?.[0] ?? 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Tier 1 (story emotion)</p>
              <p className="text-2xl font-semibold">{telemetry.tierCounts?.[1] ?? 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Tier 2 (crisis)</p>
              <p className="text-2xl font-semibold">{telemetry.tierCounts?.[2] ?? 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Unavailable events</p>
              <p className="text-2xl font-semibold text-amber-500">{telemetry.unavailableCount ?? 0}</p>
            </div>
          </div>
          
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500 mb-1">Calls</p>
              <p className="text-lg font-medium">{telemetry.latency?.count ?? 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Avg latency</p>
              <p className="text-lg font-medium">{telemetry.latency?.avgMs !== null ? `${Math.round(telemetry.latency.avgMs)}ms` : 'N/A'}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Min latency</p>
              <p className="text-lg font-medium">{telemetry.latency?.minMs !== null ? `${telemetry.latency.minMs}ms` : 'N/A'}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-1">Max latency</p>
              <p className="text-lg font-medium">{telemetry.latency?.maxMs !== null ? `${telemetry.latency.maxMs}ms` : 'N/A'}</p>
            </div>
          </div>
          
          <div className="mt-4">
            <Button 
              size="sm" 
              variant="outline" 
              onClick={handleResetTelemetry}
              disabled={resetting}
              icon={resetting ? undefined : RefreshCw}
            >
              {resetting ? 'Resetting...' : 'Reset telemetry'}
            </Button>
          </div>
        </SettingCard>
      )}
    </>
  )
}
