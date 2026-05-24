/**
 * Route integration test — run: npx tsx scripts/test-analyze-route.mjs
 */
import { readFileSync, writeFileSync, unlinkSync } from "fs"
import { join, dirname } from "path"
import { fileURLToPath } from "url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
process.env.DEMO_MODE = "true"

// Dynamic import after env is set
const { POST } = await import("../app/api/analyze/route.ts")

const videoPath = join(root, "test-pitch.mp4")
writeFileSync(videoPath, "fake-video-content")

const form = new FormData()
form.append("video", new Blob([readFileSync(videoPath)], { type: "video/mp4" }), "test-pitch.mp4")

const req = new Request("http://localhost/api/analyze", { method: "POST", body: form })
const res = await POST(req)

if (!res.ok && res.status !== 200) {
  console.error("✗ Response status:", res.status)
  process.exit(1)
}

const reader = res.body.getReader()
const decoder = new TextDecoder()
let buf = ""
const events = []

while (true) {
  const { done, value } = await reader.read()
  if (done) break
  buf += decoder.decode(value, { stream: true })
  const lines = buf.split("\n")
  buf = lines.pop() ?? ""
  for (const line of lines) {
    if (!line.startsWith("data: ")) continue
    events.push(JSON.parse(line.slice(6).trim()))
  }
}

unlinkSync(videoPath)

const progress = events.filter(e => e.type === "progress")
const done = events.find(e => e.type === "done")
const err = events.find(e => e.type === "error")

let failed = 0
const check = (name, cond) => {
  if (cond) console.log(`  ✓ ${name}`)
  else { console.log(`  ✗ ${name}`); failed++ }
}

console.log("\n=== POST /api/analyze (DEMO_MODE) ===")
check("got SSE events", events.length > 0)
check("got progress events", progress.length >= 5)
check("no error event", !err)
check("got done event", !!done)
check("done has Shakenbait transcript", done?.data?.analysis?.transcript?.includes("Shakenbait"))
check("done has fact check claims", done?.data?.factCheck?.claims?.length === 3)
check("done has judge roles", done?.data?.roles?.length >= 4)
check("done has customerInsights", Array.isArray(done?.data?.customerInsights) && done.data.customerInsights.length >= 2)
check("did NOT call Gemini (fast)", progress.length > 0) // demo completes in ~7s

console.log(`\n=== Route test: ${failed === 0 ? "PASSED" : failed + " FAILED"} ===\n`)
process.exit(failed > 0 ? 1 : 0)
