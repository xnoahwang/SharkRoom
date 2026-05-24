"use client"

import { useState, useRef, useEffect } from "react"
import { Loader2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import type { VideoAnalysis, JudgeRole, QATurn, QASession, PersonaDef, GazeReport } from "@/lib/types"
import { ROLE_CONFIG, ROLE_PERSONAS, QA_SESSION_KEY } from "@/lib/types"
import { loadFaceLandmarker, GazeTracker } from "@/lib/gaze-tracker"

type QAState = "selecting" | "asking" | "recording" | "evaluating" | "done_turn"

// ─── Session helpers ──────────────────────────────────────────────────────────

function loadSession(): QASession {
    try {
        const raw = sessionStorage.getItem(QA_SESSION_KEY)
        return raw ? JSON.parse(raw) : { turns: [] }
    } catch { return { turns: [] } }
}

function saveSession(s: QASession) {
    sessionStorage.setItem(QA_SESSION_KEY, JSON.stringify(s))
}

// ─── Eval progress ────────────────────────────────────────────────────────────

function EvalProgress() {
    const [elapsed, setElapsed] = useState(0)
    useEffect(() => {
        const id = setInterval(() => setElapsed(s => s + 1), 1000)
        return () => clearInterval(id)
    }, [])
    const pct = Math.round(Math.min((elapsed / 30) * 100, 95))
    const timeStr = elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${(elapsed % 60).toString().padStart(2, "0")}s`
    const steps = [
        { label: "Uploading answer video", threshold: 0 },
        { label: "Transcribing response", threshold: 8 },
        { label: "Evaluating answer", threshold: 18 },
    ]
    const currentStep = [...steps].reverse().find(s => elapsed >= s.threshold)!
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Loader2 className="size-4 text-primary animate-spin" />
                    <span className="text-sm font-medium">{currentStep.label}…</span>
                </div>
                <span className="text-sm tabular-nums text-muted-foreground">{timeStr}</span>
            </div>
            <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-1000 ease-linear" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-muted-foreground text-right">{pct}%</p>
        </div>
    )
}

// ─── Role + Persona selector ──────────────────────────────────────────────────

function RoleSelector({ activeRoles, selectedRole, selectedPersonaId, onSelect }: {
    activeRoles: JudgeRole[]
    selectedRole: JudgeRole | null
    selectedPersonaId: string | null
    onSelect: (role: JudgeRole, persona: PersonaDef) => void
}) {
    return (
        <div className="space-y-4">
            <p className="text-sm font-medium">Choose who will question you:</p>
            {activeRoles.map(role => {
                const config = ROLE_CONFIG[role]
                const personas = ROLE_PERSONAS[role] ?? []
                if (personas.length === 0) return null
                return (
                    <div key={role} className="space-y-2">
                        <div className="flex items-center gap-2">
                            <span className="text-base">{config.emoji}</span>
                            <p className="text-label">{config.label}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {personas.map(p => (
                                <button
                                    key={p.id}
                                    onClick={() => onSelect(role, p)}
                                    className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border transition-all
                    ${selectedPersonaId === p.id
                                            ? "bg-primary text-primary-foreground border-primary"
                                            : "bg-background border-border hover:border-primary hover:text-primary"
                                        }`}
                                >
                                    <span>{p.emoji}</span>
                                    <span>{p.name}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

// ─── Video recorder ───────────────────────────────────────────────────────────

function VideoRecorder({ onRecorded, enableGaze }: {
    onRecorded: (blob: Blob, gazeReport: GazeReport | null) => void
    enableGaze?: boolean
}) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const mediaRef = useRef<MediaRecorder | null>(null)
    const chunksRef = useRef<Blob[]>([])
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const gazeTrackerRef = useRef<GazeTracker | null>(null)
    const gazeFrameRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const gazeReportRef = useRef<GazeReport | null>(null)
    const [recording, setRecording] = useState(false)
    const [countdown, setCountdown] = useState(30)
    const [preview, setPreview] = useState<string | null>(null)
    const [recorded, setRecorded] = useState<Blob | null>(null)
    const [gazeReady, setGazeReady] = useState(false)
    const [eyeContactPct, setEyeContactPct] = useState<number | null>(null)

    useEffect(() => {
        if (!enableGaze) return
        loadFaceLandmarker().then(() => setGazeReady(true)).catch(() => setGazeReady(false))
    }, [enableGaze])

    async function startRecording() {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play() }
        chunksRef.current = []
        gazeReportRef.current = null

        if (enableGaze && gazeReady) {
            const lm = await loadFaceLandmarker()
            const tracker = new GazeTracker(lm)
            gazeTrackerRef.current = tracker
            gazeFrameRef.current = setInterval(() => {
                if (videoRef.current) {
                    tracker.processFrame(videoRef.current)
                    setEyeContactPct(tracker.getReport().eye_contact_pct)
                }
            }, 100)
        }

        const mr = new MediaRecorder(stream)
        mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data) }
        mr.onstop = () => {
            stream.getTracks().forEach(t => t.stop())
            if (gazeFrameRef.current) clearInterval(gazeFrameRef.current)
            if (gazeTrackerRef.current) gazeReportRef.current = gazeTrackerRef.current.getReport()
            const blob = new Blob(chunksRef.current, { type: "video/webm" })
            setPreview(URL.createObjectURL(blob))
            setRecorded(blob)
            if (videoRef.current) videoRef.current.srcObject = null
        }
        mr.start()
        mediaRef.current = mr
        setRecording(true)
        setCountdown(30)
        timerRef.current = setInterval(() => {
            setCountdown(c => { if (c <= 1) { stopRecording(); return 0 } return c - 1 })
        }, 1000)
    }

    function stopRecording() {
        if (timerRef.current) clearInterval(timerRef.current)
        mediaRef.current?.stop()
        setRecording(false)
    }

    function retake() {
        if (preview) URL.revokeObjectURL(preview)
        setPreview(null); setRecorded(null); setEyeContactPct(null); gazeReportRef.current = null
    }

    return (
        <div className="space-y-3">
            <div className="w-full rounded-xl overflow-hidden bg-black relative">
                {preview
                    ? <video src={preview} controls className="w-full aspect-video" />
                    : <video ref={videoRef} muted className="w-full aspect-video" />
                }
                {recording && (
                    <div className="absolute top-3 right-3 flex gap-2">
                        <div className="bg-red-600 text-white text-xs px-2 py-1 rounded-full font-mono">● {countdown}s</div>
                        {enableGaze && eyeContactPct !== null && (
                            <div className={`text-white text-xs px-2 py-1 rounded-full font-mono ${eyeContactPct >= 60 ? "bg-green-600" : "bg-yellow-600"}`}>
                                👁 {eyeContactPct}%
                            </div>
                        )}
                    </div>
                )}
                {enableGaze && !gazeReady && !recording && !preview && (
                    <div className="absolute bottom-2 left-2 text-xs text-white/60 bg-black/40 px-2 py-1 rounded">Loading gaze tracker…</div>
                )}
            </div>
            <div className="flex gap-2">
                {!recording && !preview && (
                    <button onClick={startRecording} className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-medium py-2 rounded-lg transition-colors">
                        🎥 Start Recording
                    </button>
                )}
                {recording && (
                    <button onClick={stopRecording} className="flex-1 bg-gray-800 hover:bg-gray-900 text-white text-sm font-medium py-2 rounded-lg transition-colors">
                        ⏹ Stop
                    </button>
                )}
                {preview && (
                    <>
                        <button onClick={retake} className="flex-1 border border-border hover:border-primary text-sm font-medium py-2 rounded-lg transition-colors">↩ Retake</button>
                        <button onClick={() => recorded && onRecorded(recorded, gazeReportRef.current)} className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium py-2 rounded-lg transition-colors">Submit Answer →</button>
                    </>
                )}
            </div>
            {enableGaze && preview && gazeReportRef.current && (
                <div className="text-sm text-foreground/85 flex gap-4 px-1 flex-wrap">
                    <span>👁 Eye contact: <strong className={gazeReportRef.current.eye_contact_pct >= 60 ? "text-green-600" : "text-yellow-600"}>{gazeReportRef.current.eye_contact_pct}%</strong></span>
                    <span>😑 Blinks: <strong>{gazeReportRef.current.blink_count}</strong></span>
                    <span>↗ Head tilt: <strong>{gazeReportRef.current.avg_head_tilt_deg}°</strong></span>
                    <span>⏱ Duration: <strong>{gazeReportRef.current.duration_sec}s</strong></span>
                </div>
            )}
        </div>
    )
}

