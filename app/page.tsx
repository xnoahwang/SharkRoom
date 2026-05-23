"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { AnalyzeResponse, JudgeFeedback, FeedbackItem, PersonaConfig, PersonaId, JudgeRole } from "@/lib/types"
import { PERSONAS, JUDGE_CONFIGS } from "@/lib/types"
import { QAPanel } from "@/components/qa-panel"
import { ANALYSIS_SESSION_KEY } from "@/lib/types"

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

const ESTIMATED_DURATION = 75

function AnalyzingIndicator() {
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const pct = Math.round(Math.min((elapsed / ESTIMATED_DURATION) * 100, 95))
  const mins = Math.floor(elapsed / 60)
  const secs = elapsed % 60
  const timeStr = mins > 0 ? `${mins}m ${secs.toString().padStart(2, "0")}s` : `${secs}s`

  const steps = [
    { label: "Uploading video", threshold: 0 },
    { label: "Processing with Gemini", threshold: 15 },
    { label: "Analyzing content", threshold: 30 },
    { label: "Getting judge feedback", threshold: 50 },
    { label: "Consolidating results", threshold: 70 },
  ]
  const currentStep = [...steps].reverse().find(s => elapsed >= s.threshold)!

  return (
    <div className="space-y-4 py-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl animate-spin" style={{ animationDuration: "2s" }}>⚙️</span>
          <span className="text-sm font-medium">{currentStep.label}…</span>
        </div>
        <span className="text-sm tabular-nums text-muted-foreground">{timeStr}</span>
      </div>
      <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-1000 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground text-right">{pct}%</p>
    </div>
  )
}

// ─── Upload zone ──────────────────────────────────────────────────────────────

function UploadZone({
  onFile,
  isLoading,
  state,
}: {
  onFile: (f: File) => void
  isLoading: boolean
  state: State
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
          <p className="text-sm text-muted-foreground mt-1">
            Sit tight — judges are reviewing your video
          </p>
        </div>
        <AnalyzingIndicator />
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
        <circle
          cx="40" cy="40" r={r} fill="none"
          stroke={color} strokeWidth="6"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="text-center">
        <span className={`text-lg font-bold ${scoreColor(score)}`}>{score}</span>
        <span className="text-xs text-muted-foreground">/10</span>
      </div>
    </div>
  )
}

// ─── Judge card ───────────────────────────────────────────────────────────────

