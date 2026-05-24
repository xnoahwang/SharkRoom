"use client"

import { useState, useRef, useEffect } from "react"
import { Check, Clapperboard, FileText, AlertTriangle } from "lucide-react"
import { StudioShell } from "@/components/studio/studio-shell"
import { DeliberationStage } from "@/components/studio/deliberation-stage"
import { VerdictResults } from "@/components/verdict/verdict-results"
import { EstimateModal } from "@/components/estimate-modal"
import { estimateAnalysisTokens, type TokenEstimate } from "@/lib/estimate-tokens"
import type { AnalyzeResponse } from "@/lib/types"
import { ANALYSIS_SESSION_KEY, RESULT_SESSION_KEY, CONTEXT_SESSION_KEY } from "@/lib/types"

// ─── Input limits ─────────────────────────────────────────────────────────────

const MAX_VIDEO_BYTES = 200 * 1024 * 1024           // 200 MB
const MAX_VIDEO_DURATION_SEC = 5 * 60               // 5 minutes
const MAX_CONTEXT_CHARS = 5000
const MAX_PDF_BYTES = 5 * 1024 * 1024               // 5 MB

// ─── Types ────────────────────────────────────────────────────────────────────

type State = "idle" | "analyzing" | "done" | "error"

interface TokenUsage { input: number; output: number; total: number }

const TOKEN_STORAGE_KEY = "sharkroom_tokens"
const TOKEN_LIMIT_KEY = "sharkroom_token_limit"

// ─── Token badge ──────────────────────────────────────────────────────────────

function TokenBadge({ tokens, limit, onLimitChange }: {
  tokens: TokenUsage
  limit: number
  onLimitChange: (n: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(Math.round(limit / 1000)))
  const overLimit = tokens.total >= limit
  const pct = Math.min(Math.round((tokens.total / limit) * 100), 999)
  const fmt = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)

  function commitEdit() {
    const val = parseInt(draft) * 1000
    if (!isNaN(val) && val > 0) onLimitChange(val)
    setEditing(false)
  }

  return (
    <div className="fixed top-3 right-3 z-40 flex flex-col items-end gap-1.5">
      <div className={`flex items-center gap-2 border rounded-sm px-3 py-1.5 text-xs font-mono tracking-wide shadow-lg backdrop-blur-sm
        ${overLimit
          ? "bg-red-950/80 border-red-500/50 text-red-300"
          : "bg-card/80 border-border/60 text-muted-foreground"
        }`}>
        <span className={overLimit ? "text-red-400" : "text-primary"}>⚡</span>
        <span className={`tabular-nums ${overLimit ? "text-red-200" : "text-foreground"}`}>{fmt(tokens.total)}</span>
        <span className="text-border">/</span>
        {editing ? (
          <span className="flex items-center gap-0.5">
            <input
              autoFocus
              className="w-8 bg-transparent outline-none border-b border-primary text-primary tabular-nums text-xs"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={e => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditing(false) }}
            />
            <span>k</span>
          </span>
        ) : (
          <button
            onClick={() => { setDraft(String(Math.round(limit / 1000))); setEditing(true) }}
            className="tabular-nums text-primary hover:text-primary/80 transition-colors underline-offset-2 hover:underline"
          >
            {fmt(limit)}
          </button>
        )}
        <span className={`text-[10px] uppercase tracking-widest ${pct >= 100 ? "text-red-400 font-bold" : "text-muted-foreground"}`}>
          {pct}%
        </span>
      </div>
      {overLimit && (
        <div className="bg-red-950/80 border border-red-500/40 text-red-300 text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-sm shadow-lg">
          Limit reached — raise to continue
        </div>
      )}
    </div>
  )
}

function StepBadge({ n }: { n: number }) {
  return (
    <span className="text-[10px] font-bold bg-primary text-primary-foreground w-5 h-5 rounded-sm flex items-center justify-center shrink-0">
      {n}
    </span>
  )
}

interface ProgressState {
  step?: string
  label: string
  pct: number
}

// ─── Two-step upload wizard ───────────────────────────────────────────────────

