"use client"

import { useEffect, useRef } from "react"

/** Lightweight dust-in-spotlight particles — no Three.js, demo-safe. */
export function StudioCanvas({ active = true }: { active?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!active) return
    const canvas = ref.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let raf = 0
    let w = 0
    let h = 0

    const particles = Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.4 + Math.random() * 1.2,
      vx: (Math.random() - 0.5) * 0.00015,
      vy: -0.0002 - Math.random() * 0.0003,
      a: 0.08 + Math.random() * 0.25,
    }))

    function resize() {
      const dpr = Math.min(window.devicePixelRatio ?? 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas!.width = w * dpr
      canvas!.height = h * dpr
      canvas!.style.width = `${w}px`
      canvas!.style.height = `${h}px`
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h)
      const cx = w * 0.5
      const cy = h * 0.22

      for (const p of particles) {
        p.x += p.vx
        p.y += p.vy
        if (p.y < 0) {
          p.y = 1
          p.x = Math.random()
        }
        if (p.x < 0 || p.x > 1) p.x = (p.x + 1) % 1

        const px = p.x * w
        const py = p.y * h
        const dx = px - cx
        const dy = py - cy
        const dist = Math.sqrt(dx * dx + dy * dy)
        const spot = Math.max(0, 1 - dist / (w * 0.55))
        const alpha = p.a * spot

        ctx!.beginPath()
        ctx!.fillStyle = `rgba(212, 168, 83, ${alpha})`
        ctx!.arc(px, py, p.r, 0, Math.PI * 2)
        ctx!.fill()
      }

      raf = requestAnimationFrame(draw)
    }

    resize()
    draw()
    window.addEventListener("resize", resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", resize)
    }
  }, [active])

  if (!active) return null

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 opacity-60"
    />
  )
}
