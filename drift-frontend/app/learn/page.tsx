"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  PlayCircle,
  Sparkles,
} from "lucide-react"

import { AppShell } from "@/components/app-shell"
import { clearAuth, readToken } from "@/lib/auth"
import { cn } from "@/lib/utils"

type Course = {
  id: string
  title: string
  subtitle: string
  level: "Beginner" | "Intermediate" | "Advanced"
  duration: string
  reward: number
  tag: string
  lessons: string[]
  locked: boolean
  accent: string
}

const COURSES: Course[] = [
  {
    id: "market-fundamentals",
    title: "Market Fundamentals",
    subtitle:
      "Learn how public markets work, the language of tickers, and the habits that separate investors from gamblers.",
    level: "Beginner",
    duration: "35 min",
    reward: 150,
    tag: "Free",
    lessons: [
      "What is a stock and why prices move",
      "Reading a candlestick chart",
      "Long vs short: the mental model",
      "Position sizing & risk per trade",
    ],
    locked: false,
    accent: "from-emerald-500/15 via-emerald-500/5 to-transparent",
  },
  {
    id: "playground-operator",
    title: "Playground Operator",
    subtitle:
      "A guided tour of the Drift Playground — from launching a replay to setting stop-loss and take-profit with confidence.",
    level: "Beginner",
    duration: "25 min",
    reward: 120,
    tag: "Free",
    lessons: [
      "Starting a replay with real historical data",
      "Anatomy of the chart and panel surface",
      "Placing market & limit orders",
      "Using SL/TP to automate exits",
    ],
    locked: false,
    accent: "from-cyan-500/15 via-cyan-500/5 to-transparent",
  },
  {
    id: "portfolio-construction",
    title: "Portfolio Construction",
    subtitle:
      "Sharpen your allocation instinct — diversification math, correlation clusters, and the efficient frontier explained without jargon.",
    level: "Intermediate",
    duration: "55 min",
    reward: 260,
    tag: "Coming soon",
    lessons: [
      "Why correlation matters more than beta",
      "Building a base-case allocation",
      "Stress testing: VaR and drawdown simulations",
      "Rebalancing rules that actually scale",
    ],
    locked: true,
    accent: "from-violet-500/15 via-violet-500/5 to-transparent",
  },
  {
    id: "risk-engineering",
    title: "Risk Engineering",
    subtitle:
      "Turn risk from a feeling into an equation. Design guardrails, model shocks, and avoid the blow-ups that retire portfolios.",
    level: "Intermediate",
    duration: "1h 10min",
    reward: 320,
    tag: "Coming soon",
    lessons: [
      "Kelly, half-Kelly, and drawdown limits",
      "Monte Carlo for real portfolios",
      "Designing your personal risk budget",
      "Tail hedges that don't bleed you dry",
    ],
    locked: true,
    accent: "from-amber-500/15 via-amber-500/5 to-transparent",
  },
  {
    id: "quant-strategies",
    title: "Quant Strategies 101",
    subtitle:
      "Go from narrative trading to quantitative systems — momentum, mean-reversion, and the pitfalls of backtest overfitting.",
    level: "Advanced",
    duration: "1h 30min",
    reward: 420,
    tag: "Coming soon",
    lessons: [
      "Momentum and mean-reversion signals",
      "Backtesting without fooling yourself",
      "Walk-forward validation, the honest way",
      "Shipping a signal to the Playground",
    ],
    locked: true,
    accent: "from-rose-500/15 via-rose-500/5 to-transparent",
  },
  {
    id: "macro-decoder",
    title: "Macro Decoder",
    subtitle:
      "Make sense of rate decisions, CPI prints, and earnings cycles. Decode how macro flows through to stock prices.",
    level: "Advanced",
    duration: "1h 5min",
    reward: 360,
    tag: "Coming soon",
    lessons: [
      "The rate cycle and discount rates",
      "Inflation regimes and rotating sectors",
      "Reading earnings seasons like a pro",
      "Positioning portfolios around macro surprises",
    ],
    locked: true,
    accent: "from-sky-500/15 via-sky-500/5 to-transparent",
  },
]

function levelTone(level: Course["level"]): string {
  if (level === "Beginner") return "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
  if (level === "Intermediate") return "border-amber-400/30 bg-amber-500/10 text-amber-100"
  return "border-rose-400/30 bg-rose-500/10 text-rose-100"
}