function UploadZone({ onSubmit, state, errorMessage }: {
  onSubmit: (video: File, contextText: string, contextPdf: File | null) => void
  state: State
  errorMessage?: string | null
}) {
  const [step, setStep] = useState<1 | 2>(1)
  const [contextText, setContextText] = useState("")
  const [contextPdf, setContextPdf] = useState<File | null>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const pdfInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      setContextText(sessionStorage.getItem(CONTEXT_SESSION_KEY) ?? "")
    } catch { /* ignore */ }
  }, [])

  function handleContextChange(val: string) {
    setContextText(val)
    try { sessionStorage.setItem(CONTEXT_SESSION_KEY, val) } catch { /* ignore */ }
  }

  function handleVideoSelect(file: File) {
    // Reset input value so the same file can be selected again after an error
    if (videoInputRef.current) videoInputRef.current.value = ""
    onSubmit(file, contextText, contextPdf)
  }

  const statusBanner = state === "error" && errorMessage
    ? (
      <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 flex items-start gap-3">
        <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
        <p className="text-sm text-destructive font-medium">{errorMessage}</p>
      </div>
    )
    : state === "error"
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
          <p className="text-sm text-foreground/80 pl-7 leading-relaxed">
            Paste competition rules, judging criteria, or any background info. Judges will score against these standards instead of generic ones.
          </p>
        </div>

        <textarea
          value={contextText}
          onChange={e => handleContextChange(e.target.value.slice(0, MAX_CONTEXT_CHARS))}
          placeholder="e.g. This is a healthcare startup competition. Judges will evaluate on clinical viability, regulatory pathway, and patient impact..."
          className="w-full h-32 text-sm border border-border rounded-md p-3 resize-none focus:outline-none focus:ring-1 focus:ring-primary bg-card/60"
        />
        <div className="flex justify-end">
          <span className={`text-xs tabular-nums ${contextText.length >= MAX_CONTEXT_CHARS ? "text-destructive" : "text-muted-foreground"}`}>
            {contextText.length} / {MAX_CONTEXT_CHARS}
          </span>
        </div>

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
            onChange={e => {
              const f = e.target.files?.[0]
              if (!f) return
              if (f.size > MAX_PDF_BYTES) {
                alert(`PDF too large. Max ${Math.round(MAX_PDF_BYTES / (1024 * 1024))}MB.`)
                return
              }
              setContextPdf(f)
            }}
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
          <p className="text-sm text-muted-foreground">MP4, WebM, MOV · max 200MB · up to 5 min</p>
        </div>
      </div>
    </div>
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement("video")
    video.preload = "metadata"
    video.src = url

    const cleanup = () => URL.revokeObjectURL(url)

    video.onloadedmetadata = () => {
      const duration = video.duration
      cleanup()
      if (Number.isFinite(duration) && duration > 0) {
        resolve(duration)
      } else {
        reject(new Error("Could not read video duration"))
      }
    }
    video.onerror = () => {
      cleanup()
      reject(new Error("Video file is invalid or unsupported"))
    }
  })
}

// ─── Main page ────────────────────────────────────────────────────────────────

interface PendingSubmission {
  file: File
  contextText: string
  contextPdf: File | null
  videoDurationSec: number
}

type ModalState = "idle" | "checking" | "ready" | "blocked" | "error"

