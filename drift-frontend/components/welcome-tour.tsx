"use client"

import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import {
  ArrowRight,
  BarChart3,
  Compass,
  LayoutDashboard,
  Swords,
  X,
} from "lucide-react"

import type { UserProfile } from "@/lib/api"
import { dismissWelcomeTour, shouldShowWelcomeTour } from "@/lib/onboarding"
import { AnimatedWelcomeText } from "@/components/ui/animated-welcome-text"
import { cn } from "@/lib/utils"

type WelcomeTourProps = {
  user: UserProfile | null
}

const TOUR_STEPS = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    accent: "from-cyan-400/25 to-blue-500/15",
    description:
      "Get a clean read on your holdings, market value, concentration, and real portfolio signal in one place.",
    bullets: ["Portfolio snapshot", "Live quotes and PnL", "Quick add and edit flow"],
  },
  {
    title: "Optimizer",
    href: "/optimizer",
    icon: BarChart3,
    accent: "from-violet-400/25 to-fuchsia-500/15",
    description:
      "Model risk-adjusted allocations and see how your current book compares to a more efficient frontier.",
    bullets: ["Sharpe and VaR", "Risk tolerance controls", "Allocation suggestions"],
  },
  {
    title: "Playground",
    href: "/playground",
    icon: Swords,
    accent: "from-emerald-400/25 to-cyan-500/15",
    description:
      "Replay historical markets candle by candle so new users can build intuition before risking real capital.",
    bullets: ["Replay sessions", "Realistic fees and slippage", "Progression and analytics"],
  },
  {
    title: "Profile",
    href: "/settings",
    icon: LayoutDashboard,
    accent: "from-amber-300/25 to-orange-500/15",
    description:
      "Check your account details, workspace preferences, and the rest of the control room from one place.",
    bullets: ["Profile summary", "Workspace preferences", "Session controls"],
  },
] as const

