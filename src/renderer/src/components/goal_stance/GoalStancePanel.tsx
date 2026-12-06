import { useMemo } from "react"
import { Target, Users } from "lucide-react"
import { Panel, EmptyState } from "../ui"
import { engine } from "../../lib/ipc"
import { useLive } from "../../lib/useLive"
import { cn } from "../../lib/cn"

interface GoalEntry {
  id: string
  target: string
  category: "goal"
  notes?: string
  createdAt?: number
  updatedAt?: number
}

interface StanceEntry {
  id: string
  target: string
  category: "stance"
  notes?: string
  createdAt?: number
  updatedAt?: number
}

interface ArcEntry {
  id: string
  target: string
  category: "arc"
  notes?: string
  createdAt?: number
  updatedAt?: number
}

type RelationshipEntry = GoalEntry | StanceEntry | ArcEntry

function useGoalUpdates(sessionId: string) {
  return useLive(
    () => engine("safety.goalUpdates.get", { sessionId }),
    "safety.goalUpdates"
  )
}

function formatTimestamp(ts: number | undefined): string {
  if (!ts) return ""
  const date = new Date(ts)
  return date.toLocaleDateString() + " " + date.toLocaleTimeString()
}

export function GoalStancePanel({ sessionId }: { sessionId: string | null }) {
  const updates = useGoalUpdates(sessionId ?? "default")
  const goals: GoalEntry[] = useMemo(() => {
    return (updates?.goals ?? []) as GoalEntry[]
  }, [updates])

  const stances: StanceEntry[] = useMemo(() => {
    return (updates?.stances ?? []) as StanceEntry[]
  }, [updates])

  const arcs: ArcEntry[] = useMemo(() => {
    return (updates?.arcs ?? []) as ArcEntry[]
  }, [updates])

  if (!sessionId) {
    return (
      <Panel title="Goal / Stance Viewer" aside="Tabletop view">
        <EmptyState title="No session selected">
          Select a conversation to view goal and stance information.
        </EmptyState>
      </Panel>
    )
  }

  return (
    <Panel
      title="Goal / Stance Viewer"
      aside="Read-only panel"
      bodyClassName="flex flex-col gap-4 overflow-y-auto p-3"
    >
      {/* Goals */}
      <section>
        <div className="flex items-center gap-2 mb-2">
          <Target className="h-4 w-4 text-dim" />
          <h3 className="font-label text-[10px] caps-12 text-dim">Goals</h3>
          <span className="ml-auto font-ui text-[11px] text-dim">{goals.length}</span>
        </div>
        {goals.length === 0 ? (
          <div className="py-2 text-[12px] text-faint">No goals defined</div>
        ) : (
          <div className="flex flex-col gap-2">
            {goals.map((goal) => (
              <div
                key={goal.id}
                className="flex flex-col gap-1 rounded border border-line/40 p-2.5 bg-tint-cyan/5"
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <div className="text-[12px] font-semibold text-ink">
                      {goal.target}
                    </div>
                    {goal.notes && (
                      <div className="text-[11px] text-dim mt-1">
                        {goal.notes}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 pt-2 border-t border-line/30">
                  <span className="text-[10px] text-faint">
                    Updated: {formatTimestamp(goal.updatedAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Stances */}
      <section>
        <div className="flex items-center gap-2 mb-2">
          <Users className="h-4 w-4 text-dim" />
          <h3 className="font-label text-[10px] caps-12 text-dim">Stances</h3>
          <span className="ml-auto font-ui text-[11px] text-dim">{stances.length}</span>
        </div>
        {stances.length === 0 ? (
          <div className="py-2 text-[12px] text-faint">No stances defined</div>
        ) : (
          <div className="flex flex-col gap-2">
            {stances.map((stance) => (
              <div
                key={stance.id}
                className="flex flex-col gap-1 rounded border border-line/40 p-2.5 bg-tint-mint/5"
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <div className="text-[12px] font-semibold text-ink">
                      {stance.target}
                    </div>
                    {stance.notes && (
                      <div className="text-[11px] text-dim mt-1">
                        {stance.notes}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 pt-2 border-t border-line/30">
                  <span className="text-[10px] text-faint">
                    Updated: {formatTimestamp(stance.updatedAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Arcs */}
      <section>
        <div className="flex items-center gap-2 mb-2">
          <div className="h-4 w-4 flex items-center justify-center">
            <div className="h-4 w-4 border-2 border-dashed border-line/40 rounded-full" />
          </div>
          <h3 className="font-label text-[10px] caps-12 text-dim">Arcs</h3>
          <span className="ml-auto font-ui text-[11px] text-dim">{arcs.length}</span>
        </div>
        {arcs.length === 0 ? (
          <div className="py-2 text-[12px] text-faint">No arcs defined</div>
        ) : (
          <div className="flex flex-col gap-2">
            {arcs.map((arc) => (
              <div
                key={arc.id}
                className="flex flex-col gap-1 rounded border border-line/40 p-2.5 bg-tint-purple/5"
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <div className="text-[12px] font-semibold text-ink">
                      {arc.target}
                    </div>
                    {arc.notes && (
                      <div className="text-[11px] text-dim mt-1">
                        {arc.notes}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 pt-2 border-t border-line/30">
                  <span className="text-[10px] text-faint">
                    Created: {formatTimestamp(arc.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </Panel>
  )
}
