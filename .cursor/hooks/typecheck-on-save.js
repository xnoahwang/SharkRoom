#!/usr/bin/env node
/** Notify-only typecheck hook — never blocks saves or edits. */

const { execSync } = require("child_process")
const path = require("path")

async function main() {
  const input = await new Promise<string>((resolve) => {
    let buf = ""
    process.stdin.setEncoding("utf8")
    process.stdin.on("data", (c) => { buf += c })
    process.stdin.on("end", () => resolve(buf))
  })

  if (!/\.(ts|tsx)"/.test(input)) {
    process.exit(0)
  }

  const root = path.resolve(__dirname, "../..")
  try {
    execSync("npx tsc --noEmit", { cwd: root, stdio: "pipe", encoding: "utf8" })
  } catch (err) {
    const output = (err.stdout || err.stderr || String(err)).trim()
    const preview = output.split("\n").slice(0, 12).join("\n")
    console.log(JSON.stringify({
      additional_context: `TypeScript errors detected (notify-only, not blocking):\n${preview}`,
    }))
  }

  process.exit(0)
}

main().catch(() => process.exit(0))