// ─── Turn history ─────────────────────────────────────────────────────────────

function TurnHistory({ turns }: { turns: QATurn[] }) {
    if (turns.length === 0) return null
    return (
        <div className="space-y-3">
            <p className="text-label">Session History</p>
            {turns.map((t, i) => (
                <Card key={i} className={`border-l-4 ${t.on_topic ? "border-l-green-500" : "border-l-red-500"}`}>
                    <CardContent className="pt-5 pb-5 space-y-3">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-foreground/80">Q{i + 1} · {t.personaName}</span>
                            <Badge variant={t.on_topic ? "default" : "destructive"} className="text-sm">
                                {t.on_topic ? "✓ On topic" : "✗ Off topic"}
                            </Badge>
                            {t.gaze_report && (
                                <span className="text-sm text-muted-foreground">
                                    👁 {t.gaze_report.eye_contact_pct}% eye contact
                                </span>
                            )}
                            {t.prosody_report && (
                                <span className="text-sm text-muted-foreground">
                                    🎙 {t.prosody_report.words_per_minute} wpm · pitch {t.prosody_report.pitch_variation}
                                </span>
                            )}
                        </div>
                        <p className="text-lg font-medium leading-snug">&ldquo;{t.question}&rdquo;</p>
                        <Separator />
                        <p className="text-secondary italic">Your answer: {t.answer_summary}</p>
                        <p className="text-body">{t.feedback}</p>
                    </CardContent>
                </Card>
            ))}
        </div>
    )
}

