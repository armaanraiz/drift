"use client"

import dynamic from "next/dynamic"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { readToken } from "@/lib/auth"
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Check,
  ChevronDown,
  LayoutDashboard,
  LineChart,
  ShieldCheck,
  Swords,
} from "lucide-react"

const Hyperspeed = dynamic(() => import("@/components/Hyperspeed"), { ssr: false })
import StaggeredMenu from "@/components/StaggeredMenu"

const featureCards = [
  {
    id: "dashboard",
    icon: LayoutDashboard,
    eyebrow: "Dashboard",
    title: "Track holdings, see real return.",
    description:
      "Add stocks once—Drift routes them into US or AUS books automatically, pulls live quotes, and surfaces PnL, cost basis, and exposure at a glance.",
  },
  {
    id: "optimizer",
    icon: BarChart3,
    eyebrow: "Optimizer",
    title: "Turn your book into an efficient frontier.",
    description:
      "Markowitz mean-variance optimization across your own holdings. Dial in risk tolerance, see volatility, Sharpe, and 95% VaR in one pass.",
  },
  {
    id: "playground",
    icon: Swords,
    eyebrow: "Playground",
    title: "Replay markets, test conviction.",
    description:
      "Candle-by-candle replay with realistic fees, slippage, and latency. Practice execution, watch analytics update live, build discipline.",
  },
]

const ribbonItems = [
  "Holdings Tracker",
  "Efficient Frontier",
  "Sharpe & VaR",
  "Market Replay",
  "Order Book Simulation",
  "Risk Rails",
  "Session Analytics",
  "Inflation-Aware View",
]

const heroLetters = ["D", "r", "i", "f", "t"]

const pricingTiers = [
  {
    name: "Starter",
    price: "$0",
    cadence: "/month",
    description: "For new investors who want a clean read on their portfolio without noise.",
    badge: "Best place to begin",
    href: "/signup/",
    cta: "Start free",
    featured: false,
    features: [
      "Portfolio dashboard and holdings tracking",
      "Live quote lookups across US and AUS markets",
      "One-click access to the replay playground",
    ],
  },
  {
    name: "Pro",
    price: "$12",
    cadence: "/month",
    description: "For serious operators who want richer analysis, more context, and faster iteration.",
    badge: "Most popular",
    href: "/signup/",
    cta: "Try Pro",
    featured: true,
    features: [
      "Everything in Starter",
      "Advanced optimizer views and frontier comparisons",
      "Expanded replay analytics and progression insights",
    ],
  },
  {
    name: "Team",
    price: "$39",
    cadence: "/month",
    description: "For clubs, societies, and small teams learning and reviewing trades together.",
    badge: "Built for groups",
    href: "/signup/",
    cta: "Talk to us",
    featured: false,
    features: [
      "Shared workspaces for group reviews",
      "Team-level settings and guided onboarding",
      "Priority support for classroom and society use",
    ],
  },
] as const

const menuItems = [
  { label: "Home", ariaLabel: "Go to home section", link: "#top" },
  { label: "About", ariaLabel: "Learn what Drift does", link: "#about" },
  { label: "Features", ariaLabel: "View product features", link: "#features" },
  { label: "Pricing", ariaLabel: "View Drift pricing tiers", link: "#pricing" },
  { label: "Preview", ariaLabel: "View the product preview", link: "#preview" },
  { label: "Sign in", ariaLabel: "Sign in to your account", link: "/signin/" },
]

const socialItems = [
  { label: "GitHub", link: "https://github.com" },
  { label: "LinkedIn", link: "https://linkedin.com" },
  { label: "Contact", link: "mailto:hello@drift.app" },
]