export default function Home() {
  const [state, setState] = useState<State>("idle")
  const [result, setResult] = useState<AnalyzeResponse | null>(null)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressState>({
    step: "uploading",
    label: "Uploading video…",
    pct: 5,
  })
  const analyzeAbortRef = useRef<AbortController | null>(null)

  const [tokens, setTokens] = useState<TokenUsage>({ input: 0, output: 0, total: 0 })
  const [tokenLimit, setTokenLimit] = useState(100_000)
  const [storageReady, setStorageReady] = useState(false)

  // Estimate modal state
  const [pending, setPending] = useState<PendingSubmission | null>(null)
  const [modalState, setModalState] = useState<ModalState>("idle")
  const [modalEstimate, setModalEstimate] = useState<TokenEstimate | null>(null)
  const [modalReason, setModalReason] = useState<string | undefined>()
  const [modalErrorMessage, setModalErrorMessage] = useState<string | undefined>()

  useEffect(() => {
    try {
      const savedTokens = sessionStorage.getItem(TOKEN_STORAGE_KEY)
      if (savedTokens) setTokens(JSON.parse(savedTokens))
      const savedLimit = sessionStorage.getItem(TOKEN_LIMIT_KEY)
      if (savedLimit) {
        const n = parseInt(savedLimit, 10)
        if (!Number.isNaN(n) && n > 0) setTokenLimit(n)
      }
    } catch { /* ignore */ }
    setStorageReady(true)
  }, [])

  useEffect(() => {
    if (!storageReady) return
    sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens))
  }, [tokens, storageReady])
  useEffect(() => {
    if (!storageReady) return
    sessionStorage.setItem(TOKEN_LIMIT_KEY, String(tokenLimit))
  }, [tokenLimit, storageReady])
  function addTokens(t: TokenUsage) {
    setTokens(prev => ({ input: prev.input + t.input, output: prev.output + t.output, total: prev.total + t.total }))
  }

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
    // Read limit fresh from sessionStorage in case user just updated it
    let currentLimit = tokenLimit
    try {
      const saved = sessionStorage.getItem(TOKEN_LIMIT_KEY)
      if (saved) {
        const n = parseInt(saved, 10)
        if (!Number.isNaN(n) && n > 0) currentLimit = n
      }
    } catch { /* ignore */ }

    if (tokens.total >= currentLimit) {
      setError(`Token limit reached (${Math.round(tokens.total / 1000)}k / ${Math.round(currentLimit / 1000)}k). Raise the limit to continue.`)
      setState("error")
      return
    }

    setError(null)
    setState("idle")

    // ── 1. Hard input checks (file size, duration, context size) ──────────
    if (file.size > MAX_VIDEO_BYTES) {
      setError(`Video too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max is ${MAX_VIDEO_BYTES / (1024 * 1024)} MB.`)
      setState("error")
      return
    }
    if (contextText.length > MAX_CONTEXT_CHARS) {
      setError(`Context too long (${contextText.length} chars). Max is ${MAX_CONTEXT_CHARS}.`)
      setState("error")
      return
    }
    if (contextPdf && contextPdf.size > MAX_PDF_BYTES) {
      setError(`Context PDF too large. Max is ${MAX_PDF_BYTES / (1024 * 1024)} MB.`)
      setState("error")
      return
    }

    // ── 2. Read video duration before doing anything expensive ────────────
    let durationSec: number
    try {
      durationSec = await readVideoDuration(file)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read video file")
      setState("error")
      return
    }
    if (durationSec > MAX_VIDEO_DURATION_SEC) {
      setError(`Video too long (${Math.round(durationSec)}s). Max is ${MAX_VIDEO_DURATION_SEC / 60} minutes.`)
      setState("error")
      return
    }

    // ── 3. Open the modal in "checking" state and run pre-screen + estimate ──
    // Sync tokenLimit state with sessionStorage value before opening modal
    if (currentLimit !== tokenLimit) setTokenLimit(currentLimit)
    setPending({ file, contextText, contextPdf, videoDurationSec: durationSec })
    setModalState("checking")
    setModalEstimate(null)
    setModalReason(undefined)
    setModalErrorMessage(undefined)

    try {
      // Pre-screen context for hate speech / off-topic / prompt injection
      if (contextText.trim().length > 0) {
        const res = await fetch("/api/prescreen", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ context: contextText.trim() }),
        })
        const data = await res.json() as { ok: boolean; reason?: string; tokens?: TokenUsage }
        if (data.tokens) addTokens(data.tokens)
        if (!data.ok) {
          setModalState("blocked")
          setModalReason(data.reason ?? "Context could not be validated.")
          return
        }
      }

      // Compute token estimate
      const contextLen = contextText.trim().length + (contextPdf ? Math.round(contextPdf.size / 4) : 0)
      const estimate = estimateAnalysisTokens({
        videoDurationSec: durationSec,
        contextLength: contextLen,
        hasContextPdf: !!contextPdf,
        isTechProduct: true, // unknown until analysis runs — assume yes for safer (higher) estimate
      })
      setModalEstimate(estimate)
      setModalState("ready")
    } catch (err) {
      setModalState("error")
      setModalErrorMessage(err instanceof Error ? err.message : "Validation failed")
    }
  }

  function handleCancelModal() {
    setPending(null)
    setModalState("idle")
    setModalEstimate(null)
  }

  async function handleConfirmAnalysis() {
    if (!pending) return
    const { file, contextText, contextPdf } = pending
    setPending(null)
    setModalState("idle")
    setModalEstimate(null)

    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setError(null)
    setResult(null)
    setVideoUrl(URL.createObjectURL(file))
    setState("analyzing")
    setProgress({
      step: contextPdf ? "reading_context" : "uploading",
      label: contextPdf ? "Reading context document…" : "Uploading video…",
      pct: 5,
    })

    const formData = new FormData()
    formData.append("video", file)
    if (contextText.trim()) formData.append("contextText", contextText.trim())
    if (contextPdf) formData.append("contextPdf", contextPdf)

    analyzeAbortRef.current?.abort()
    const abort = new AbortController()
    analyzeAbortRef.current = abort

    try {
      const res = await fetch("/api/analyze", { method: "POST", body: formData, signal: abort.signal })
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
            setProgress({ step: event.step, label: event.label, pct: event.pct })
          } else if (event.type === "token_update") {
            addTokens(event.tokens)
          } else if (event.type === "done") {
            setResult(event.data)
            setState("done")
          } else if (event.type === "error") {
            throw new Error(event.message)
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setState("idle")
        setError(null)
        return
      }
      setError(err instanceof Error ? err.message : "Something went wrong")
      setState("error")
    } finally {
      analyzeAbortRef.current = null
    }
  }

  function handleCancelAnalysis() {
    analyzeAbortRef.current?.abort()
    analyzeAbortRef.current = null
    setState("idle")
    setProgress({ step: "uploading", label: "Uploading video…", pct: 0 })
  }

  const showParticles = state === "idle"

  return (
    <StudioShell showParticles={showParticles}>
      <TokenBadge tokens={tokens} limit={tokenLimit} onLimitChange={setTokenLimit} />
      <main className="min-h-screen text-foreground">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
          {state !== "done" && state !== "analyzing" && (
            <header className="space-y-4 border-b border-border/50 pb-10">
              <div className="flex flex-wrap items-center gap-3">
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
              <div className="max-w-xl flex items-start gap-3 border border-red-500/40 rounded-md px-3 py-2.5 bg-red-950/30">
                <span className="text-red-400 text-base shrink-0 mt-0.5">🛡️</span>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold uppercase tracking-widest text-red-400">PIPEDA Notice</p>
                  <p className="text-sm text-muted-foreground/90">
                    By using Shark Room, you agree that your uploaded video and documents will be sent to Google Gemini for AI analysis. No data is stored on our servers.
                  </p>
                </div>
              </div>
            </header>
          )}

          {state !== "done" && state !== "analyzing" && (
            <div className="max-w-2xl">
              <UploadZone onSubmit={handleSubmit} state={state} errorMessage={error} />
            </div>
          )}

          {state === "done" && result && (
            <VerdictResults data={result} videoUrl={videoUrl} onReselect={handleReselect} onReset={handleReset}
              onTokens={addTokens} isOverLimit={tokens.total >= tokenLimit} />
          )}
        </div>
      </main>

      {state === "analyzing" && (
        <DeliberationStage progress={progress} onCancel={handleCancelAnalysis} />
      )}

      <EstimateModal
        open={modalState !== "idle"}
        state={modalState}
        estimate={modalEstimate}
        used={tokens.total}
        limit={tokenLimit}
        blockReason={modalReason}
        errorMessage={modalErrorMessage}
        videoDurationSec={pending?.videoDurationSec}
        contextChars={pending?.contextText.trim().length}
        onCancel={handleCancelModal}
        onConfirm={handleConfirmAnalysis}
      />
    </StudioShell>
  )
}
