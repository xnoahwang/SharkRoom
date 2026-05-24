"use client"

import React, { useState, useRef, useEffect } from "react"
import {
  ChevronDown,
  ChevronUp,
  Clapperboard,
  ScanSearch,
  Target,
  Upload,
  MessageSquare,
  Play,
  Users,
  ExternalLink,
  Info,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip"
import { CRITERIA_SOURCES, ROLE_CRITERIA_SOURCES, type CriteriaSource } from "@/lib/criteria-sources"
import type {
  AnalyzeResponse,
  RoleGroup,
  PersonaFeedback,
  JudgeRole,
  FactClaim,
  FactSource,
  FeedbackItem,
  CustomerInsight,
} from "@/lib/types"
import { ROLE_CONFIG, ANALYSIS_SESSION_KEY, RESULT_SESSION_KEY } from "@/lib/types"
import { formatRaisedBy, sortByPriority } from "@/lib/format-judges"
import { scoreBarColor, scoreTextClass } from "@/lib/score-styles"
import { QAPanel } from "@/components/qa-panel"

// ─── Score ring (compact for judge panel) ─────────────────────────────────────

function ScoreRing({ score, size = "md" }: { score: number; size?: "sm" | "md" }) {
  const dim = size === "sm" ? 56 : 72
  const r = size === "sm" ? 20 : 26
  const circ = 2 * Math.PI * r
  const dash = (Math.min(score, 10) / 10) * circ
  const cx = dim / 2

  return (
    <div className="relative flex items-center justify-center" style={{ width: dim, height: dim }}>
      <svg className="absolute inset-0 -rotate-90" width={dim} height={dim}>
        <circle cx={cx} cy={cx} r={r} fill="none" stroke="oklch(0.22 0.04 265)" strokeWidth="5" />
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke={scoreBarColor(score)}
          strokeWidth="5"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
        />
      </svg>
      <span className={`font-bold tabular-nums ${size === "sm" ? "text-base" : "text-xl"} ${scoreTextClass(score)}`}>
        {score}
      </span>
    </div>
  )
}

// ─── Verdict hero (broadcast graphic) ─────────────────────────────────────────

function VerdictHero({
  consolidated,
  roles,
  videoUrl,
  onOpenVideo,
}: {
  consolidated: AnalyzeResponse["consolidated"]
  roles: RoleGroup[]
  videoUrl: string | null
  onOpenVideo: () => void
}) {
  const [displayScore, setDisplayScore] = useState(0)
  const panelAvg =
    roles.length > 0
      ? Math.round((roles.reduce((s, g) => s + g.avg_score, 0) / roles.length) * 10) / 10
      : consolidated.overall_score

  useEffect(() => {
    const target = consolidated.overall_score
    let frame = 0
    const steps = 28
    const id = setInterval(() => {
      frame++
      setDisplayScore(Math.round((target * frame) / steps * 10) / 10)
      if (frame >= steps) {
        setDisplayScore(target)
        clearInterval(id)
      }
    }, 24)
    return () => clearInterval(id)
  }, [consolidated.overall_score])

  return (
    <section className="relative studio-stage rounded-md border border-primary/50 overflow-hidden">
      <div className="absolute inset-0 bg-linear-to-b from-primary/20 via-primary/5 to-transparent pointer-events-none" />
      <div className="relative px-6 sm:px-10 py-8 sm:py-12">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="flex-1 space-y-4 min-w-0">
            <p className="text-label text-primary">
              Final score
            </p>
            <div className="flex items-end gap-4">
              <p
                className={`font-display text-[5.5rem] sm:text-[7rem] leading-none tabular-nums animate-score-reveal ${scoreTextClass(consolidated.overall_score)}`}
              >
                {displayScore}
              </p>
              <p className="text-3xl text-foreground/70 pb-3 font-display">/10</p>
            </div>
            <blockquote className="text-xl sm:text-2xl leading-normal text-foreground max-w-2xl border-l-4 border-primary pl-5">
              {consolidated.one_line_verdict}
            </blockquote>
            <p className="text-secondary">
              {roles.length} judge panels · panel avg {panelAvg}
            </p>
          </div>

          <div className="shrink-0 w-full lg:w-72">
            {videoUrl ? (
              <div className="rounded-md overflow-hidden bg-black ring-2 ring-primary/40 shadow-2xl">
                <video src={videoUrl} controls className="w-full aspect-video object-contain" />
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenVideo}
                className="w-full aspect-video rounded-md border-2 border-dashed border-primary/40 bg-card/60 hover:border-primary flex flex-col items-center justify-center gap-2 transition-colors"
              >
                <Play className="size-8 text-primary" />
                <span className="text-sm font-medium text-foreground/80">
                  Attach pitch video
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

// ─── Judge panel row ──────────────────────────────────────────────────────────

function JudgePanel({
  roles,
  selectedRole,
  onSelectRole,
}: {
  roles: RoleGroup[]
  selectedRole: JudgeRole | null
  onSelectRole: (role: JudgeRole) => void
}) {
  return (
    <section>
      <p className="text-label mb-4">
        The panel
      </p>
      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-thin">
        {roles.map(g => {
          const cfg = ROLE_CONFIG[g.role]
          const active = selectedRole === g.role
          return (
            <button
              key={g.role}
              type="button"
              onClick={() => onSelectRole(g.role)}
              className={`
                snap-start shrink-0 w-34 flex flex-col items-center gap-2.5 p-4 rounded-md border transition-all
                ${active
                  ? "border-primary bg-primary/15 shadow-[0_0_24px_oklch(0.78_0.14_85/0.2)]"
                  : "border-border/80 bg-card/80 hover:border-primary/50"
                }
              `}
            >
              <span className="text-4xl">{cfg.emoji}</span>
              <span className="text-sm font-semibold uppercase tracking-wide text-center leading-snug text-foreground">
                {cfg.label}
              </span>
              <span className={`text-2xl font-bold tabular-nums ${scoreTextClass(g.avg_score)}`}>
                {g.avg_score}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

// ─── Community signals (grounded end-user research) ───────────────────────────

const RESEARCH_QUALITY_LABEL: Record<CustomerInsight["research_quality"], string> = {
  strong: "Strong community signals",
  limited: "Limited online research",
  none: "No community signals found",
}

function CommunitySignals({ insight }: { insight: CustomerInsight }) {
  const badgeClass =
    insight.research_quality === "strong"
      ? "bg-emerald-500/20 text-emerald-200 border-emerald-500/40"
      : insight.research_quality === "limited"
        ? "bg-amber-500/15 text-amber-100 border-amber-500/35"
        : "bg-muted text-muted-foreground border-border"

  return (
    <div className="rounded-md border border-primary/25 bg-primary/5 p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-foreground">
          <Users className="size-5 text-primary shrink-0" />
          <h4 className="font-display text-xl uppercase tracking-wide">Community signals</h4>
        </div>
        <Badge variant="outline" className={`text-xs font-medium ${badgeClass}`}>
          {RESEARCH_QUALITY_LABEL[insight.research_quality]}
        </Badge>
      </div>
      <p className="text-body leading-relaxed">{insight.summary}</p>
      {insight.pain_points.length > 0 && (
        <div className="space-y-2">
          <p className="text-label text-foreground/80">Pain points from forums &amp; reviews</p>
          <ul className="space-y-2">
            {insight.pain_points.map((p, i) => (
              <li key={i} className="text-body flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3">
                <span className="text-primary shrink-0">•</span>
                <span className="flex-1">{p.point}</span>
                {p.source && (
                  <a
                    href={p.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline shrink-0"
                  >
                    Source <ExternalLink className="size-3.5" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {insight.quotes.length > 0 && (
        <div className="space-y-2">
          <p className="text-label text-foreground/80">What people are saying</p>
          {insight.quotes.map((q, i) => (
            <blockquote
              key={i}
              className="border-l-2 border-primary/50 pl-4 text-base italic text-foreground/90"
            >
              &ldquo;{q.text}&rdquo;
              <footer className="not-italic text-sm mt-2">
                <a
                  href={q.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  {q.source_label ?? "View discussion"} →
                </a>
              </footer>
            </blockquote>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Persona detail (single judge) ────────────────────────────────────────────

function PersonaDetail({
  group,
  customerInsights,
}: {
  group: RoleGroup
  customerInsights: CustomerInsight[]
}) {
  const [idx, setIdx] = useState(0)
  const p = group.personas[idx]
  if (!p) return null

  const insight =
    group.role === "end_user"
      ? customerInsights.find(i => i.segment === p.name)
      : undefined

  return (
    <div className="space-y-5 rounded-md border border-border/80 bg-card/90 p-6">
      {insight && <CommunitySignals insight={insight} />}
      <div className="flex flex-wrap items-center gap-2">
        {group.personas.map((persona, i) => (
          <button
            key={persona.id}
            type="button"
            onClick={() => setIdx(i)}
            className={`text-sm px-3 py-2 rounded-sm border transition-colors ${i === idx
              ? "border-primary bg-primary/20 text-primary font-medium"
              : "border-border text-foreground/80 hover:text-foreground hover:border-primary/40"
              }`}
          >
            {persona.emoji} {persona.name}
          </button>
        ))}
      </div>
      <PersonaCard persona={p} />
    </div>
  )
}

function CriteriaSourceInfo({ personaId, role }: { personaId: string; role: string }) {
  const source: CriteriaSource | undefined =
    CRITERIA_SOURCES[personaId] ?? ROLE_CRITERIA_SOURCES[role]
  if (!source) return null

  const [visible, setVisible] = React.useState(false)
  const [pos, setPos] = React.useState({ top: 0, left: 0 })
  const btnRef = React.useRef<HTMLButtonElement>(null)

  function show() {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setPos({ top: r.bottom + 8, left: Math.min(r.left, window.innerWidth - 320) })
    }
    setVisible(true)
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onMouseEnter={show}
        onMouseLeave={() => setVisible(false)}
        className="inline-flex items-center justify-center rounded-full p-1 text-muted-foreground hover:text-primary transition-colors"
        aria-label="Where these criteria came from"
      >
        <Info className="size-3.5" />
      </button>

      {visible && (
        <div
          className="fixed z-200 max-w-xs w-72 rounded-md border border-border/60 bg-popover px-3 py-3 text-xs text-popover-foreground shadow-xl space-y-2 pointer-events-none"
          style={{ top: pos.top, left: pos.left }}
        >
          <p className="font-semibold text-foreground">{source.framework}</p>
          {source.note && (
            <p className="text-[11px] text-muted-foreground italic leading-relaxed">{source.note}</p>
          )}
          <ul className="space-y-1 text-[11px] text-foreground/85 leading-relaxed">
            {source.references.map((r, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-primary shrink-0">•</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function PersonaCard({ persona }: { persona: PersonaFeedback }) {
  return (
    <div className="flex flex-col lg:flex-row gap-8">
      <div className="flex flex-col sm:flex-row lg:flex-col items-start gap-4 shrink-0 lg:w-56">
        <span className="text-5xl">{persona.emoji}</span>
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <p className="text-lg font-semibold text-foreground">{persona.name}</p>
            <CriteriaSourceInfo personaId={persona.id} role={persona.role} />
          </div>
          <ScoreRing score={persona.score} />
          <p className="text-base leading-relaxed text-foreground/90 italic">
            &ldquo;{persona.top_concern}&rdquo;
          </p>
        </div>
      </div>
      <div className="flex-1 space-y-5 min-w-0">
        {persona.criteria.map((c, i) => (
          <div key={i} className="border-b border-border/50 pb-5 last:border-0 last:pb-0">
            <div className="flex justify-between gap-4 mb-2">
              <span className="text-base font-semibold text-foreground">{c.criterion}</span>
              <span className={`text-base font-bold tabular-nums shrink-0 ${scoreTextClass(c.score)}`}>
                {c.score}/10
              </span>
            </div>
            <div className="h-2 bg-muted/80 rounded-sm overflow-hidden mb-3">
              <div
                className="h-full rounded-sm"
                style={{ width: `${c.score * 10}%`, backgroundColor: scoreBarColor(c.score) }}
              />
            </div>
            <p className="text-body">{c.feedback}</p>
          </div>
        ))}

        {persona.tips_to_improve && persona.tips_to_improve.length > 0 && (
          <div className="rounded-md border border-primary/30 bg-primary/5 p-4 mt-4">
            <p className="text-label text-primary mb-3 flex items-center gap-2">
              <Target className="size-4" />
              Tips from {persona.name}
            </p>
            <ul className="space-y-2">
              {persona.tips_to_improve.map((tip, i) => (
                <li key={i} className="text-body flex gap-3">
                  <span className="text-primary shrink-0 font-bold">{i + 1}.</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Kill shots (top 3) ───────────────────────────────────────────────────────

function KillShot({
  n,
  item,
}: {
  n: number
  item: FeedbackItem
}) {
  const [open, setOpen] = useState(false)
  const { label, all } = formatRaisedBy(item.raised_by)

  return (
    <div className="flex gap-4 sm:gap-6 py-4 border-b border-border/60 last:border-0">
      <span className="font-display text-4xl sm:text-5xl text-primary/80 tabular-nums leading-none shrink-0">
        {String(n).padStart(2, "0")}
      </span>
      <div className="flex-1 min-w-0 space-y-2">
        <p className="text-lg sm:text-xl leading-normal text-foreground">{item.point}</p>
        {label && (
          <div>
            <button
              type="button"
              onClick={() => setOpen(o => !o)}
              className="text-sm text-foreground/75 hover:text-primary transition-colors flex items-center gap-1"
            >
              Raised by {label}
              {all.length > 1 && (open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />)}
            </button>
            {open && all.length > 1 && (
              <p className="text-sm text-foreground/80 mt-2 leading-relaxed">
                {all.join(" · ")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function VerdictTab({ consolidated }: { consolidated: AnalyzeResponse["consolidated"] }) {
  const [showAll, setShowAll] = useState(false)
  const weaknesses = sortByPriority(consolidated.items.filter(i => i.type === "weakness"))
  const strengths = sortByPriority(consolidated.items.filter(i => i.type === "strength"))
  const top3 = weaknesses.slice(0, 3)
  const restWeak = weaknesses.slice(3)
  const rest = showAll ? [...restWeak, ...strengths] : []

  return (
    <div className="space-y-8">
      {top3.length > 0 && (
        <section>
          <h2 className="text-label text-score-low mb-3">
            Top kill shots
          </h2>
          <div className="rounded-md border border-score-low/30 bg-score-low/5 px-5 sm:px-8 py-2">
            {top3.map((item, i) => (
              <KillShot key={i} n={i + 1} item={item} />
            ))}
          </div>
        </section>
      )}

      {(restWeak.length > 0 || strengths.length > 0) && (
        <section>
          <button
            type="button"
            onClick={() => setShowAll(v => !v)}
            className="text-base text-primary hover:text-primary/80 flex items-center gap-2 font-medium"
          >
            {showAll ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            {showAll ? "Hide" : "View"} all feedback ({weaknesses.length + strengths.length} items)
          </button>
          {showAll && rest.length > 0 && (
            <div className="mt-4 space-y-3">
              {rest.map((item, i) => (
                <div
                  key={i}
                  className={`rounded-md border px-5 py-4 ${item.type === "weakness"
                    ? "border-score-low/30 bg-score-low/5"
                    : "border-score-high/30 bg-score-high/5"
                    }`}
                >
                  <p className="text-body">{item.point}</p>
                  <p className="text-secondary mt-2">
                    {formatRaisedBy(item.raised_by).label}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

// ─── Fact check table ───────────────────────────────────────────────────────────

function verdictBadge(verdict: FactClaim["verdict"]) {
  const map = {
    verified: "text-score-high border-score-high/40 bg-score-high/10",
    partial: "text-score-mid border-score-mid/40 bg-score-mid/10",
    unverified: "text-muted-foreground border-border bg-muted/30",
    disputed: "text-score-low border-score-low/40 bg-score-low/10",
  }
  return map[verdict]
}

function sourceLabel(url: string, title?: string): string {
  if (title?.trim()) return title.trim()
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return "Source"
  }
}

function FactClaimSources({ claim }: { claim: FactClaim }) {
  const list: FactSource[] =
    claim.sources?.length
      ? claim.sources
      : claim.source
        ? [{ url: claim.source, title: claim.source_title }]
        : []

  if (list.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted-foreground/70 italic">
        No source link returned — try re-running fact check.
      </p>
    )
  }

  return (
    <div className="mt-4 pt-3 border-t border-border/40 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Sources
      </p>
      <ul className="space-y-2">
        {list.map((s, i) => (
          <li key={`${s.url}-${i}`}>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-primary text-sm font-medium hover:underline break-all"
            >
              {sourceLabel(s.url, s.title)}
              <ExternalLink className="size-3.5 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FactCheckTable({ data }: { data: AnalyzeResponse["factCheck"] }) {
  if (data.claims.length === 0) {
    return <p className="text-body">{data.summary}</p>
  }

  return (
    <div className="space-y-6">
      <p className="text-lg leading-relaxed text-foreground border-l-4 border-primary pl-5">{data.summary}</p>
      <div className="overflow-x-auto rounded-md border border-border/80 bg-card/50">
        <table className="w-full text-base">
          <thead>
            <tr className="border-b border-border bg-card text-left text-label">
              <th className="px-5 py-4">Claim</th>
              <th className="px-5 py-4 w-32">Verdict</th>
              <th className="px-5 py-4 min-w-[16rem]">Finding</th>
            </tr>
          </thead>
          <tbody>
            {data.claims.map((claim, i) => (
              <tr key={i} className="border-b border-border/50 last:border-0 align-top">
                <td className="px-5 py-5 font-semibold text-foreground leading-snug">&ldquo;{claim.claim}&rdquo;</td>
                <td className="px-5 py-5">
                  <span className={`text-sm uppercase font-bold px-3 py-1 rounded-sm border ${verdictBadge(claim.verdict)}`}>
                    {claim.verdict}
                  </span>
                </td>
                <td className="px-5 py-5 text-body">
                  {claim.found_value && (
                    <span className="block font-semibold text-foreground mb-2">{claim.found_value}</span>
                  )}
                  <p className="leading-relaxed">{claim.explanation}</p>
                  <FactClaimSources claim={claim} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Main results (verdict broadcast) ───────────────────────────────────────────

export function VerdictResults({
  data,
  videoUrl,
  onReselect,
  onReset,
  onTokens,
  isOverLimit,
}: {
  data: AnalyzeResponse
  videoUrl: string | null
  onReselect: (file: File) => void
  onReset: () => void
  onTokens?: (t: { input: number; output: number; total: number }) => void
  isOverLimit?: boolean
}) {
  const { analysis, roles, consolidated, factCheck, customerInsights = [] } = data
  const reselectRef = useRef<HTMLInputElement>(null)
  const [selectedRole, setSelectedRole] = useState<JudgeRole | null>(roles[0]?.role ?? null)
  const [transcriptOpen, setTranscriptOpen] = useState(false)

  useEffect(() => {
    sessionStorage.setItem(ANALYSIS_SESSION_KEY, JSON.stringify(analysis))
    sessionStorage.setItem(RESULT_SESSION_KEY, JSON.stringify(data))
  }, [analysis, data])

  const activeRoles = roles.map(r => r.role) as JudgeRole[]
  const selectedGroup = roles.find(g => g.role === selectedRole)

  return (
    <TooltipProvider>
      <div className="space-y-10">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-label text-primary">Session complete</p>
            <h2 className="font-display text-3xl sm:text-5xl uppercase tracking-wide text-foreground">
              The verdict is in
            </h2>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-2 text-sm border border-border hover:border-primary px-4 py-2.5 rounded-md transition-colors shrink-0"
          >
            <Upload className="size-4" />
            New pitch
          </button>
        </div>

        <input
          ref={reselectRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={e => {
            const f = e.target.files?.[0]
            if (f) onReselect(f)
          }}
        />

        <VerdictHero
          consolidated={consolidated}
          roles={roles}
          videoUrl={videoUrl}
          onOpenVideo={() => reselectRef.current?.click()}
        />

        <JudgePanel
          roles={roles}
          selectedRole={selectedRole}
          onSelectRole={setSelectedRole}
        />

        {selectedGroup && (
          <PersonaDetail
            key={selectedGroup.role}
            group={selectedGroup}
            customerInsights={customerInsights}
          />
        )}

        <Tabs defaultValue="verdict">
          <TabsList className="w-full sm:w-auto bg-card border border-border/60 p-1.5 h-auto inline-flex gap-1">
            <TabsTrigger value="verdict" className="gap-2 text-sm px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <MessageSquare className="size-4" />
              Verdict
            </TabsTrigger>
            <TabsTrigger value="factcheck" className="gap-2 text-sm px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <ScanSearch className="size-4" />
              Fact check
            </TabsTrigger>
            <TabsTrigger value="qa" className="gap-2 text-sm px-4 py-2.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Target className="size-4" />
              Q&amp;A
            </TabsTrigger>
          </TabsList>

          <TabsContent value="verdict" className="mt-6">
            <VerdictTab consolidated={consolidated} />
          </TabsContent>

          <TabsContent value="factcheck" className="mt-6">
            <FactCheckTable data={factCheck} />
          </TabsContent>

          <TabsContent value="qa" className="mt-6">
            <QAPanel analysis={analysis} activeRoles={activeRoles}
              onTokens={onTokens} isOverLimit={isOverLimit} />
          </TabsContent>
        </Tabs>

        <section className="border-t border-border/50 pt-6">
          <button
            type="button"
            onClick={() => setTranscriptOpen(o => !o)}
            className="text-sm font-medium text-foreground/80 hover:text-foreground flex items-center gap-2"
          >
            <Clapperboard className="size-4" />
            {transcriptOpen ? "Hide" : "Show"} full transcript
            {transcriptOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
          {transcriptOpen && (
            <Card className="mt-4 bg-card/80 border-border/60">
              <CardContent className="pt-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {analysis.end_user_types.map(t => (
                    <Badge key={t} variant="secondary" className="text-sm">
                      {t}
                    </Badge>
                  ))}
                </div>
                <p className="text-body italic">
                  &ldquo;{analysis.transcript}&rdquo;
                </p>
              </CardContent>
            </Card>
          )}
        </section>
      </div>
    </TooltipProvider>
  )
}
