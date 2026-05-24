"use client"

import { useState, useRef, useEffect } from "react"
import {
  Check,
  Clapperboard,
  FileText,
  Loader2,
  MessageSquare,
  ScanSearch,
  ScrollText,
  Target,
  Upload,
  AlertTriangle,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StudioShell } from "@/components/studio/studio-shell"
import type {
  AnalyzeResponse, RoleGroup, PersonaFeedback, JudgeRole, FactClaim,
} from "@/lib/types"
import { ROLE_CONFIG, ANALYSIS_SESSION_KEY, RESULT_SESSION_KEY, CONTEXT_SESSION_KEY } from "@/lib/types"
import { priorityPanelClass, scoreBarColor, scoreTextClass } from "@/lib/score-styles"
import { QAPanel } from "@/components/qa-panel"

// ─── Types ────────────────────────────────────────────────────────────────────

type State = "idle" | "analyzing" | "done" | "error"

function StepBadge({ n }: { n: number }) {
  return (
    <span className="text-[10px] font-bold bg-primary text-primary-foreground w-5 h-5 rounded-sm flex items-center justify-center shrink-0">
      {n}
    </span>
  )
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
          <Loader2 className="size-4 text-primary animate-spin" />
          <span className="text-sm font-medium">{progress.label}</span>
        </div>
        <span className="text-sm tabular-nums text-muted-foreground">{timeStr}</span>
      </div>
      <div className="w-full bg-muted/80 rounded-sm h-2 overflow-hidden border border-border/60">
        <div
          className="h-full bg-primary rounded-sm transition-all duration-500 ease-out shadow-[0_0_12px_oklch(0.78_0.14_85/0.5)]"
          style={{ width: `${progress.pct}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground text-right tabular-nums">{progress.pct}%</p>
    </div>
  )
}

// ─── Two-step upload wizard ───────────────────────────────────────────────────

function UploadZone({ onSubmit, isLoading, state, progress }: {
  onSubmit: (video: File, contextText: string, contextPdf: File | null) => void
  isLoading: boolean
  state: State
  progress: ProgressState
}) {
  const [step, setStep] = useState<1 | 2>(1)
  const [contextText, setContextText] = useState(() => {
    try { return sessionStorage.getItem(CONTEXT_SESSION_KEY) ?? "" } catch { return "" }
  })
  const [contextPdf, setContextPdf] = useState<File | null>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const pdfInputRef = useRef<HTMLInputElement>(null)

  function handleContextChange(val: string) {
    setContextText(val)
    try { sessionStorage.setItem(CONTEXT_SESSION_KEY, val) } catch { /* ignore */ }
  }

  function handleVideoSelect(file: File) {
    onSubmit(file, contextText, contextPdf)
  }

  if (isLoading) {
    return (
      <div className="studio-stage rounded-md border border-primary/30 bg-card/80 backdrop-blur-sm px-8 py-10 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="live-badge">Live</span>
          <p className="font-display text-2xl tracking-wide text-foreground uppercase">
            Judges deliberating
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          Your pitch is on stage — AI judges are scoring delivery, claims, and strategy.
        </p>
        <AnalyzingIndicator progress={progress} />
      </div>
    )
  }

  const statusBanner = state === "error"
    ? <p className="text-sm text-destructive text-center">Something went wrong — try again</p>
    : null

  // ── Step 1: Context ──
  if (step === 1) {
    return (
      <div className="space-y-4">
        {statusBanner}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <StepBadge n={1} />
              <p className="font-medium text-sm">Add evaluation context <span className="text-muted-foreground font-normal">(optional)</span></p>
            </div>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">01 / 02</span>
          </div>
          <p className="text-xs text-muted-foreground pl-7">
            Paste competition rules, judging criteria, or any background info. Judges will score against these standards instead of generic ones.
          </p>
        </div>

        <textarea
          value={contextText}
          onChange={e => handleContextChange(e.target.value)}
          placeholder="e.g. This is a healthcare startup competition. Judges will evaluate on clinical viability, regulatory pathway, and patient impact..."
          className="w-full h-32 text-sm border border-border rounded-md p-3 resize-none focus:outline-none focus:ring-1 focus:ring-primary bg-card/60"
        />

        <div className="flex items-center gap-3">
          <button
            onClick={() => pdfInputRef.current?.click()}
            className="flex items-center gap-2 text-xs border border-border hover:border-primary px-3 py-2 rounded-md transition-colors"
          >
            <FileText className="size-3.5" />
            {contextPdf ? contextPdf.name : "Upload PDF"}
          </button>
          {contextPdf && (
            <button onClick={() => setContextPdf(null)} className="text-xs text-muted-foreground hover:text-destructive transition-colors">
              Remove
            </button>
          )}
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) setContextPdf(f) }}
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            onClick={() => setStep(2)}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Skip →
          </button>
          <button
            onClick={() => setStep(2)}
            className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-2.5 rounded-md transition-colors text-sm uppercase tracking-wide"
          >
            Next: Upload video
          </button>
        </div>
      </div>
    )
  }

  // ── Step 2: Video ──
  return (
    <div className="space-y-4">
      {statusBanner}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <StepBadge n={2} />
          <p className="font-medium text-sm">Upload your pitch video</p>
        </div>
        <div className="flex items-center gap-3">
          {(contextText.trim() || contextPdf) && (
            <span className="text-xs text-score-high flex items-center gap-1">
              <Check className="size-3" /> Context added
            </span>
          )}
          <button onClick={() => setStep(1)} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← Edit context
          </button>
          <span className="text-xs uppercase tracking-widest text-muted-foreground">02 / 02</span>
        </div>
      </div>

      <div
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleVideoSelect(f) }}
        onDragOver={e => e.preventDefault()}
        onClick={() => videoInputRef.current?.click()}
        className="studio-stage border-2 border-dashed border-primary/40 hover:border-primary rounded-md p-14 text-center transition-all cursor-pointer group"
      >
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleVideoSelect(f) }}
        />
        <div className="space-y-4 flex flex-col items-center">
          <div className="rounded-full border border-primary/50 bg-primary/10 p-4 group-hover:bg-primary/20 transition-colors">
            <Clapperboard className="size-10 text-primary" strokeWidth={1.25} />
          </div>
          <p className="font-display text-2xl uppercase tracking-wide text-foreground">
            Drop your pitch reel
          </p>
          <p className="text-sm text-muted-foreground">MP4, WebM, MOV · max 200MB</p>
        </div>
      </div>
    </div>
  )
}

// ─── Fact check view ─────────────────────────────────────────────────────────

function verdictStyle(verdict: FactClaim["verdict"]) {
  return {
    verified: { panel: "border-score-high/40 bg-score-high/10", badge: "bg-score-high/20 text-score-high", icon: "✓" },
    partial: { panel: "border-score-mid/40 bg-score-mid/10", badge: "bg-score-mid/20 text-score-mid", icon: "~" },
    unverified: { panel: "border-border bg-muted/40", badge: "bg-muted text-muted-foreground", icon: "?" },
    disputed: { panel: "border-score-low/40 bg-score-low/10", badge: "bg-score-low/20 text-score-low", icon: "✗" },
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
      <Card className={
        counts.disputed > 0 ? "border-score-low/50 bg-score-low/10"
          : counts.partial > 0 ? "border-score-mid/50 bg-score-mid/10"
            : "border-score-high/50 bg-score-high/10"
      }>
        <CardContent className="pt-4 pb-4 flex items-center gap-4">
          <AlertTriangle className={`size-6 shrink-0 ${counts.disputed > 0 || counts.partial > 0 ? "text-score-mid" : "text-score-high"}`} />
          <div className="flex-1">
            <p className="text-sm font-medium leading-relaxed">{data.summary}</p>
          </div>
          <div className="flex gap-2 shrink-0 flex-wrap justify-end">
            {counts.verified > 0 && <span className="text-xs px-2 py-1 rounded-sm border border-score-high/40 bg-score-high/15 text-score-high">✓ {counts.verified}</span>}
            {counts.partial > 0 && <span className="text-xs px-2 py-1 rounded-sm border border-score-mid/40 bg-score-mid/15 text-score-mid">~ {counts.partial}</span>}
            {counts.disputed > 0 && <span className="text-xs px-2 py-1 rounded-sm border border-score-low/40 bg-score-low/15 text-score-low">✗ {counts.disputed}</span>}
            {counts.unverified > 0 && <span className="text-xs px-2 py-1 rounded-sm border border-border bg-muted/50 text-muted-foreground">? {counts.unverified}</span>}
          </div>
        </CardContent>
      </Card>

      {/* Individual claims */}
      <div className="space-y-2">
        {data.claims.map((claim, i) => {
          const style = verdictStyle(claim.verdict)
          return (
            <div key={i} className={`rounded-md border p-3 ${style.panel}`}>
              <div className="flex items-start gap-3">
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 ${style.badge}`}>
                  {style.icon} {claim.verdict}
                </span>
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-medium">&ldquo;{claim.claim}&rdquo;</p>
                  {claim.found_value && (
                    <p className="text-xs">
                      <span className="text-muted-foreground">Sources report: </span>
                      <span className="font-medium">{claim.found_value}</span>
                    </p>
                  )}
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
  const color = scoreBarColor(score)

  return (
    <div className="relative w-20 h-20 flex items-center justify-center">
      <svg className="absolute inset-0 -rotate-90" width="80" height="80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="oklch(0.22 0.04 265)" strokeWidth="6" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
      </svg>
      <div className="text-center">
        <span className={`text-lg font-bold tabular-nums ${scoreTextClass(score)}`}>{score}</span>
        <span className="text-xs text-muted-foreground">/10</span>
      </div>
    </div>
  )
}

// ─── Persona card ─────────────────────────────────────────────────────────────

function PersonaCard({ persona }: { persona: PersonaFeedback }) {
  return (
    <Card className="border-border/80 bg-card/90">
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
              <span className={`text-xs font-bold tabular-nums ${scoreTextClass(c.score)}`}>{c.score}/10</span>
            </div>
            <div className="w-full bg-muted/80 rounded-sm h-1.5 overflow-hidden">
              <div
                className="h-full rounded-sm transition-all"
                style={{
                  width: `${c.score * 10}%`,
                  backgroundColor: scoreBarColor(c.score),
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
              text-sm px-3 py-1.5 rounded-sm border transition-all
              ${activeIdx === i
                ? "bg-primary text-primary-foreground border-primary shadow-[0_0_16px_oklch(0.78_0.14_85/0.25)]"
                : "bg-card/60 border-border hover:border-primary/60 hover:text-primary"
              }
            `}
          >
            <span className="mr-1">{p.emoji}</span>{p.name}
            <span className={`ml-1.5 text-xs font-bold tabular-nums ${activeIdx === i ? "text-primary-foreground/80" : scoreTextClass(p.score)}`}>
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
  const [displayScore, setDisplayScore] = useState(0)

  useEffect(() => {
    const target = data.overall_score
    let frame = 0
    const steps = 24
    const id = setInterval(() => {
      frame++
      setDisplayScore(Math.round((target * frame) / steps * 10) / 10)
      if (frame >= steps) {
        setDisplayScore(target)
        clearInterval(id)
      }
    }, 28)
    return () => clearInterval(id)
  }, [data.overall_score])

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden border-primary/40 bg-card studio-stage">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/15 via-transparent to-transparent pointer-events-none" />
        <CardContent className="relative pt-6 pb-6 flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <div className="shrink-0">
            <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground mb-1">Verdict</p>
            <p className={`font-display text-7xl leading-none tabular-nums animate-score-reveal ${scoreTextClass(data.overall_score)}`}>
              {displayScore}
            </p>
            <p className="text-xs text-muted-foreground mt-1">out of 10</p>
          </div>
          <Separator orientation="vertical" className="hidden sm:block h-16 bg-border" />
          <p className="text-base leading-relaxed text-foreground/90 italic border-l-2 border-primary/50 pl-4 sm:pl-0 sm:border-l-0 sm:border-none">
            &ldquo;{data.one_line_verdict}&rdquo;
          </p>
        </CardContent>
      </Card>

      {weaknesses.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest mb-3 text-score-low">Areas to improve</h3>
          <div className="space-y-2">
            {weaknesses.map((item, i) => (
              <div key={i} className={`rounded-md border p-3 ${priorityPanelClass(item.priority)}`}>
                <div className="space-y-2"><p className="text-sm">{item.point}</p><div className="flex gap-1 flex-wrap">
                  {item.raised_by.map((j, ji) => (
                    <span key={`${j}-${ji}`} className="text-xs px-1.5 py-0.5 rounded-sm bg-background/40 border border-border/60">{j}</span>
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
          <h3 className="text-xs font-semibold uppercase tracking-widest mb-3 text-score-high">What&apos;s working</h3>
          <div className="space-y-2">
            {strengths.map((item, i) => (
              <div key={i} className={`rounded-md border p-3 ${priorityPanelClass(item.priority)}`}>
                <div className="space-y-2"><p className="text-sm">{item.point}</p><div className="flex gap-1 flex-wrap">
                  {item.raised_by.map((j, ji) => (
                    <span key={`${j}-${ji}`} className="text-xs px-1.5 py-0.5 rounded-sm bg-background/40 border border-border/60">{j}</span>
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
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-primary">Session complete</p>
          <p className="font-display text-2xl uppercase tracking-wide text-foreground">The verdict is in</p>
        </div>
        <button
          onClick={onReset}
          className="flex items-center gap-1.5 text-xs border border-border hover:border-primary px-3 py-2 rounded-md transition-colors shrink-0"
        >
          <Upload className="size-3.5" />
          New pitch
        </button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-8 items-start">
        <div className="lg:sticky lg:top-6 space-y-4">
          {videoUrl ? (
            <div className="w-full rounded-md overflow-hidden bg-black studio-stage ring-1 ring-primary/30">
              <video src={videoUrl} controls className="w-full block aspect-video object-contain" />
            </div>
          ) : (
            <div
              onClick={() => reselectRef.current?.click()}
              className="w-full rounded-md border-2 border-dashed border-primary/30 hover:border-primary bg-card/50 transition-colors cursor-pointer py-12 text-center space-y-3 studio-stage"
            >
              <input
                ref={reselectRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) onReselect(f) }}
              />
              <Clapperboard className="size-8 text-primary mx-auto" />
              <p className="text-sm font-medium">Re-attach your pitch video</p>
              <p className="text-xs text-muted-foreground px-6">Results are saved — select the same file to replay</p>
            </div>
          )}

          <Card className="bg-card/80 border-border/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2 uppercase tracking-wide">
                <ScrollText className="size-4 text-primary" />
                Transcript
                <div className="flex gap-1 flex-wrap ml-auto">
                  {analysis.end_user_types.map(t => (
                    <Badge key={t} variant="secondary" className="text-[10px] font-normal">{t}</Badge>
                  ))}
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-muted-foreground italic max-h-48 overflow-y-auto">
                &ldquo;{analysis.transcript}&rdquo;
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0">
          <Tabs defaultValue="feedback">
            <TabsList className="w-full bg-card/60 border border-border/60 p-1 h-auto">
              <TabsTrigger value="feedback" className="flex-1 gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <MessageSquare className="size-3.5" />
                Feedback
              </TabsTrigger>
              <TabsTrigger value="qa" className="flex-1 gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Target className="size-3.5" />
                Q&amp;A
              </TabsTrigger>
            </TabsList>

            <TabsContent value="feedback" className="mt-4">
              <Tabs defaultValue="summary">
                <TabsList className="w-full flex-wrap h-auto gap-1 bg-transparent p-0">
                  <TabsTrigger value="summary" className="gap-1 text-xs sm:text-sm">
                    <FileText className="size-3.5" />
                    Summary
                  </TabsTrigger>
                  <TabsTrigger value="factcheck" className="gap-1 text-xs sm:text-sm">
                    <ScanSearch className="size-3.5" />
                    Fact check
                  </TabsTrigger>
                  {roles.map(g => (
                    <TabsTrigger key={g.role} value={g.role} className="gap-1 text-xs sm:text-sm">
                      <span>{ROLE_CONFIG[g.role].emoji}</span>
                      {ROLE_CONFIG[g.role].label}
                      <span className={`ml-0.5 text-xs font-bold tabular-nums ${scoreTextClass(g.avg_score)}`}>{g.avg_score}</span>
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

            <TabsContent value="qa" className="mt-4">
              <QAPanel analysis={analysis} activeRoles={activeRoles} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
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
    sessionStorage.removeItem(CONTEXT_SESSION_KEY)
  }

  async function handleSubmit(file: File, contextText: string, contextPdf: File | null) {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setError(null)
    setResult(null)
    setVideoUrl(URL.createObjectURL(file))
    setState("analyzing")
    setProgress({ label: contextPdf ? "Reading context document…" : "Uploading video…", pct: 5 })

    const formData = new FormData()
    formData.append("video", file)
    if (contextText.trim()) formData.append("contextText", contextText.trim())
    if (contextPdf) formData.append("contextPdf", contextPdf)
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

  const showParticles = state !== "done"

  return (
    <StudioShell showParticles={showParticles}>
      <main className="min-h-screen text-foreground">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
          {state !== "done" && (
            <header className="space-y-4 border-b border-border/50 pb-10">
              <div className="flex flex-wrap items-center gap-3">
                {state === "analyzing" && <span className="live-badge">Live</span>}
                <span className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                  Pitch intelligence
                </span>
              </div>
              <h1 className="font-display text-6xl sm:text-7xl md:text-8xl leading-[0.9] tracking-wide text-primary uppercase">
                Shark Room
              </h1>
              <p className="text-lg text-muted-foreground max-w-xl">
                Upload your pitch reel. Face AI judges, grounded fact-checks, and live Q&amp;A — Shark Tank energy, no fluff.
              </p>
            </header>
          )}

          {state !== "done" && (
            <div className="max-w-2xl">
              <UploadZone onSubmit={handleSubmit} isLoading={state === "analyzing"} state={state} progress={progress} />
            </div>
          )}

          {state === "error" && error && (
            <Card className="max-w-2xl border-destructive/50 bg-destructive/10">
              <CardContent className="pt-4 flex gap-2">
                <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-sm text-destructive">{error}</p>
              </CardContent>
            </Card>
          )}

          {state === "done" && result && (
            <Results data={result} videoUrl={videoUrl} onReselect={handleReselect} onReset={handleReset} />
          )}
        </div>
      </main>
    </StudioShell>
  )
}
