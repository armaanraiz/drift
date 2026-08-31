"use client"

import { Award, Trophy } from "lucide-react"

import type { PlaygroundBadge, PlaygroundProgression } from "@/lib/api"

type ProgressionPanelProps = {
  progression: PlaygroundProgression
  achievements: PlaygroundBadge[]
}

export function ProgressionPanel({ progression, achievements }: ProgressionPanelProps) {
  const xpToNext = Math.max(1, progression.level * 100)
  const xpProgress = Math.min(100, (progression.xp_points % xpToNext) * (100 / xpToNext))

  return (
    <section className="rounded-2xl border border-white/10 bg-black/25 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Progression</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/25 bg-violet-300/10 px-2.5 py-0.5 text-xs text-violet-100">
          <Trophy className="h-3 w-3" />
          Lv. {progression.level}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-end justify-between text-xs text-white/55">
          <span>{progression.xp_points} XP</span>
          <span>Next in {Math.max(0, xpToNext - (progression.xp_points % xpToNext))} XP</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300"
            style={{ width: `${xpProgress}%` }}
          />
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-white/55">Missions</dt>
          <dd className="text-white">{progression.missions_completed}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Grade</dt>
          <dd className="text-white">{progression.session_grade}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <p className="flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-white/45">
          <Award className="h-3 w-3" />
          Achievements
        </p>
        {achievements.length === 0 ? (
          <p className="mt-2 text-sm text-white/55">
            No badges yet. Complete missions during your session to earn them.
          </p>
        ) : (
          <div className="mt-2 grid gap-2">
            {achievements.map((badge) => (
              <div
                className="rounded-xl border border-cyan-300/25 bg-cyan-300/[0.07] p-3"
                key={badge.slug}
              >
                <p className="text-sm font-medium text-cyan-50">{badge.title}</p>
                <p className="mt-1 text-xs text-cyan-50/75">{badge.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