export default function Page() {
  const router = useRouter()
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    if (readToken()) {
      router.replace("/dashboard")
      return
    }
    // Delay one frame so the DOM is fully painted before Hyperspeed mounts
    requestAnimationFrame(() => setChecked(true))
  }, [router])

  const hyperspeedOptions = useMemo(
    () => ({
      onSpeedUp: () => {},
      onSlowDown: () => {},
      distortion: "turbulentDistortion",
      length: 400,
      roadWidth: 10,
      islandWidth: 2,
      lanesPerRoad: 3,
      fov: 90,
      fovSpeedUp: 150,
      speedUp: 2,
      carLightsFade: 0.4,
      totalSideLightSticks: 20,
      lightPairsPerRoadWay: 40,
      shoulderLinesWidthPercentage: 0.05,
      brokenLinesWidthPercentage: 0.1,
      brokenLinesLengthPercentage: 0.5,
      lightStickWidth: [0.12, 0.5] as [number, number],
      lightStickHeight: [1.3, 1.7] as [number, number],
      movingAwaySpeed: [60, 80] as [number, number],
      movingCloserSpeed: [-120, -160] as [number, number],
      carLightsLength: [12, 80] as [number, number],
      carLightsRadius: [0.05, 0.14] as [number, number],
      carWidthPercentage: [0.3, 0.5] as [number, number],
      carShiftX: [-0.8, 0.8] as [number, number],
      carFloorSeparation: [0, 5] as [number, number],
      colors: {
        roadColor: 526344,
        islandColor: 657930,
        background: 0,
        shoulderLines: 1250072,
        brokenLines: 1250072,
        leftCars: [14177983, 6770850, 12732332],
        rightCars: [242627, 941733, 3294549],
        sticks: 242627,
      },
    }),
    [],
  )

  if (!checked) {
    return <div className="fixed inset-0 bg-black" />
  }

  return (
    <main id="top" className="bg-[#030712] text-white">
      <StaggeredMenu
        position="right"
        items={menuItems}
        socialItems={socialItems}
        displaySocials
        displayItemNumbering
        menuButtonColor="#f8fafc"
        openMenuButtonColor="#f8fafc"
        changeMenuColorOnOpen={false}
        colors={["#FF7DC9", "#7DFFF4"]}
        logoUrl=""
        accentColor="#8ee7ff"
        isFixed
      />

      <section className="relative min-h-svh overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute inset-0">
            <Hyperspeed effectOptions={hyperspeedOptions} />
          </div>
          <div className="drift-grid absolute inset-0 opacity-25" />
          <div className="drift-float absolute left-[8%] top-[18%] h-40 w-40 rounded-full bg-cyan-400/12 blur-3xl" />
          <div className="drift-float-slow drift-float-delay absolute bottom-[18%] right-[10%] h-48 w-48 rounded-full bg-fuchsia-500/10 blur-3xl" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(125,211,252,0.14),_transparent_24%),linear-gradient(to_bottom,_rgba(1,4,12,0.08),_rgba(1,4,12,0.24)_48%,_rgba(1,4,12,0.72)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#030712] to-transparent" />
        </div>

        <div className="relative z-10 mx-auto flex min-h-svh w-full max-w-7xl flex-col px-4 pb-10 pt-4 sm:px-6 lg:px-8">
          <div className="flex flex-1 items-center justify-center">
            <div className="relative mx-auto max-w-6xl text-center">

              <h1 className="drift-title mt-5 inline-flex text-7xl font-semibold text-balance text-white sm:text-8xl md:text-[9rem] lg:text-[11rem]">
                {heroLetters.map((letter, index) => (
                  <span
                    key={`${letter}-${index}`}
                    className="drift-letter"
                    style={{ transitionDelay: `${index * 28}ms` }}
                  >
                    {letter}
                  </span>
                ))}
              </h1>

              <p className="mx-auto mt-4 max-w-3xl text-2xl font-medium tracking-[-0.04em] text-white/45 sm:text-3xl">
                Understand the truth behind your portfolio.
              </p>

              <p className="mx-auto mt-6 max-w-3xl text-lg leading-8 text-white/75 sm:text-xl">
                Track holdings, optimize allocations, and replay markets—all in one cinematic
                terminal built for focus, clarity, and real learning.
              </p>

              <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <a
                  href="/signup/"
                  className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-slate-950 shadow-[0_12px_40px_rgba(255,255,255,0.18)] transition hover:translate-y-[-1px]"
                >
                  Start for free
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </a>
                <a
                  href="/signin/"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/[0.07] px-6 py-3 text-sm font-medium text-white/90 backdrop-blur-xl transition hover:bg-white/12"
                >
                  Sign in
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-white/45">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300/80" />
                  JWT-secured sessions
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <LineChart className="h-3.5 w-3.5 text-cyan-300/80" />
                  Live quotes · US &amp; AUS
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BrainCircuit className="h-3.5 w-3.5 text-fuchsia-300/80" />
                  Educational, not advice
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-center pb-2">
            <a
              href="#about"
              className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white"
            >
              Scroll to explore
              <ChevronDown className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      <section className="overflow-hidden border-y border-slate-200 bg-white/70 py-4 backdrop-blur-xl dark:border-white/10 dark:bg-black/30">
        <div className="drift-marquee flex gap-3 text-sm text-slate-600 dark:text-white/65">
          {[...ribbonItems, ...ribbonItems].map((item, index) => (
            <div
              key={`${item}-${index}`}
              className="flex items-center gap-3 whitespace-nowrap rounded-full border border-slate-200 bg-white/85 px-4 py-2 shadow-[0_10px_24px_rgba(15,23,42,0.05)] dark:border-white/10 dark:bg-white/[0.04] dark:shadow-none"
            >
              <span className="h-2 w-2 rounded-full bg-cyan-500 dark:bg-cyan-300" />
              {item}
            </div>
          ))}
        </div>
      </section>

      <section id="about" className="border-t border-slate-200 bg-slate-50 scroll-mt-28 dark:border-white/10 dark:bg-[#030712]">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.28em] text-cyan-600/80 dark:text-cyan-200/70">About</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-balance sm:text-5xl">
              Numbers without narrative lie. Drift fixes that.
            </h2>
            <p className="mt-5 text-base leading-8 text-slate-600 sm:text-lg dark:text-white/62">
              Most dashboards throw raw values and generic charts at you. Drift focuses on what
              actually matters—cost basis, market value, concentration, and risk-adjusted
              return—so you can read your book in seconds instead of minutes.
            </p>
            <div className="mt-6 grid max-w-md grid-cols-3 gap-4 text-sm text-slate-600 dark:text-white/70">
              <div>
                <p className="text-2xl font-semibold text-slate-950 dark:text-white">3</p>
                <p className="text-xs text-slate-500 dark:text-white/50">Surfaces, one flow</p>
              </div>
              <div>
                <p className="text-2xl font-semibold text-slate-950 dark:text-white">US · AUS</p>
                <p className="text-xs text-slate-500 dark:text-white/50">Dual markets</p>
              </div>
              <div>
                <p className="text-2xl font-semibold text-slate-950 dark:text-white">Fast</p>
                <p className="text-xs text-slate-500 dark:text-white/50">Decision loops</p>
              </div>
            </div>
          </div>

          <div id="features" className="grid gap-5 scroll-mt-28 md:grid-cols-3">
            {featureCards.map(({ id, icon: Icon, eyebrow, title, description }) => (
              <article
                id={id}
                key={id}
                className="group rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-[0_20px_70px_rgba(15,23,42,0.08)] backdrop-blur-xl transition hover:-translate-y-1 hover:border-slate-300 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:shadow-[0_20px_70px_rgba(0,0,0,0.18)] dark:hover:border-white/20 dark:hover:bg-white/[0.05]"
              >
                <div className="inline-flex rounded-full border border-cyan-400/20 bg-cyan-500/8 p-3 text-cyan-600 dark:border-cyan-300/25 dark:bg-cyan-300/8 dark:text-cyan-200">
                  <Icon className="h-5 w-5" />
                </div>
                <p className="mt-5 text-xs uppercase tracking-[0.24em] text-slate-500 dark:text-white/45">{eyebrow}</p>
                <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-balance">
                  {title}
                </h3>
                <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-white/60">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="pricing"
        className="border-t border-slate-200 bg-[linear-gradient(to_bottom,_rgba(255,255,255,0.95),_rgba(241,245,249,0.88))] scroll-mt-28 dark:border-white/10 dark:bg-[linear-gradient(to_bottom,_#040816,_#07111d)]"
      >
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.28em] text-cyan-600/80 dark:text-cyan-200/70">Pricing</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-balance sm:text-5xl">
              Start free. Upgrade when you want more signal.
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {pricingTiers.map((tier) => (
              <article
                key={tier.name}
                className={`rounded-[2rem] border p-7 backdrop-blur-xl transition hover:-translate-y-1 ${
                  tier.featured
                    ? "border-cyan-300/35 bg-slate-950 text-white shadow-[0_28px_90px_rgba(8,145,178,0.18)] dark:bg-[linear-gradient(180deg,rgba(18,18,28,0.98),rgba(10,10,18,0.98))]"
                    : "border-slate-200 bg-white/88 text-slate-950 shadow-[0_20px_70px_rgba(15,23,42,0.08)] dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:shadow-[0_20px_70px_rgba(0,0,0,0.18)]"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p
                      className={`text-xs uppercase tracking-[0.24em] ${
                        tier.featured ? "text-cyan-200/75" : "text-slate-500 dark:text-white/45"
                      }`}
                    >
                      {tier.badge}
                    </p>
                    <h3 className="mt-3 text-2xl font-semibold">{tier.name}</h3>
                  </div>
                  {tier.featured ? (
                    <span className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-100">
                      Popular
                    </span>
                  ) : null}
                </div>

                <div className="mt-8 flex items-end gap-2">
                  <span className="text-5xl font-semibold tracking-[-0.06em]">{tier.price}</span>
                  <span className={tier.featured ? "pb-1 text-white/55" : "pb-1 text-slate-500 dark:text-white/50"}>
                    {tier.cadence}
                  </span>
                </div>

                <p
                  className={`mt-4 text-sm leading-7 ${
                    tier.featured ? "text-white/70" : "text-slate-600 dark:text-white/60"
                  }`}
                >
                  {tier.description}
                </p>

                <a
                  href={tier.href}
                  className={`mt-7 inline-flex w-full items-center justify-center rounded-full px-5 py-3 text-sm font-medium transition ${
                    tier.featured
                      ? "bg-white text-slate-950 hover:-translate-y-0.5"
                      : "border border-slate-200 bg-slate-950 text-white hover:-translate-y-0.5 dark:border-white/10 dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.12]"
                  }`}
                >
                  {tier.cta}
                </a>

                <ul className="mt-7 space-y-3">
                  {tier.features.map((feature) => (
                    <li
                      key={feature}
                      className={`flex items-start gap-3 text-sm ${
                        tier.featured ? "text-white/78" : "text-slate-700 dark:text-white/72"
                      }`}
                    >
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          tier.featured ? "text-cyan-200" : "text-cyan-600 dark:text-cyan-300"
                        }`}
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="preview"
        className="border-t border-slate-200 bg-[linear-gradient(to_bottom,_#f8fafc,_#eff6ff)] scroll-mt-28 dark:border-white/10 dark:bg-[linear-gradient(to_bottom,_#030712,_#06101b)]"
      >
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="max-w-3xl">
            <p className="text-xs uppercase tracking-[0.28em] text-cyan-600/80 dark:text-cyan-200/70">Preview</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-balance sm:text-5xl">
              Fewer screens. More signal.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg dark:text-white/62">
              A peek at the terminal you&apos;ll live in. Every number is one click, one read,
              one decision closer.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="overflow-hidden rounded-[2.2rem] border border-slate-200 bg-white/85 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] dark:shadow-[0_24px_80px_rgba(0,0,0,0.22)]">
              <div className="border-b border-slate-200 px-6 py-4 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.24em] text-slate-500 dark:text-white/40">
                      Dashboard preview
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                      A terminal that feels alive
                    </h3>
                  </div>
                  <div className="flex gap-2">
                    <span className="h-3 w-3 rounded-full bg-rose-400/80" />
                    <span className="h-3 w-3 rounded-full bg-amber-400/80" />
                    <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-6">
                <div className="rounded-[1.6rem] border border-cyan-400/15 bg-[linear-gradient(135deg,_rgba(34,211,238,0.12),_rgba(255,255,255,0.92))] p-5 dark:border-cyan-300/15 dark:bg-[linear-gradient(135deg,_rgba(34,211,238,0.12),_rgba(255,255,255,0.04))]">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-600 dark:text-white/55">Market value</p>
                      <p className="mt-2 text-3xl font-semibold tracking-[-0.05em]">$482,940</p>
                    </div>
                    <div className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-sm text-emerald-700 dark:text-emerald-200">
                      +7.8% YTD
                    </div>
                  </div>
                  <div className="mt-5 h-32 rounded-[1.2rem] border border-slate-200 bg-slate-950/4 p-4 dark:border-white/10 dark:bg-black/25">
                    <div className="flex h-full items-end gap-2">
                      {[32, 48, 42, 65, 54, 70, 82, 78, 90].map((height, index) => (
                        <div
                          key={index}
                          className="flex-1 rounded-t-full bg-gradient-to-t from-cyan-500/25 to-cyan-300/90"
                          style={{ height: `${height}%` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  {[
                    ["Positions", "14", "Across US & AUS"],
                    ["Sharpe (opt.)", "1.42", "Last optimization"],
                    ["Top holding", "NVDA", "9.8% weight"],
                  ].map(([title, value, detail]) => (
                    <div key={title} className="rounded-[1.35rem] border border-slate-200 bg-slate-950/4 p-4 dark:border-white/10 dark:bg-black/25">
                      <p className="text-xs uppercase tracking-[0.22em] text-slate-500 dark:text-white/40">{title}</p>
                      <p className="mt-3 text-lg font-semibold">{value}</p>
                      <p className="mt-2 text-sm text-slate-600 dark:text-white/55">{detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {featureCards.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="rounded-[2rem] border border-slate-200 bg-white/85 p-6 shadow-[0_20px_70px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] dark:shadow-[0_20px_70px_rgba(0,0,0,0.18)]"
                >
                  <Icon className="h-6 w-6 text-cyan-600 dark:text-cyan-300" />
                  <h3 className="mt-5 text-lg font-semibold tracking-[-0.02em]">{title}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-white/60">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#030712]">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-6 px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
          <p className="text-xs uppercase tracking-[0.28em] text-cyan-600/80 dark:text-cyan-200/70">Get started</p>
          <h2 className="max-w-3xl text-4xl font-semibold tracking-[-0.05em] text-balance sm:text-5xl">
            Ready to read your portfolio clearly?
          </h2>
          <p className="max-w-2xl text-base leading-7 text-slate-600 sm:text-lg dark:text-white/62">
            Create a free account, add a few tickers, and watch Drift turn them into something
            you can actually reason about.
          </p>
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <a
              href="/signup/"
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-sm font-medium text-white transition hover:translate-y-[-1px] dark:bg-white dark:text-slate-950"
            >
              Create account
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </a>
            <a
              href="/signin/"
              className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white/80 px-6 py-3 text-sm font-medium text-slate-700 transition hover:bg-white dark:border-white/15 dark:bg-white/[0.06] dark:text-white/90 dark:hover:bg-white/10"
            >
              Sign in
            </a>
          </div>
          <p className="mt-4 text-[11px] text-slate-500 dark:text-white/35">
            Drift is a study &amp; simulation tool. Not financial advice. Markets carry risk.
          </p>
        </div>
      </section>
    </main>
  )
}
