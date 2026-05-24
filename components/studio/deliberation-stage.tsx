"use client"

import { useEffect, useRef, useState } from "react"
import { phraseForProgress } from "@/lib/deliberation-phrases"

const FADE_MS = 180

/** How long each phrase stays before cross-fading to the next. */
function minHoldMs(step?: string): number {
  if (step === "judge_feedback") return 750
  if (step === "fact_checking" || step === "researched") return 900
  return 1100
}

export interface DeliberationProgress {
  step?: string
  label: string
  pct?: number
}

export function DeliberationStage({
  progress,
  onCancel,
}: {
  progress: DeliberationProgress
  onCancel?: () => void
}) {
  const targetPhrase = phraseForProgress(progress.step, progress.label)
  const [phrase, setPhrase] = useState(targetPhrase)
  const [visible, setVisible] = useState(true)
  const [elapsed, setElapsed] = useState(0)
  const [displayPct, setDisplayPct] = useState(progress.pct ?? 0)

  const shownPhraseRef = useRef(targetPhrase)
  const lastShownAt = useRef(Date.now())
  const holdMsRef = useRef(minHoldMs(progress.step))

  holdMsRef.current = minHoldMs(progress.step)

  useEffect(() => {
    const id = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const next = Math.min(100, Math.max(0, progress.pct ?? 0))
    setDisplayPct(next)
  }, [progress.pct])

  useEffect(() => {
    if (targetPhrase === shownPhraseRef.current) return

    let cancelled = false
    const hold = holdMsRef.current

    const transition = async () => {
      const wait = Math.max(0, hold - (Date.now() - lastShownAt.current))
      await new Promise(r => setTimeout(r, wait))
      if (cancelled || targetPhrase === shownPhraseRef.current) return

      setVisible(false)
      await new Promise(r => setTimeout(r, FADE_MS))
      if (cancelled) return

      shownPhraseRef.current = targetPhrase
      setPhrase(targetPhrase)
      setVisible(true)
      lastShownAt.current = Date.now()
    }

    void transition()
    return () => {
      cancelled = true
    }
  }, [targetPhrase])

  const mins = Math.floor(elapsed / 60)
  const secs = elapsed % 60
  const timeStr = mins > 0 ? `${mins}m ${secs.toString().padStart(2, "0")}s` : `${secs}s`

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-center deliberation-canvas px-6"
      role="status"
      aria-live="polite"
      aria-label={phrase}
    >
      <div className="flex flex-col items-center gap-10 w-full max-w-lg">
        <p
          className={`deliberation-line text-xl sm:text-2xl md:text-3xl font-medium tracking-tight text-center transition-all duration-200 ease-out ${
            visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"
          }`}
        >
          {phrase}
        </p>

        <div className="w-full max-w-sm space-y-2">
          <div
            className="h-0.5 w-full rounded-full bg-border/30 overflow-hidden"
            role="progressbar"
            aria-valuenow={displayPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-primary/90 transition-[width] duration-700 ease-out shadow-[0_0_12px_oklch(0.78_0.14_85/0.45)]"
              style={{ width: `${displayPct}%` }}
            />
          </div>
          <p className="text-center text-xs tabular-nums text-muted-foreground/60">
            {displayPct}%
          </p>
        </div>
      </div>

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-5 right-5 sm:top-6 sm:right-6 text-xs text-muted-foreground/70 hover:text-foreground transition-colors uppercase tracking-widest"
        >
          Cancel
        </button>
      )}

      <span
        className="absolute bottom-6 left-6 size-1.5 rounded-full bg-primary/60 deliberation-pulse"
        aria-hidden
      />

      {elapsed >= 90 && (
        <span className="absolute bottom-6 right-6 text-xs tabular-nums text-muted-foreground/50">
          {timeStr}
        </span>
      )}
    </div>
  )
}
