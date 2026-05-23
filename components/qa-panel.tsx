"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import type {
    VideoAnalysis, JudgeRole, PersonaId, QATurn, QASession,
} from "@/lib/types"
import { JUDGE_CONFIGS, PERSONAS, QA_SESSION_KEY } from "@/lib/types"

// ─── Types ────────────────────────────────────────────────────────────────────

type QAState = "selecting" | "asking" | "recording" | "evaluating" | "done_turn"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function loadSession(): QASession {
    try {
        const raw = sessionStorage.getItem(QA_SESSION_KEY)
        return raw ? JSON.parse(raw) : { turns: [] }
    } catch { return { turns: [] } }
}

function saveSession(session: QASession) {
    sessionStorage.setItem(QA_SESSION_KEY, JSON.stringify(session))
}

// ─── Eval progress ────────────────────────────────────────────────────────────

function EvalProgress() {
    const [elapsed, setElapsed] = useState(0)
    useEffect(() => {
        const id = setInterval(() => setElapsed(s => s + 1), 1000)
        return () => clearInterval(id)
    }, [])
    const pct = Math.round(Math.min((elapsed / 30) * 100, 95))
    const secs = elapsed % 60
    const mins = Math.floor(elapsed / 60)
    const timeStr = mins > 0 ? `${mins}m ${secs.toString().padStart(2, "0")}s` : `${secs}s`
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
                    <span className="text-base animate-spin" style={{ animationDuration: "2s" }}>⚙️</span>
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

// ─── Role + Persona selector ──────────────────────────────────────────────────

function RoleSelector({
    activeRoles,
    selectedRole,
    selectedPersona,
    onSelect,
}: {
    activeRoles: JudgeRole[]
    selectedRole: JudgeRole | null
    selectedPersona: PersonaId | null
    onSelect: (role: JudgeRole, personaId: PersonaId | null) => void
}) {
    return (
        <div className="space-y-4">
            <p className="text-sm font-medium">Choose who will question you:</p>
            {activeRoles.map(role => {
                const config = JUDGE_CONFIGS[role]
                const personas = PERSONAS.filter(p => p.availableFor.includes(role))
                const isRoleSelected = selectedRole === role

                return (
                    <Card
                        key={role}
                        className={`cursor-pointer transition-all ${isRoleSelected ? "border-primary ring-1 ring-primary" : "hover:border-primary/50"}`}
                    >
                        <CardContent className="pt-4 pb-4 space-y-3">
                            {/* Role header */}
                            <div
                                className="flex items-center gap-2"
                                onClick={() => onSelect(role, null)}
                            >
                                <span className="text-xl">{config.emoji}</span>
                                <div>
                                    <p className="font-medium text-sm">{config.label}</p>
                                    <p className="text-xs text-muted-foreground">Generic — balanced perspective</p>
                                </div>
                                {isRoleSelected && selectedPersona === null && (
                                    <Badge className="ml-auto" variant="default">Selected</Badge>
                                )}
                            </div>

                            {/* Persona options */}
                            {personas.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-1 border-t border-border">
                                    <span className="text-xs text-muted-foreground self-center">Or as:</span>
                                    {personas.map(p => (
                                        <button
                                            key={p.id}
                                            onClick={() => onSelect(role, p.id)}
                                            className={`
                        text-xs px-2.5 py-1 rounded-full border transition-all
                        ${isRoleSelected && selectedPersona === p.id
                                                    ? "bg-primary text-primary-foreground border-primary"
                                                    : "bg-background border-border hover:border-primary hover:text-primary"
                                                }
                      `}
                                        >
                                            {p.emoji} {p.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )
            })}
        </div>
    )
}

// ─── Video recorder ───────────────────────────────────────────────────────────

function VideoRecorder({ onRecorded }: { onRecorded: (blob: Blob) => void }) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const mediaRef = useRef<MediaRecorder | null>(null)
    const chunksRef = useRef<Blob[]>([])
    const [recording, setRecording] = useState(false)
    const [countdown, setCountdown] = useState(30)
    const [preview, setPreview] = useState<string | null>(null)
    const [recorded, setRecorded] = useState<Blob | null>(null)
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

    async function startRecording() {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        if (videoRef.current) {
            videoRef.current.srcObject = stream
            videoRef.current.play()
        }
        chunksRef.current = []
        const mr = new MediaRecorder(stream)
        mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data) }
        mr.onstop = () => {
            stream.getTracks().forEach(t => t.stop())
            const blob = new Blob(chunksRef.current, { type: "video/webm" })
            const url = URL.createObjectURL(blob)
            setPreview(url)
            setRecorded(blob)
            if (videoRef.current) videoRef.current.srcObject = null
        }
        mr.start()
        mediaRef.current = mr
        setRecording(true)
        setCountdown(30)

        timerRef.current = setInterval(() => {
            setCountdown(c => {
                if (c <= 1) { stopRecording(); return 0 }
                return c - 1
            })
        }, 1000)
    }

    function stopRecording() {
        if (timerRef.current) clearInterval(timerRef.current)
        mediaRef.current?.stop()
        setRecording(false)
    }

    function retake() {
        if (preview) URL.revokeObjectURL(preview)
        setPreview(null)
        setRecorded(null)
    }

    return (
        <div className="space-y-3">
            <div className="w-full rounded-xl overflow-hidden bg-black relative">
                {preview ? (
                    <video src={preview} controls className="w-full block" />
                ) : (
                    <video ref={videoRef} muted className="w-full block" />
                )}
                {recording && (
                    <div className="absolute top-3 right-3 bg-red-600 text-white text-xs px-2 py-1 rounded-full font-mono">
                        ● {countdown}s
                    </div>
                )}
            </div>

            <div className="flex gap-2">
                {!recording && !preview && (
                    <button
                        onClick={startRecording}
                        className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-medium py-2 rounded-lg transition-colors"
                    >
                        🎥 Start Recording
                    </button>
                )}
                {recording && (
                    <button
                        onClick={stopRecording}
                        className="flex-1 bg-gray-800 hover:bg-gray-900 text-white text-sm font-medium py-2 rounded-lg transition-colors"
                    >
                        ⏹ Stop
                    </button>
                )}
                {preview && (
                    <>
                        <button
                            onClick={retake}
                            className="flex-1 border border-border hover:border-primary text-sm font-medium py-2 rounded-lg transition-colors"
                        >
                            ↩ Retake
                        </button>
                        <button
                            onClick={() => recorded && onRecorded(recorded)}
                            className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium py-2 rounded-lg transition-colors"
                        >
                            Submit Answer →
                        </button>
                    </>
                )}
            </div>
        </div>
    )
}

// ─── Turn history ─────────────────────────────────────────────────────────────

function TurnHistory({ turns }: { turns: QATurn[] }) {
    if (turns.length === 0) return null
    return (
        <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Session History</p>
            {turns.map((t, i) => (
                <Card key={i} className={`border-l-4 ${t.on_topic ? "border-l-green-500" : "border-l-red-500"}`}>
                    <CardContent className="pt-4 pb-4 space-y-2">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">Q{i + 1} · {t.personaName}</span>
                            <Badge variant={t.on_topic ? "default" : "destructive"} className="text-xs">
                                {t.on_topic ? "✓ On topic" : "✗ Off topic"}
                            </Badge>
                        </div>
                        <p className="text-sm font-medium">&ldquo;{t.question}&rdquo;</p>
                        <Separator />
                        <p className="text-xs text-muted-foreground italic">Your answer: {t.answer_summary}</p>
                        <p className="text-sm">{t.feedback}</p>
                    </CardContent>
                </Card>
            ))}
        </div>
    )
}

// ─── Main Q&A panel ───────────────────────────────────────────────────────────

export function QAPanel({ analysis, activeRoles }: {
    analysis: VideoAnalysis
    activeRoles: JudgeRole[]
}) {
    const [session, setSession] = useState<QASession>(() => loadSession())
    const [qaState, setQaState] = useState<QAState>("selecting")
    const [selectedRole, setSelectedRole] = useState<JudgeRole | null>(null)
    const [selectedPersona, setSelectedPersona] = useState<PersonaId | null>(null)
    const [currentQuestion, setCurrentQuestion] = useState<string | null>(null)
    const [lastFeedback, setLastFeedback] = useState<{ on_topic: boolean; feedback: string } | null>(null)
    const [error, setError] = useState<string | null>(null)

    // Persist session on change
    useEffect(() => { saveSession(session) }, [session])

    function handleSelect(role: JudgeRole, personaId: PersonaId | null) {
        setSelectedRole(role)
        setSelectedPersona(personaId)
    }

    async function handleAskQuestion() {
        if (!selectedRole) return
        setError(null)
        setQaState("asking")
        setCurrentQuestion(null)
        setLastFeedback(null)

        try {
            const res = await fetch("/api/qa/question", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    role: selectedRole,
                    personaId: selectedPersona,
                    analysis,
                    history: session.turns,
                }),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)
            setCurrentQuestion(data.question)
            setQaState("recording")
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to generate question")
            setQaState("selecting")
        }
    }

    async function handleAnswerSubmit(blob: Blob) {
        if (!selectedRole || !currentQuestion) return
        setError(null)
        setQaState("evaluating")

        const personaName = selectedPersona
            ? PERSONAS.find(p => p.id === selectedPersona)?.name ?? selectedRole
            : JUDGE_CONFIGS[selectedRole].label

        try {
            const formData = new FormData()
            formData.append("video", blob, "answer.webm")
            formData.append("role", selectedRole)
            formData.append("personaId", selectedPersona ?? "")
            formData.append("question", currentQuestion)
            formData.append("analysis", JSON.stringify(analysis))
            formData.append("history", JSON.stringify(session.turns))

            const res = await fetch("/api/qa/evaluate", { method: "POST", body: formData })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error)

            const newTurn: QATurn = {
                role: selectedRole,
                personaId: selectedPersona,
                personaName,
                question: currentQuestion,
                answer_summary: data.answer_summary,
                on_topic: data.on_topic,
                feedback: data.feedback,
            }

            const updated = { turns: [...session.turns, newTurn] }
            setSession(updated)
            setLastFeedback({ on_topic: data.on_topic, feedback: data.feedback })
            setQaState("done_turn")
        } catch (err) {
            setError(err instanceof Error ? err.message : "Evaluation failed")
            setQaState("recording")
        }
    }

    function handleNextQuestion() {
        setQaState("selecting")
        setCurrentQuestion(null)
        setLastFeedback(null)
    }

    const personaName = selectedPersona
        ? PERSONAS.find(p => p.id === selectedPersona)?.name
        : selectedRole ? JUDGE_CONFIGS[selectedRole].label : null

    return (
        <div className="space-y-6">
            {/* Turn history */}
            <TurnHistory turns={session.turns} />

            {session.turns.length > 0 && <Separator />}

            {/* Current state */}
            {qaState === "selecting" && (
                <div className="space-y-4">
                    <RoleSelector
                        activeRoles={activeRoles}
                        selectedRole={selectedRole}
                        selectedPersona={selectedPersona}
                        onSelect={handleSelect}
                    />
                    {selectedRole && (
                        <button
                            onClick={handleAskQuestion}
                            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium py-3 rounded-lg transition-colors"
                        >
                            Let {personaName} question me →
                        </button>
                    )}
                </div>
            )}

            {qaState === "asking" && (
                <Card>
                    <CardContent className="pt-6 pb-6 text-center space-y-2">
                        <p className="text-2xl animate-pulse">💭</p>
                        <p className="font-medium">{personaName} is thinking of a question…</p>
                    </CardContent>
                </Card>
            )}

            {(qaState === "recording" || qaState === "done_turn") && currentQuestion && (
                <Card className="border-primary/40 bg-primary/5">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                            <span>{selectedPersona ? PERSONAS.find(p => p.id === selectedPersona)?.emoji : JUDGE_CONFIGS[selectedRole!].emoji}</span>
                            {personaName} asks:
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-base font-medium leading-relaxed">&ldquo;{currentQuestion}&rdquo;</p>
                    </CardContent>
                </Card>
            )}

            {qaState === "recording" && (
                <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">Record your answer (max 30 seconds):</p>
                    <VideoRecorder onRecorded={handleAnswerSubmit} />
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

            {qaState === "done_turn" && lastFeedback && (
                <Card className={`border-l-4 ${lastFeedback.on_topic ? "border-l-green-500" : "border-l-red-500"}`}>
                    <CardContent className="pt-4 pb-4 space-y-3">
                        <div className="flex items-center gap-2">
                            <Badge variant={lastFeedback.on_topic ? "default" : "destructive"}>
                                {lastFeedback.on_topic ? "✓ On topic" : "✗ Didn't address the question"}
                            </Badge>
                        </div>
                        <p className="text-sm leading-relaxed">{lastFeedback.feedback}</p>
                        <button
                            onClick={handleNextQuestion}
                            className="w-full border border-border hover:border-primary text-sm font-medium py-2 rounded-lg transition-colors mt-2"
                        >
                            Ask another question →
                        </button>
                    </CardContent>
                </Card>
            )}

            {error && (
                <Card className="border-destructive/50 bg-destructive/5">
                    <CardContent className="pt-4">
                        <p className="text-sm text-destructive">❌ {error}</p>
                    </CardContent>
                </Card>
            )}

            {/* Clear session */}
            {session.turns.length > 0 && (
                <button
                    onClick={() => { setSession({ turns: [] }); setQaState("selecting") }}
                    className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                >
                    Clear session history
                </button>
            )}
        </div>
    )
}
