"use client"

import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision"

export interface GazeReport {
    eye_contact_pct: number
    avg_head_tilt_deg: number
    blink_count: number
    duration_sec: number
    frames_analyzed: number
}

// Patch console.error at module load time — before MediaPipe WASM initializes.
// MediaPipe uses console.error for normal INFO/WARNING logs which triggers Next.js dev overlay.
if (typeof window !== "undefined") {
    const _orig = console.error.bind(console)
    console.error = (...args: unknown[]) => {
        const msg = String(args[0] ?? "")
        if (
            msg.includes("TensorFlow Lite") ||
            msg.includes("XNNPACK") ||
            msg.includes("INFO:") ||
            msg.includes("vision_wasm") ||
            msg.includes("face_landmarker") ||
            msg.includes("gl_context") ||
            msg.includes("inference_feedback") ||
            msg.includes("Graph successfully") ||
            msg.includes("OpenGL") ||
            msg.includes("FaceBlendshapes") ||
            msg.includes("Feedback manager")
        ) return
        _orig(...args)
    }
}

// MediaPipe face landmark indices
const LEFT_EYE_INNER = 133
const RIGHT_EYE_INNER = 362
const NOSE_TIP = 1
const CHIN = 152
const LEFT_EAR = 234
const RIGHT_EAR = 454
const LEFT_EYE_OUTER = 33
const RIGHT_EYE_OUTER = 263
const LEFT_IRIS = 468
const RIGHT_IRIS = 473

let faceLandmarker: FaceLandmarker | null = null

export async function loadFaceLandmarker(): Promise<FaceLandmarker> {
    if (faceLandmarker) return faceLandmarker

    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
    )

    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "CPU",
        },
        outputFaceBlendshapes: true,
        runningMode: "VIDEO",
        numFaces: 1,
    })

    return faceLandmarker
}

// Estimate if gaze is toward camera using head yaw + iris position
function isLookingAtCamera(landmarks: { x: number; y: number; z: number }[]): boolean {
    const nose = landmarks[NOSE_TIP]
    const leftEar = landmarks[LEFT_EAR]
    const rightEar = landmarks[RIGHT_EAR]
    const leftInner = landmarks[LEFT_EYE_INNER]
    const rightInner = landmarks[RIGHT_EYE_INNER]
    const chin = landmarks[CHIN]

    if (!nose || !leftEar || !rightEar) return false

    const faceWidth = Math.abs(rightEar.x - leftEar.x)
    if (faceWidth < 0.01) return false

    // Head yaw
    const yawRatio = Math.abs(nose.x - (leftEar.x + rightEar.x) / 2) / faceWidth

    // Head pitch
    let pitchRatio = 0
    if (leftInner && rightInner && chin) {
        const eyeMidY = (leftInner.y + rightInner.y) / 2
        const faceHeight = Math.abs(chin.y - eyeMidY) || 0.1
        pitchRatio = Math.abs(nose.y - eyeMidY) / faceHeight
    }

    // Iris offset
    let irisOffset = 0
    const leftIris = landmarks[LEFT_IRIS]
    const rightIris = landmarks[RIGHT_IRIS]
    const leftOuter = landmarks[LEFT_EYE_OUTER]
    const rightOuter = landmarks[RIGHT_EYE_OUTER]
    if (leftIris && rightIris && leftOuter && rightOuter && leftInner && rightInner) {
        const leftEyeW = Math.abs(leftInner.x - leftOuter.x) || 0.01
        const rightEyeW = Math.abs(rightInner.x - rightOuter.x) || 0.01
        const leftOff = Math.abs(leftIris.x - (leftInner.x + leftOuter.x) / 2) / leftEyeW
        const rightOff = Math.abs(rightIris.x - (rightInner.x + rightOuter.x) / 2) / rightEyeW
        irisOffset = (leftOff + rightOff) / 2
    }

    // Debug log ~2% of frames so you can calibrate thresholds
    if (Math.random() < 0.02) {
        console.log(`[gaze] yaw:${yawRatio.toFixed(3)} pitch:${pitchRatio.toFixed(3)} iris:${irisOffset.toFixed(3)}`)
    }

    // Relaxed thresholds — tune based on debug output
    return yawRatio < 0.18 && pitchRatio < 0.45 && (irisOffset === 0 || irisOffset < 0.35)
}

// Calculate head tilt in degrees from horizontal
function getHeadTiltDeg(landmarks: { x: number; y: number; z: number }[]): number {
    const leftEye = landmarks[LEFT_EYE_INNER]
    const rightEye = landmarks[RIGHT_EYE_INNER]
    if (!leftEye || !rightEye) return 0
    const dx = rightEye.x - leftEye.x
    const dy = rightEye.y - leftEye.y
    return Math.abs(Math.atan2(dy, dx) * (180 / Math.PI))
}

// Detect blink from blendshapes
function isBlink(blendshapes: { categoryName: string; score: number }[]): boolean {
    const leftBlink = blendshapes.find(b => b.categoryName === "eyeBlinkLeft")?.score ?? 0
    const rightBlink = blendshapes.find(b => b.categoryName === "eyeBlinkRight")?.score ?? 0
    return leftBlink > 0.6 && rightBlink > 0.6
}

export class GazeTracker {
    private landmarker: FaceLandmarker
    private frames = 0
    private gazeFrames = 0
    private totalTilt = 0
    private blinkCount = 0
    private wasBlinking = false
    private startTime = Date.now()
    private lastTimestamp = -1

    constructor(landmarker: FaceLandmarker) {
        this.landmarker = landmarker
        this.startTime = Date.now()
    }

    processFrame(video: HTMLVideoElement): void {
        if (video.readyState < 2) return
        const now = performance.now()
        // MediaPipe requires strictly increasing timestamps
        if (now <= this.lastTimestamp) return
        this.lastTimestamp = now

        let result
        try {
            result = this.landmarker.detectForVideo(video, now)
        } catch { return }

        if (!result?.faceLandmarks?.length) return

        const landmarks = result.faceLandmarks[0]
        const blendshapes = result.faceBlendshapes?.[0]?.categories ?? []

        this.frames++

        if (isLookingAtCamera(landmarks)) this.gazeFrames++
        this.totalTilt += getHeadTiltDeg(landmarks)

        const blinking = isBlink(blendshapes)
        if (blinking && !this.wasBlinking) this.blinkCount++
        this.wasBlinking = blinking
    }

    getReport(): GazeReport {
        const duration_sec = (Date.now() - this.startTime) / 1000
        return {
            eye_contact_pct: this.frames > 0 ? Math.round((this.gazeFrames / this.frames) * 100) : 0,
            avg_head_tilt_deg: this.frames > 0 ? Math.round(this.totalTilt / this.frames * 10) / 10 : 0,
            blink_count: this.blinkCount,
            duration_sec: Math.round(duration_sec),
            frames_analyzed: this.frames,
        }
    }
}
