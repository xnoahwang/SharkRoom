"use client"

import { useEffect } from "react"
import { Loader2, Zap, AlertTriangle, X } from "lucide-react"
import { formatTokens, type TokenEstimate } from "@/lib/estimate-tokens"

interface EstimateModalProps {
    open: boolean
    state: "idle" | "checking" | "ready" | "blocked" | "error"
    estimate: TokenEstimate | null
    used: number
    limit: number
    blockReason?: string
    errorMessage?: string
    videoDurationSec?: number
    contextChars?: number
    onCancel: () => void
    onConfirm: () => void
}

export function EstimateModal({
    open,
    state,
    estimate,
    used,
    limit,
    blockReason,
    errorMessage,
    videoDurationSec,
    contextChars,
    onCancel,
    onConfirm,
}: EstimateModalProps) {
    // Lock scroll while modal is open
    useEffect(() => {
        if (open) {
            const orig = document.body.style.overflow
            document.body.style.overflow = "hidden"
            return () => {
                document.body.style.overflow = orig
            }
        }
    }, [open])

    if (!open) return null

    const remaining = Math.max(limit - used, 0)
    const overBudget = estimate ? estimate.total > remaining : false

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-md border border-border bg-card shadow-2xl">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
                    <div className="flex items-center gap-2">
                        <Zap className="size-4 text-primary" />
                        <h3 className="font-display text-lg uppercase tracking-wide text-foreground">
                            Confirm analysis
                        </h3>
                    </div>
                    <button
                        onClick={onCancel}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                        aria-label="Cancel"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                <div className="px-5 py-5 space-y-4">
                    {state === "checking" && (
                        <div className="flex items-center gap-3 text-sm text-muted-foreground">
                            <Loader2 className="size-4 animate-spin text-primary" />
                            <span>Validating input and estimating cost…</span>
                        </div>
                    )}

                    {state === "blocked" && (
                        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 flex gap-3">
                            <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="text-sm font-semibold text-destructive">Cannot proceed</p>
                                <p className="text-sm text-foreground/90">{blockReason}</p>
                            </div>
                        </div>
                    )}

                    {state === "error" && (
                        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 flex gap-3">
                            <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
                            <p className="text-sm text-foreground/90">{errorMessage ?? "Could not validate input."}</p>
                        </div>
                    )}

                    {state === "ready" && estimate && (
                        <>
                            <div className="space-y-2">
                                <p className="text-xs uppercase tracking-widest text-muted-foreground">
                                    Estimated cost
                                </p>
                                <p className="font-display text-4xl text-primary tabular-nums">
                                    ~{formatTokens(estimate.total)}
                                    <span className="text-sm text-muted-foreground ml-1">tokens</span>
                                </p>
                            </div>

                            <div className="space-y-1.5 text-xs text-muted-foreground border-t border-border/40 pt-3">
                                {videoDurationSec != null && (
                                    <div className="flex justify-between">
                                        <span>Video</span>
                                        <span className="tabular-nums">
                                            {Math.round(videoDurationSec)}s · {formatTokens(estimate.breakdown.videoAnalysis)}
                                        </span>
                                    </div>
                                )}
                                {contextChars != null && contextChars > 0 && (
                                    <div className="flex justify-between">
                                        <span>Context</span>
                                        <span className="tabular-nums">{contextChars} chars</span>
                                    </div>
                                )}
                                <div className="flex justify-between">
                                    <span>Fact-check</span>
                                    <span className="tabular-nums">{formatTokens(estimate.breakdown.factCheck)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span>Customer voice</span>
                                    <span className="tabular-nums">{formatTokens(estimate.breakdown.customerVoice)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span>9–11 judges</span>
                                    <span className="tabular-nums">{formatTokens(estimate.breakdown.judgeFeedback)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span>Consolidation</span>
                                    <span className="tabular-nums">{formatTokens(estimate.breakdown.consolidation)}</span>
                                </div>
                            </div>

                            <div className="border-t border-border/40 pt-3 text-xs space-y-1.5">
                                <div className="flex justify-between text-muted-foreground">
                                    <span>Session used</span>
                                    <span className="tabular-nums">
                                        {formatTokens(used)} / {formatTokens(limit)}
                                    </span>
                                </div>
                                <div className={`flex justify-between font-semibold ${overBudget ? "text-destructive" : "text-foreground"}`}>
                                    <span>{overBudget ? "Over budget" : "Remaining after"}</span>
                                    <span className="tabular-nums">
                                        {overBudget
                                            ? `+${formatTokens(estimate.total - remaining)}`
                                            : formatTokens(remaining - estimate.total)}
                                    </span>
                                </div>
                            </div>

                            {overBudget && (
                                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed">
                                    This analysis exceeds your remaining session budget. Raise your token limit
                                    in the top-right badge to continue.
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border/60 bg-muted/30">
                    <button
                        onClick={onCancel}
                        className="text-sm text-muted-foreground hover:text-foreground transition-colors px-3 py-2"
                    >
                        Cancel
                    </button>
                    {state === "ready" && (
                        <button
                            onClick={onConfirm}
                            disabled={overBudget}
                            className="text-sm font-semibold uppercase tracking-wide bg-primary text-primary-foreground px-4 py-2 rounded-md hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            Run analysis
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}
