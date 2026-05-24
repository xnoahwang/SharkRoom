// Suppress MediaPipe WASM logs that pollute the Next.js dev overlay.
// Must run as early as possible — before MediaPipe initializes.

if (typeof window !== "undefined") {
    const PATTERNS = [
        "face_landmarker_graph",
        "gl_context",
        "inference_feedback_manager",
        "TensorFlow Lite XNNPACK",
        "vision_wasm_internal",
        "Graph successfully started",
        "OpenGL error checking",
        "FaceBlendshapesGraph",
        "Feedback manager requires",
        "INFO:",
        "W0524",
        "I0524",
    ]

    const suppress = (args: unknown[]) =>
        args.some(a => typeof a === "string" && PATTERNS.some(p => a.includes(p)))

    const e = console.error.bind(console)
    const w = console.warn.bind(console)
    const l = console.log.bind(console)
    const i = console.info.bind(console)

    console.error = (...a) => { if (!suppress(a)) e(...a) }
    console.warn = (...a) => { if (!suppress(a)) w(...a) }
    console.log = (...a) => { if (!suppress(a)) l(...a) }
    console.info = (...a) => { if (!suppress(a)) i(...a) }
}