export default function LearnAndEarnPage() {
  const router = useRouter()
  const [hydrating, setHydrating] = useState(true)

  useEffect(() => {
    const stored = readToken()
    if (!stored) {
      router.replace("/signin")
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration gate
    setHydrating(false)
  }, [router])

  function onSignOut() {
    clearAuth()
    router.push("/signin")
  }

  if (hydrating) {
    return (
      <AppShell title="Learn & Earn" subtitle="Loading..." onSignOut={onSignOut}>
        <p className="text-sm text-white/60">Loading courses...</p>
      </AppShell>
    )
  }

  const freeCourses = COURSES.filter((course) => !course.locked)
  const lockedCourses = COURSES.filter((course) => course.locked)
  const totalXp = COURSES.reduce((acc, course) => acc + course.reward, 0)

  return (
    <AppShell
      eyebrow="Drift Academy"
      subtitle="Level up trading literacy. Earn XP with every completed lesson and climb the operator ranks."
      title="Learn & Earn"
      onSignOut={onSignOut}
    >
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-violet-500/15 via-cyan-400/10 to-emerald-400/10 p-6">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.35),transparent_60%)]" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-violet-200/80">
              <Sparkles className="h-3 w-3" /> New curriculum
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-white sm:text-3xl">
              Trade smarter. Earn XP. Unlock badges.
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/75">
              Bite-size lessons paired with the Playground. Finish a module and XP flows straight
              into your operator progression.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-white/70">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1">
                <BookOpen className="h-3.5 w-3.5" /> {COURSES.length} modules
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1">
                <Award className="h-3.5 w-3.5" /> {totalXp.toLocaleString()} XP on the table
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-emerald-100">
                <CheckCircle2 className="h-3.5 w-3.5" /> 2 free modules available now
              </span>
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-black/25 p-4 text-right">
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/55">Your progress</p>
            <p className="mt-2 text-3xl font-semibold text-white">0 XP</p>
            <p className="text-xs text-white/55">Complete a lesson to get on the board</p>
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-cyan-200/70">Available now</p>
            <h2 className="mt-1 text-xl font-semibold">Free starter modules</h2>
          </div>
          <p className="text-xs text-white/45">Unlock XP and earn a Drift Academy badge.</p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {freeCourses.map((course) => (
            <article
              key={course.id}
              className={cn(
                "relative overflow-hidden rounded-2xl border border-white/10 bg-black/30 p-5 transition hover:border-white/25",
              )}
            >
              <div
                className={cn(
                  "pointer-events-none absolute inset-0 opacity-60 blur-2xl",
                  `bg-gradient-to-br ${course.accent}`,
                )}
              />
              <div className="relative">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-white/55">
                      <GraduationCap className="h-3 w-3" />
                      Module
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-white">{course.title}</h3>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-400/15 px-2.5 py-1 text-[11px] font-medium text-emerald-100">
                    <CheckCircle2 className="h-3 w-3" />
                    {course.tag}
                  </span>
                </div>

                <p className="mt-2 text-sm leading-6 text-white/70">{course.subtitle}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/65">
                  <span className={cn("rounded-full border px-2 py-0.5", levelTone(course.level))}>
                    {course.level}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5">
                    <Clock className="h-3 w-3" />
                    {course.duration}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5">
                    <Award className="h-3 w-3" />
                    {course.reward} XP
                  </span>
                </div>

                <ul className="mt-4 space-y-1.5 text-sm text-white/70">
                  {course.lessons.map((lesson) => (
                    <li key={lesson} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-300" />
                      {lesson}
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-[0_12px_30px_rgba(255,255,255,0.15)] transition hover:translate-y-[-1px]"
                >
                  <PlayCircle className="h-4 w-4" />
                  Start module
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-amber-200/80">Coming soon</p>
            <h2 className="mt-1 text-xl font-semibold">Advanced tracks in production</h2>
          </div>
          <p className="text-xs text-white/45">We are polishing each lesson.</p>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lockedCourses.map((course) => (
            <article
              key={course.id}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-black/30 p-5"
            >
              <div
                className={cn(
                  "pointer-events-none absolute inset-0 opacity-40 blur-2xl transition group-hover:opacity-60",
                  `bg-gradient-to-br ${course.accent}`,
                )}
              />
              <div className="absolute inset-0 bg-[#0a0a12]/55 backdrop-blur-[2px]" />

              <div className="relative">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-white/45">
                      <GraduationCap className="h-3 w-3" />
                      Module
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-white/85">{course.title}</h3>
                  </div>
                  <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-100">
                    {course.tag}
                  </span>
                </div>

                <p className="mt-2 text-sm leading-6 text-white/55">{course.subtitle}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/55">
                  <span className={cn("rounded-full border px-2 py-0.5", levelTone(course.level))}>
                    {course.level}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5">
                    <Clock className="h-3 w-3" />
                    {course.duration}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5">
                    <Award className="h-3 w-3" />
                    {course.reward} XP
                  </span>
                </div>

                <ul className="mt-4 space-y-1.5 text-sm text-white/55">
                  {course.lessons.map((lesson) => (
                    <li key={lesson} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 rounded-full bg-white/30" />
                      {lesson}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </section>
    </AppShell>
  )
}
