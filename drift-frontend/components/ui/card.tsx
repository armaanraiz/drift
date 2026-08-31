import * as React from "react"

import { cn } from "@/lib/utils"

type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  tone?: "default" | "raised" | "flat"
}

export function Card({ className, tone = "default", ...props }: CardProps) {
  const base =
    tone === "raised"
      ? "rounded-2xl border border-white/10 bg-[#13131a]/90 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl"
      : tone === "flat"
        ? "rounded-2xl border border-white/10 bg-white/[0.03]"
        : "rounded-2xl border border-white/10 bg-black/25"
  return <div className={cn(base, className)} {...props} />
}

export function CardHeader({
  className,
  title,
  subtitle,
  actions,
}: {
  className?: string
  title: React.ReactNode
  subtitle?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-6 pt-5", className)}>
      <div className="min-w-0">
        <h3 className="truncate text-base font-semibold tracking-tight">{title}</h3>
        {subtitle ? <p className="mt-1 text-xs text-white/55">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function CardBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-6 py-5", className)} {...props} />
}

type StatCardProps = {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  tone?: "neutral" | "positive" | "negative" | "accent"
  icon?: React.ReactNode
  className?: string
}

export function StatCard({ label, value, hint, tone = "neutral", icon, className }: StatCardProps) {
  const valueColor =
    tone === "positive"
      ? "text-emerald-300"
      : tone === "negative"
        ? "text-rose-300"
        : tone === "accent"
          ? "text-cyan-200"
          : "text-white"

  return (
    <div
      className={cn(
        "rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/20",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">{label}</p>
        {icon ? <span className="text-white/40">{icon}</span> : null}
      </div>
      <p className={cn("mt-3 text-2xl font-semibold tracking-tight", valueColor)}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-white/55">{hint}</p> : null}
    </div>
  )
}
