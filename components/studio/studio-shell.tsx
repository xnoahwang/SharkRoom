"use client"

import { StudioCanvas } from "./studio-canvas"

export function StudioShell({
  children,
  showParticles = true,
}: {
  children: React.ReactNode
  showParticles?: boolean
}) {
  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div
        className="pointer-events-none fixed inset-0 z-0 studio-spotlight"
        aria-hidden
      />
      <StudioCanvas active={showParticles} />
      <div className="studio-vignette pointer-events-none fixed inset-0 z-[1]" aria-hidden />
      <div className="studio-grain pointer-events-none fixed inset-0 z-[1]" aria-hidden />
      <div className="relative z-10">{children}</div>
    </div>
  )
}