export function WelcomeTour({ user }: WelcomeTourProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState<"intro" | "tour">("intro")
  const [stepIndex, setStepIndex] = useState(0)
  const [introComplete, setIntroComplete] = useState(false)

  useEffect(() => {
    if (!user) {
      return
    }

    if (shouldShowWelcomeTour(user.id)) {
      const frame = window.requestAnimationFrame(() => {
        setOpen(true)
        setStage("intro")
        setIntroComplete(false)
        setStepIndex(0)
      })
      return () => window.cancelAnimationFrame(frame)
    }
  }, [user])

  const step = TOUR_STEPS[stepIndex]
  const isLastStep = stepIndex === TOUR_STEPS.length - 1
  const StepIcon = step.icon
  const progress = useMemo(
    () => `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%`,
    [stepIndex],
  )

  if (!open || !user) {
    return null
  }

  const activeUser = user

  function closeTour() {
    dismissWelcomeTour(activeUser.id)
    setOpen(false)
  }

  function openFeature() {
    dismissWelcomeTour(activeUser.id)
    setOpen(false)
    router.push(step.href)
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-5">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/72 backdrop-blur-[6px]"
        onClick={closeTour}
      />

      <section className="relative z-10 w-full max-w-2xl overflow-hidden rounded-[2rem] border border-white/10 bg-[#0d0d14]/70 text-white shadow-[0_40px_120px_rgba(0,0,0,0.45)] backdrop-blur-3xl xl:max-w-[68rem]">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />

        {stage === "intro" ? (
          <div className="relative flex min-h-[27rem] flex-col justify-between bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.12),_transparent_38%)] px-5 py-5 sm:px-6 xl:px-8">
            <div className="flex justify-end">
              <button
                aria-label="Close welcome tour"
                className="rounded-full border border-white/10 bg-white/[0.05] p-2 text-white/65 transition hover:bg-white/[0.1] hover:text-white"
                onClick={closeTour}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center py-6 text-center">
              <AnimatedWelcomeText
                className="max-w-3xl text-4xl font-semibold tracking-[-0.06em] text-white sm:text-5xl xl:text-6xl"
                duration={1.55}
                delay={0.06}
                onAnimationComplete={() => setIntroComplete(true)}
                text="Welcome to Drift"
              />
            </div>

            <div className="flex flex-col items-center justify-center gap-3">
              {introComplete ? (
                <button
                  className="animate-pulse rounded-full border border-cyan-300/30 bg-white/[0.08] px-5 py-2.5 text-sm font-medium text-white shadow-[0_0_32px_rgba(34,211,238,0.12)] transition hover:bg-white/[0.14]"
                  onClick={() => setStage("tour")}
                  type="button"
                >
                  Let&apos;s go
                </button>
              ) : (
                <span className="text-sm text-white/35">Loading your tour...</span>
              )}
              <button
                className="text-sm text-white/50 transition hover:text-white"
                onClick={closeTour}
                type="button"
              >
                Skip intro
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-5 sm:px-6 xl:px-8">
              <div>
                <h2 className="max-w-xl text-2xl font-semibold tracking-[-0.05em] text-balance sm:text-3xl xl:max-w-2xl xl:text-4xl">
                  Welcome to Drift
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-6 text-white/65 sm:text-[15px] xl:max-w-2xl xl:text-base xl:leading-7">
                  Here&apos;s a quick walkthrough of the surfaces you can use right away. Click next to
                  move through the flow, or jump straight into a feature.
                </p>
              </div>

              <button
                aria-label="Close welcome tour"
                className="rounded-full border border-white/10 bg-white/[0.05] p-2 text-white/65 transition hover:bg-white/[0.1] hover:text-white"
                onClick={closeTour}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 pt-5 sm:px-6 xl:px-8">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-violet-300 to-fuchsia-300 transition-all duration-500"
                  style={{ width: progress }}
                />
              </div>
            </div>

            <div className="grid gap-4 px-5 py-5 sm:px-6 xl:grid-cols-[1.1fr_0.9fr] xl:gap-5 xl:px-8 xl:py-6">
              <article
                className={cn(
                  "rounded-[1.55rem] border border-white/10 bg-gradient-to-br p-5 xl:rounded-[1.75rem] xl:p-6",
                  step.accent,
                )}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-black/20">
                    <StepIcon className="h-5 w-5 text-white" />
                  </div>
                  <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-xs text-white/65">
                    Step {stepIndex + 1} of {TOUR_STEPS.length}
                  </span>
                </div>

                <h3 className="mt-5 text-xl font-semibold tracking-tight xl:text-2xl">{step.title}</h3>
                <p className="mt-3 text-sm leading-6 text-white/72 xl:leading-7">{step.description}</p>

                <ul className="mt-5 space-y-3">
                  {step.bullets.map((bullet) => (
                    <li
                      className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/78"
                      key={bullet}
                    >
                      <Compass className="mt-0.5 h-4 w-4 shrink-0 text-cyan-200" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </article>

              <aside className="space-y-3">
                {TOUR_STEPS.map((tourStep, index) => {
                  const active = index === stepIndex
                  const TourStepIcon = tourStep.icon
                  return (
                    <button
                      className={cn(
                        "flex w-full items-start gap-3 rounded-[1.2rem] border px-4 py-3.5 text-left transition xl:rounded-[1.35rem] xl:py-4",
                        active
                          ? "border-cyan-300/35 bg-cyan-300/10 text-white"
                          : "border-white/10 bg-white/[0.03] text-white/65 hover:border-white/20 hover:bg-white/[0.05]",
                      )}
                      key={tourStep.title}
                      onClick={() => setStepIndex(index)}
                      type="button"
                    >
                      <span
                        className={cn(
                          "mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                          active ? "border-cyan-300/35 bg-cyan-300/10" : "border-white/10 bg-black/20",
                        )}
                      >
                        <TourStepIcon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{tourStep.title}</span>
                        <span className="mt-1 block text-xs leading-5 text-white/50">{tourStep.description}</span>
                      </span>
                    </button>
                  )
                })}
              </aside>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 xl:px-8">
              <button
                className="text-sm text-white/50 transition hover:text-white"
                onClick={closeTour}
                type="button"
              >
                Skip tour
              </button>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  className="inline-flex items-center justify-center rounded-full border border-white/12 bg-white/[0.05] px-4 py-2.5 text-sm text-white/80 transition hover:bg-white/[0.09] hover:text-white"
                  onClick={openFeature}
                  type="button"
                >
                  Open {step.title}
                </button>

                <button
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-slate-950 transition hover:-translate-y-0.5"
                  onClick={() => {
                    if (isLastStep) {
                      closeTour()
                      return
                    }
                    setStepIndex((current) => current + 1)
                  }}
                  type="button"
                >
                  {isLastStep ? "Start exploring" : "Next"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