// ─── Main Q&A panel ───────────────────────────────────────────────────────────

export function QAPanel({ analysis, activeRoles, onTokens, isOverLimit }: {
    analysis: VideoAnalysis
    activeRoles: JudgeRole[]
    onTokens?: (t: { input: number; output: number; total: number }) => void
    isOverLimit?: boolean
}) {
    const [session, setSession] = useState<QASession>(() => loadSession())
    const [qaState, setQaState] = useState<QAState>("selecting")
    const [selectedRole, setSelectedRole] = useState<JudgeRole | null>(null)
    const [selectedPersona, setSelectedPersona] = useState<PersonaDef | null>(null)
    const [currentQuestion, setCurrentQuestion] = useState<string | null>(null)
    const [lastFeedback, setLastFeedback] = useState<{ on_topic: boolean; feedback: string } | null>(null)
    const [error, setError] = useState<string | null>(null)
    const questionRef = useRef<HTMLDivElement>(null)

    useEffect(() => { saveSession(session) }, [session])

    // Scroll question into view when recording starts so user can see question + camera together
    useEffect(() => {
        if (qaState === "recording" && questionRef.current) {
            questionRef.current.scrollIntoView({ behavior: "smooth", block: "start" })
        }
    }, [qaState])

    function handleSelect(role: JudgeRole, persona: PersonaDef) {
        setSelectedRole(role)
        setSelectedPersona(persona)
    }

    const displayName = selectedPersona?.name ?? (selectedRole ? ROLE_CONFIG[selectedRole].label : null)
    const displayEmoji = selectedPersona?.emoji ?? (selectedRole ? ROLE_CONFIG[selectedRole].emoji : null)
    const isCoach = selectedRole === "coach"

    async function handleAskQuestion() {
        if (!selectedRole) return
        if (isOverLimit) {
            setError("Token limit reached. Raise the limit in the top-right corner to continue.")
            return
        }
        setError(null); setQaState("asking"); setCurrentQuestion(null); setLastFeedback(null)
        try {
            const res = await fetch("/api/qa/question", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ role: selectedRole, personaId: selectedPersona?.id ?? null, personaName: displayName, analysis, history: session.turns }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            setCurrentQuestion(data.question)
            if (data.tokens) onTokens?.(data.tokens)
            setQaState("recording")
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to generate question")
            setQaState("selecting")
        }
    }

    async function handleAnswerSubmit(blob: Blob, gazeReport: GazeReport | null) {
        if (!selectedRole || !currentQuestion) return
        setError(null); setQaState("evaluating")
        try {
            const formData = new FormData()
            formData.append("video", blob, "answer.webm")
            formData.append("role", selectedRole)
            formData.append("personaName", displayName ?? selectedRole)
            formData.append("question", currentQuestion)
            formData.append("analysis", JSON.stringify(analysis))
            formData.append("history", JSON.stringify(session.turns))
            if (gazeReport) formData.append("gazeReport", JSON.stringify(gazeReport))

            const res = await fetch("/api/qa/evaluate", { method: "POST", body: formData })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            if (data.tokens) onTokens?.(data.tokens)

            const newTurn: QATurn = {
                role: selectedRole,
                personaId: selectedPersona?.id ?? null,
                personaName: displayName ?? selectedRole,
                question: currentQuestion,
                answer_summary: data.answer_summary,
                on_topic: data.on_topic,
                feedback: data.feedback,
                gaze_report: gazeReport,
                prosody_report: data.prosody_report ?? null,
            }
            setSession({ turns: [...session.turns, newTurn] })
            setLastFeedback({ on_topic: data.on_topic, feedback: data.feedback })
            setQaState("done_turn")
        } catch (err) {
            setError(err instanceof Error ? err.message : "Evaluation failed")
            setQaState("recording")
        }
    }

    return (
        <div className="space-y-6">
            <TurnHistory turns={session.turns} />
            {session.turns.length > 0 && <Separator />}

            {qaState === "selecting" && (
                <div className="space-y-4">
                    <RoleSelector
                        activeRoles={activeRoles}
                        selectedRole={selectedRole}
                        selectedPersonaId={selectedPersona?.id ?? null}
                        onSelect={handleSelect}
                    />
                    {selectedRole && (
                        <button onClick={handleAskQuestion} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium py-3 rounded-lg transition-colors">
                            Let {displayName} question me →
                        </button>
                    )}
                </div>
            )}

            {qaState === "asking" && (
                <Card>
                    <CardContent className="pt-6 pb-6 text-center space-y-2">
                        <p className="text-2xl animate-pulse">💭</p>
                        <p className="font-medium">{displayName} is thinking of a question…</p>
                    </CardContent>
                </Card>
            )}

            {qaState === "recording" && currentQuestion && (
                <div ref={questionRef}>
                    <Card className="border-primary/40 bg-primary/5">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2">
                                <span>{displayEmoji}</span>{displayName} asks:
                                {isCoach && <span className="text-sm text-muted-foreground ml-auto">Gaze tracking active</span>}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-base font-medium leading-relaxed text-foreground">&ldquo;{currentQuestion}&rdquo;</p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {qaState === "recording" && (
                <div className="space-y-3">
                    <p className="text-base text-foreground/85">Record your answer (max 30 seconds):</p>
                    <VideoRecorder onRecorded={handleAnswerSubmit} enableGaze={isCoach} />
                </div>
            )}

            {qaState === "evaluating" && (
                <Card>
                    <CardContent className="pt-6 pb-6 space-y-4">
                        <div className="text-center">
                            <p className="font-medium">Analyzing your answer…</p>
                            <p className="text-sm text-muted-foreground mt-1">This takes 15–30 seconds</p>
                        </div>
                        <EvalProgress />
                    </CardContent>
                </Card>
            )}

            {qaState === "done_turn" && (
                <div className="flex flex-col gap-2">
                    <button onClick={() => setQaState("recording")}
                        className="w-full border border-border hover:border-primary text-sm font-medium py-2 rounded-lg transition-colors">
                        🔄 Try again — answer the same question
                    </button>
                    <button onClick={() => { setCurrentQuestion(null); setLastFeedback(null); handleAskQuestion() }}
                        className="w-full border border-border hover:border-primary text-sm font-medium py-2 rounded-lg transition-colors">
                        ➡️ Next question from {displayName}
                    </button>
                    <button onClick={() => { setQaState("selecting"); setCurrentQuestion(null); setLastFeedback(null) }}
                        className="w-full border border-border hover:border-primary text-sm font-medium py-2 rounded-lg transition-colors">
                        👥 Choose a different judge
                    </button>
                </div>
            )}

            {error && (
                <Card className="border-destructive/50 bg-destructive/5">
                    <CardContent className="pt-4"><p className="text-sm text-destructive">❌ {error}</p></CardContent>
                </Card>
            )}

            {session.turns.length > 0 && (
                <button onClick={() => { setSession({ turns: [] }); setQaState("selecting") }}
                    className="text-xs text-muted-foreground hover:text-destructive transition-colors">
                    Clear session history
                </button>
            )}
        </div>
    )
}
