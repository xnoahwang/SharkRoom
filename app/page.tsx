"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type {
  AnalyzeResponse, RoleGroup, PersonaFeedback, FeedbackItem, JudgeRole, FactClaim,
} from "@/lib/types"
import { ROLE_CONFIG, ANALYSIS_SESSION_KEY, RESULT_SESSION_KEY } from "@/lib/types"
import { QAPanel } from "@/components/qa-panel"

// ─── Types ────────────────────────────────────────────────────────────────────

type State = "idle" | "analyzing" | "done" | "error"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function priorityColor(priority: FeedbackItem["priority"]) {
  return {
    high: "bg-red-100 text-red-800 border-red-200",
    medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
    low: "bg-green-100 text-green-800 border-green-200",
  }[priority]
}

function scoreColor(score: number) {
  if (score >= 7) return "text-green-600"
  if (score >= 5) return "text-yellow-600"
  return "text-red-600"
}

// ─── Progress timer ───────────────────────────────────────────────────────────

// ─── Progress indicator ───────────────────────────────────────────────────────

interface ProgressState {
  label: string
  pct: number
}

function AnalyzingIndicator({ progress }: { progress: ProgressState }) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])
  const mins = Math.floor(elapsed / 60)
  const secs = elapsed % 60
  const timeStr = mins > 0 ? `${mins}m ${secs.toString().padStart(2, "0")}s` : `${secs}s`

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl animate-spin" style={{ animationDuration: "2s" }}>⚙️</span>
          <span className="text-sm font-medium">{progress.label}</span>
        </div>
        <span className="text-sm tabular-nums text-muted-foreground">{timeStr}</span>
      </div>
      <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
          style={{ width: `${progress.pct}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground text-right">{progress.pct}%</p>
    </div>
  )
}

// ─── Upload zone ──────────────────────────────────────────────────────────────

function UploadZone({ onFile, isLoading, state, progress }: {
  onFile: (f: File) => void
  isLoading: boolean
  state: State
  progress: ProgressState
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) onFile(file)
  }

  if (isLoading) {
    return (
      <div className="border-2 border-dashed border-muted rounded-xl px-10 py-8 space-y-4">
        <div className="text-center">
          <p className="font-medium text-lg">Analyzing your pitch…</p>
          <p className="text-sm text-muted-foreground mt-1">Sit tight — judges are reviewing your video</p>
        </div>
        <AnalyzingIndicator progress={progress} />
      </div>
    )
  }

  const statusText = {
    idle: "Drop your pitch video here",
    done: "Analysis complete — upload another video",
    error: "Something went wrong — try again",
  }[state as "idle" | "done" | "error"] ?? "Drop your pitch video here"

  return (
    <div
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      onClick={() => inputRef.current?.click()}
      className="border-2 border-dashed border-border hover:border-primary hover:bg-primary/5 rounded-xl p-12 text-center transition-colors cursor-pointer"
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f) }}
      />
      <div className="space-y-3">
        <div className="text-4xl">🎬</div>
        <p className="font-medium">{statusText}</p>
        <p className="text-sm text-muted-foreground">MP4, WebM, MOV · max 200MB</p>
      </div>
    </div>
  )
}

// ─── Fact check view ─────────────────────────────────────────────────────────

function verdictStyle(verdict: FactClaim["verdict"]) {
  return {
    verified: { bg: "bg-green-50 border-green-200", badge: "bg-green-100 text-green-800", icon: "✓" },
    partial: { bg: "bg-yellow-50 border-yellow-200", badge: "bg-yellow-100 text-yellow-800", icon: "~" },
    unverified: { bg: "bg-gray-50 border-gray-200", badge: "bg-gray-100 text-gray-700", icon: "?" },
    disputed: { bg: "bg-red-50 border-red-200", badge: "bg-red-100 text-red-800", icon: "✗" },
  }[verdict]
}

function FactCheckView({ data }: { data: AnalyzeResponse["factCheck"] }) {
  if (data.claims.length === 0) {
    return (
      <Card>
        <CardContent className="pt-4 pb-4">
          <p className="text-sm text-muted-foreground">{data.summary}</p>
        </CardContent>
      </Card>
    )
  }

  const counts = {
    verified: data.claims.filter(c => c.verdict === "verified").length,
    partial: data.claims.filter(c => c.verdict === "partial").length,
    unverified: data.claims.filter(c => c.verdict === "unverified").length,
    disputed: data.claims.filter(c => c.verdict === "disputed").length,
  }

  return (
    <div className="space-y-4">
      {/* Summary banner */}
      <Card className={counts.disputed > 0 ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}>
        <CardContent className="pt-4 pb-4 flex items-center gap-4">
          <span className="text-2xl">{counts.disputed > 0 ? "⚠️" : "✅"}</span>
          <div className="flex-1">
            <p className="text-sm font-medium">{data.summary}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {counts.verified > 0 && <span className="text-xs px-2 py-1 rounded-full bg-green-100 text-green-800">✓ {counts.verified} verified</span>}
            {counts.partial > 0 && <span className="text-xs px-2 py-1 rounded-full bg-yellow-100 text-yellow-800">~ {counts.partial} partial</span>}
            {counts.disputed > 0 && <span className="text-xs px-2 py-1 rounded-full bg-red-100 text-red-800">✗ {counts.disputed} disputed</span>}
            {counts.unverified > 0 && <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700">? {counts.unverified} unverified</span>}
          </div>
        </CardContent>
      </Card>

      {/* Individual claims */}
      <div className="space-y-2">
        {data.claims.map((claim, i) => {
          const style = verdictStyle(claim.verdict)
          return (
            <div key={i} className={`rounded-lg border p-3 ${style.bg}`}>
              <div className="flex items-start gap-3">
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${style.badge}`}>
                  {style.icon} {claim.verdict}
                </span>
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium">&ldquo;{claim.claim}&rdquo;</p>
                  <p className="text-xs text-muted-foreground">{claim.explanation}</p>
                  {claim.source && (
                    <a href={claim.source} target="_blank" rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline truncate block">
                      {claim.source}
                    </a>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Score ring ───────────────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number }) {
  const r = 28
  const circ = 2 * Math.PI * r
  const dash = (Math.min(score, 10) / 10) * circ
  const color = score >= 7 ? "#16a34a" : score >= 5 ? "#ca8a04" : "#dc2626"

  return (
    <div className="relative w-20 h-20 flex items-center justify-center">
      <svg className="absolute inset-0 -rotate-90" width="80" height="80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#e5e7eb" strokeWidth="6" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
      </svg>
      <div className="text-center">
        <span className={`text-lg font-bold ${scoreColor(score)}`}>{score}</span>
        <span className="text-xs text-muted-foreground">/10</span>
      </div>
    </div>
  )
}

// ─── Persona card ─────────────────────────────────────────────────────────────

function PersonaCard({ persona }: { persona: PersonaFeedback }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{persona.emoji}</span>
            <div>
              <CardTitle className="text-base">{persona.name}</CardTitle>
            </div>
          </div>
          <ScoreRing score={persona.score} />
        </div>
        <p className="text-xs text-muted-foreground mt-1 italic">
          &ldquo;{persona.top_concern}&rdquo;
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {persona.criteria.map((c, i) => (
          <div key={i} className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">{c.criterion}</span>
              <span className={`text-xs font-bold tabular-nums ${scoreColor(c.score)}`}>{c.score}/10</span>
            </div>
            <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${c.score * 10}%`,
                  backgroundColor: c.score >= 7 ? "#16a34a" : c.score >= 5 ? "#ca8a04" : "#dc2626",
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">{c.feedback}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ─── Role group view ──────────────────────────────────────────────────────────

function RoleGroupView({ group }: { group: RoleGroup }) {
  const [activeIdx, setActiveIdx] = useState(0)
  const active = group.personas[activeIdx]

  return (
    <div className="space-y-4">
      {/* Persona switcher */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">View:</span>
        {group.personas.map((p, i) => (
          <button
            key={p.id}
            onClick={() => setActiveIdx(i)}
            className={`
              text-sm px-3 py-1.5 rounded-full border transition-all
              ${activeIdx === i
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background border-border hover:border-primary hover:text-primary"
              }
            `}
          >
            {p.emoji} {p.name}
            <span className={`ml-1.5 text-xs font-bold ${activeIdx === i ? "text-primary-foreground/80" : scoreColor(p.score)}`}>
              {p.score}
            </span>
          </button>
        ))}
      </div>

      {/* Active persona card */}
      {active && <PersonaCard persona={active} />}
    </div>
  )
}

// ─── Consolidated view ────────────────────────────────────────────────────────

function ConsolidatedView({ data }: { data: AnalyzeResponse["consolidated"] }) {
  const weaknesses = data.items.filter(i => i.type === "weakness")
  const strengths = data.items.filter(i => i.type === "strength")

  return (
    <div className="space-y-6">
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="pt-5 flex items-center gap-6">
          <div className="text-center shrink-0">
            <p className={`text-4xl font-bold ${scoreColor(data.overall_score)}`}>{data.overall_score}</p>
            <p className="text-xs text-muted-foreground">/ 10</p>
          </div>
          <Separator orientation="vertical" className="h-12" />
          <p className="text-sm leading-relaxed">{data.one_line_verdict}</p>
        </CardContent>
      </Card>

      {weaknesses.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-3 text-red-700">Areas to Improve</h3>
          <div className="space-y-2">
            {weaknesses.map((item, i) => (
              <div key={i} className={`rounded-lg border p-3 ${priorityColor(item.priority)}`}>
                <div className="space-y-2"><p className="text-sm">{item.point}</p><div className="flex gap-1 flex-wrap">
                  {item.raised_by.map((j, ji) => (
                    <span key={`${j}-${ji}`} className="text-xs px-1.5 py-0.5 rounded bg-white/60 border border-current/20">{j}</span>
                  ))}
                </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {strengths.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-3 text-green-700">What&apos;s Working</h3>
          <div className="space-y-2">
            {strengths.map((item, i) => (
              <div key={i} className={`rounded-lg border p-3 ${priorityColor(item.priority)}`}>
                <div className="space-y-2"><p className="text-sm">{item.point}</p><div className="flex gap-1 flex-wrap">
                  {item.raised_by.map((j, ji) => (
                    <span key={`${j}-${ji}`} className="text-xs px-1.5 py-0.5 rounded bg-white/60 border border-current/20">{j}</span>
                  ))}
                </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Results ──────────────────────────────────────────────────────────────────

function Results({ data, videoUrl, onReselect, onReset }: {
  data: AnalyzeResponse
  videoUrl: string | null
  onReselect: (file: File) => void
  onReset: () => void
}) {
  const { analysis, roles, consolidated, factCheck } = data
  const reselectRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    sessionStorage.setItem(ANALYSIS_SESSION_KEY, JSON.stringify(analysis))
    sessionStorage.setItem(RESULT_SESSION_KEY, JSON.stringify(data))
  }, [analysis, data])

  const activeRoles = roles.map(r => r.role) as JudgeRole[]

  return (
    <div className="space-y-8">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Analysis complete</p>
        <button
          onClick={onReset}
          className="text-xs border border-border hover:border-primary px-3 py-1.5 rounded-lg transition-colors"
        >
          ↑ Upload new video
        </button>
      </div>

      {/* Video player or re-select prompt */}
      {videoUrl ? (
        <div className="w-full rounded-xl overflow-hidden bg-black">
          <video src={videoUrl} controls className="w-full block" />
        </div>
      ) : (
        <div
          onClick={() => reselectRef.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-border hover:border-primary bg-muted/30 hover:bg-primary/5 transition-colors cursor-pointer py-10 text-center space-y-2"
        >
          <input
            ref={reselectRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) onReselect(f) }}
          />
          <p className="text-2xl">🎬</p>
          <p className="text-sm font-medium">Video unavailable after page refresh</p>
          <p className="text-xs text-muted-foreground">Click to re-select the same video file to replay it — your analysis results are still here</p>
        </div>
      )}

      {/* Transcript */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            📝 Transcript
            <div className="flex gap-1 flex-wrap">
              {analysis.end_user_types.map(t => (
                <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>
              ))}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed text-muted-foreground italic">
            &ldquo;{analysis.transcript}&rdquo;
          </p>
        </CardContent>
      </Card>

      {/* Feedback / Q&A tabs */}
      <Tabs defaultValue="feedback">
        <TabsList className="w-full">
          <TabsTrigger value="feedback" className="flex-1">💬 Feedback</TabsTrigger>
          <TabsTrigger value="qa" className="flex-1">🎯 Q&amp;A</TabsTrigger>
        </TabsList>

        {/* Feedback tab */}
        <TabsContent value="feedback" className="mt-4">
          <Tabs defaultValue="summary">
            <TabsList className="w-full flex-wrap h-auto gap-1">
              <TabsTrigger value="summary" className="flex-1">📋 Summary</TabsTrigger>
              <TabsTrigger value="factcheck" className="flex-1">🔍 Fact Check</TabsTrigger>
              {roles.map(g => (
                <TabsTrigger key={g.role} value={g.role} className="flex-1">
                  {ROLE_CONFIG[g.role].emoji} {ROLE_CONFIG[g.role].label}
                  <span className={`ml-1.5 text-xs font-bold ${scoreColor(g.avg_score)}`}>{g.avg_score}</span>
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="summary" className="mt-4">
              <ConsolidatedView data={consolidated} />
            </TabsContent>

            <TabsContent value="factcheck" className="mt-4">
              <FactCheckView data={factCheck} />
            </TabsContent>

            {roles.map(g => (
              <TabsContent key={g.role} value={g.role} className="mt-4">
                <RoleGroupView group={g} />
              </TabsContent>
            ))}
          </Tabs>
        </TabsContent>

        {/* Q&A tab */}
        <TabsContent value="qa" className="mt-4">
          <QAPanel analysis={analysis} activeRoles={activeRoles} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Home() {
  const [state, setState] = useState<State>("idle")
  const [result, setResult] = useState<AnalyzeResponse | null>(null)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressState>({ label: "Uploading video…", pct: 5 })

  // Restore from sessionStorage on mount
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(RESULT_SESSION_KEY)
      if (saved) {
        setResult(JSON.parse(saved))
        setState("done")
        // videoUrl stays null — user will see re-select prompt
      }
    } catch { /* ignore */ }
  }, [])

  function handleReselect(file: File) {
    // Just restore the video URL, don't re-analyze
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setVideoUrl(URL.createObjectURL(file))
  }

  function handleReset() {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setVideoUrl(null)
    setResult(null)
    setState("idle")
    sessionStorage.removeItem(RESULT_SESSION_KEY)
    sessionStorage.removeItem(ANALYSIS_SESSION_KEY)
  }

  async function handleFile(file: File) {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setError(null)
    setResult(null)
    setVideoUrl(URL.createObjectURL(file))
    setState("analyzing")
    setProgress({ label: "Uploading video…", pct: 5 })

    const formData = new FormData()
    formData.append("video", file)

    try {
      const res = await fetch("/api/analyze", { method: "POST", body: formData })
      if (!res.ok || !res.body) throw new Error("Request failed")

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ""

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split("\n")
        buf = lines.pop() ?? ""
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue
          const json = line.slice(6).trim()
          if (!json) continue
          const event = JSON.parse(json)
          if (event.type === "progress") {
            setProgress({ label: event.label, pct: event.pct })
          } else if (event.type === "done") {
            setResult(event.data)
            setState("done")
          } else if (event.type === "error") {
            throw new Error(event.message)
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
      setState("error")
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-10">
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">🦈 Shark Room</h1>
          <p className="text-muted-foreground text-lg">
            Upload your pitch video. Get honest feedback from AI judges.
          </p>
        </div>

        <Separator />

        {state !== "done" && (
          <UploadZone onFile={handleFile} isLoading={state === "analyzing"} state={state} progress={progress} />
        )}

        {state === "error" && error && (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="pt-4">
              <p className="text-sm text-destructive">❌ {error}</p>
            </CardContent>
          </Card>
        )}

        {state === "done" && result && (
          <Results data={result} videoUrl={videoUrl} onReselect={handleReselect} onReset={handleReset} />
        )}
      </div>
    </main>
  )
}
