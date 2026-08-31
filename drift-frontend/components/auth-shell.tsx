"use client"

import Link from "next/link"
import { ArrowLeft, Sparkles } from "lucide-react"

type AuthShellProps = {
  eyebrow: string
  title: string
  subtitle: string
  children: React.ReactNode
  footer: React.ReactNode
}

const HIGHLIGHTS = [
  {
    title: "Live Reality Audit",
    body: "Cut through nominal returns. See real performance, concentration, and event pressure instantly.",
  },
  {
    title: "Markowitz Optimizer",
    body: "Turn your holdings into an efficient frontier. Allocate capital with risk-adjusted clarity.",
  },
  {
    title: "Replay Playground",
    body: "Test conviction on historical candles with realistic fees, slippage, and latency.",
  },
]

export function AuthShell({ eyebrow, title, subtitle, children, footer }: AuthShellProps) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#030712] text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(125,211,252,0.16),_transparent_40%),radial-gradient(circle_at_bottom_right,_rgba(168,85,247,0.18),_transparent_45%)]" />
        <div className="drift-grid absolute inset-0 opacity-[0.18]" />
        <div className="drift-float absolute left-[12%] top-[22%] h-48 w-48 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="drift-float-slow drift-float-delay absolute bottom-[18%] right-[14%] h-56 w-56 rounded-full bg-fuchsia-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-6xl grid-cols-1 gap-10 px-6 py-10 lg:grid-cols-[1.1fr_1fr] lg:py-16">
        <aside className="hidden flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-10 backdrop-blur-xl lg:flex">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-white/60 transition hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to landing
            </Link>
            <div className="mt-10">
              <p className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.24em] text-cyan-200/80">
                <Sparkles className="h-3 w-3" /> Drift
              </p>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em]">
                The portfolio terminal that tells the truth.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-7 text-white/65">
                Drift surfaces the reality behind your positions—real return, hidden
                correlation, and event pressure—without making you dig.
              </p>
            </div>
          </div>

          <ul className="mt-10 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item.title}
                className="rounded-2xl border border-white/10 bg-black/25 p-4 backdrop-blur-xl"
              >
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-1 text-xs leading-6 text-white/55">{item.body}</p>
              </li>
            ))}
          </ul>
        </aside>

        <section className="flex items-center">
          <div className="w-full rounded-3xl border border-white/10 bg-[#0d0d14]/80 p-8 shadow-[0_30px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:p-10">
            <Link
              href="/"
              className="mb-6 inline-flex items-center gap-2 text-xs text-white/50 transition hover:text-white lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
            <p className="text-xs uppercase tracking-[0.24em] text-cyan-200/80">{eyebrow}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-white/60">{subtitle}</p>
            <div className="mt-6">{children}</div>
            <div className="mt-6 border-t border-white/10 pt-5 text-sm text-white/60">{footer}</div>
          </div>
        </section>
      </div>
    </main>
  )
}