function JudgeCard({ judge, analysis }: { judge: JudgeFeedback; analysis: AnalyzeResponse["analysis"] }) {
  const [personaFeedback, setPersonaFeedback] = useState<string | null>(null)
  const [activePersona, setActivePersona] = useState<PersonaId | null>(null)
  const [loadingPersona, setLoadingPersona] = useState<PersonaId | null>(null)

  const availablePersonas = PERSONAS.filter(p => p.availableFor.includes(judge.role))

  async function handlePersona(persona: PersonaConfig) {
    if (activePersona === persona.id) {
      // toggle off
      setActivePersona(null)
      setPersonaFeedback(null)
      return
    }
    setLoadingPersona(persona.id)
    setActivePersona(persona.id)
    setPersonaFeedback(null)
    try {
      const res = await fetch("/api/persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personaId: persona.id, analysis }),
      })
      const data = await res.json()
      setPersonaFeedback(data.feedback)
    } catch {
      setPersonaFeedback("Failed to load persona feedback.")
    } finally {
      setLoadingPersona(null)
    }
  }

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{judge.emoji}</span>
            <CardTitle className="text-base">{judge.label}</CardTitle>
          </div>
          <ScoreRing score={judge.score} />
        </div>
        <p className="text-xs text-muted-foreground mt-1 italic">
          &ldquo;{judge.top_concern}&rdquo;
        </p>

        {/* Persona buttons */}
        {availablePersonas.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-border">
            <span className="text-xs text-muted-foreground self-center mr-1">Ask as:</span>
            {availablePersonas.map(p => (
              <button
                key={p.id}
                onClick={() => handlePersona(p)}
                disabled={loadingPersona !== null}
                className={`
                  text-xs px-2.5 py-1 rounded-full border transition-all
                  ${activePersona === p.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background border-border hover:border-primary hover:text-primary"
                  }
                  ${loadingPersona === p.id ? "animate-pulse" : ""}
                  disabled:opacity-50 disabled:cursor-not-allowed
                `}
              >
                {p.emoji} {p.name}
              </button>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Persona feedback */}
        {activePersona && (
          <div className="rounded-lg bg-muted/50 border border-border p-4">
            {loadingPersona ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse">
                <span>⏳</span>
                <span>Getting {PERSONAS.find(p => p.id === activePersona)?.name}&apos;s take…</span>
              </div>
            ) : personaFeedback ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-primary mb-2">
                  {PERSONAS.find(p => p.id === activePersona)?.emoji}{" "}
                  {PERSONAS.find(p => p.id === activePersona)?.name} says:
                </p>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{personaFeedback}</p>
              </div>
            ) : null}
          </div>
        )}

        {/* Generic feedback */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-green-700 mb-2">Strengths</p>
          <ul className="space-y-1">
            {judge.strengths.map((s, i) => (
              <li key={i} className="text-sm flex gap-2">
                <span className="text-green-500 mt-0.5 shrink-0">✓</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-red-700 mb-2">Weaknesses</p>
          <ul className="space-y-1">
            {judge.weaknesses.map((w, i) => (
              <li key={i} className="text-sm flex gap-2">
                <span className="text-red-500 mt-0.5 shrink-0">✗</span>
                <span>{w}</span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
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
            <p className={`text-4xl font-bold ${scoreColor(data.overall_score)}`}>
              {data.overall_score}
            </p>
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
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm">{item.point}</p>
                  <div className="flex gap-1 shrink-0 flex-wrap justify-end">
                    {item.raised_by.map(j => (
                      <span key={j} className="text-xs px-1.5 py-0.5 rounded bg-white/60 border border-current/20">
                        {j}
                      </span>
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
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm">{item.point}</p>
                  <div className="flex gap-1 shrink-0 flex-wrap justify-end">
                    {item.raised_by.map(j => (
                      <span key={j} className="text-xs px-1.5 py-0.5 rounded bg-white/60 border border-current/20">
                        {j}
                      </span>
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

function Results({ data, videoUrl }: { data: AnalyzeResponse; videoUrl: string }) {
  const { analysis, judge_feedback, consolidated } = data

  // Persist analysis to sessionStorage for Q&A
  useEffect(() => {
    sessionStorage.setItem(ANALYSIS_SESSION_KEY, JSON.stringify(analysis))
  }, [analysis])

  const activeRoles = judge_feedback.map(j => j.role) as JudgeRole[]

  return (
    <div className="space-y-8">
      {/* Video player */}
      <div className="w-full rounded-xl overflow-hidden bg-black">
        <video src={videoUrl} controls className="w-full block" />
      </div>

      {/* Transcript */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            📝 Transcript
            <Badge variant="secondary">{analysis.end_user_description}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed text-muted-foreground italic">
            &ldquo;{analysis.transcript}&rdquo;
          </p>
        </CardContent>
      </Card>

      {/* Tabs: Feedback / Q&A */}
      <Tabs defaultValue="feedback">
        <TabsList className="w-full">
          <TabsTrigger value="feedback" className="flex-1">💬 Feedback</TabsTrigger>
          <TabsTrigger value="qa" className="flex-1">🎯 Q&amp;A</TabsTrigger>
        </TabsList>

        {/* ── Feedback tab ── */}
        <TabsContent value="feedback" className="mt-4">
          <Tabs defaultValue="consolidated">
            <TabsList className="w-full">
              <TabsTrigger value="consolidated" className="flex-1">📋 Summary</TabsTrigger>
              {judge_feedback.map(j => (
                <TabsTrigger key={j.role} value={j.role} className="flex-1">
                  {j.emoji} {j.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="consolidated" className="mt-4">
              <ConsolidatedView data={consolidated} />
            </TabsContent>

            {judge_feedback.map(j => (
              <TabsContent key={j.role} value={j.role} className="mt-4">
                <JudgeCard judge={j} analysis={analysis} />
              </TabsContent>
            ))}
          </Tabs>
        </TabsContent>

        {/* ── Q&A tab ── */}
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

  async function handleFile(file: File) {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setError(null)
    setResult(null)
    setVideoUrl(URL.createObjectURL(file))
    setState("analyzing")

    const formData = new FormData()
    formData.append("video", file)

    try {
      const res = await fetch("/api/analyze", { method: "POST", body: formData })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? "Unknown error")
      setResult(data)
      setState("done")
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
          <UploadZone onFile={handleFile} isLoading={state === "analyzing"} state={state} />
        )}

        {state === "error" && error && (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="pt-4">
              <p className="text-sm text-destructive">❌ {error}</p>
            </CardContent>
          </Card>
        )}

        {state === "done" && result && videoUrl && (
          <Results data={result} videoUrl={videoUrl} />
        )}
      </div>
    </main>
  )
}
