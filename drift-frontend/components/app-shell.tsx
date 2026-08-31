"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  BarChart3,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Network,
  Settings2,
  Swords,
  User as UserIcon,
} from "lucide-react"

import { readStoredUser } from "@/lib/auth"
import type { UserProfile } from "@/lib/api"
import { cn } from "@/lib/utils"
import { WelcomeTour } from "@/components/welcome-tour"

type AppShellProps = {
  title: string
  subtitle?: string
  children: React.ReactNode
  headerActions?: React.ReactNode
  onSignOut?: () => void
  eyebrow?: string
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, description: "Holdings & live reality" },
  { href: "/playground", label: "Playground", icon: Swords, description: "Replay markets, test ideas" },
  { href: "/optimizer", label: "Optimizer", icon: BarChart3, description: "Risk-adjusted allocations" },
  { href: "/correlation", label: "Correlation", icon: Network, description: "Network of your holdings" },
  { href: "/learn", label: "Learn & Earn", icon: GraduationCap, description: "Courses and quests" },
]

function initialsOf(user: UserProfile | null): string {
  if (!user) return "DR"
  const source = user.full_name?.trim() || user.email
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  if (parts.length === 0) return "DR"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function displayNameOf(user: UserProfile | null): string {
  if (!user) return "Operator"
  if (user.full_name && user.full_name.trim()) return user.full_name.trim()
  return user.email.split("@")[0]
}

type UserMenuProps = {
  user: UserProfile | null
  onSignOut?: () => void
}

function UserMenu({ user, onSignOut }: UserMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const handleClick = (event: MouseEvent) => {
      if (!containerRef.current) return
      if (!containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", handleClick)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("mousedown", handleClick)
      document.removeEventListener("keydown", handleKey)
    }
  }, [open])

  const name = displayNameOf(user)
  const email = user?.email ?? "Not signed in"

  return (
    <div className="relative" ref={containerRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-sm font-semibold text-slate-950 ring-1 ring-white/20 transition hover:ring-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300",
          open && "ring-2 ring-violet-300",
        )}
        onClick={() => setOpen((prev) => !prev)}
        type="button"
      >
        {initialsOf(user)}
      </button>

      {open ? (
        <div
          className="absolute right-0 top-12 z-40 w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#13131d]/95 shadow-[0_30px_80px_rgba(0,0,0,0.5)] backdrop-blur-xl"
          role="menu"
        >
          <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 text-sm font-semibold text-slate-950">
              {initialsOf(user)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{name}</p>
              <p className="truncate text-xs text-white/55">{email}</p>
            </div>
          </div>

          <div className="py-1">
            <Link
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-white/80 transition hover:bg-white/5 hover:text-white"
              href="/settings"
              onClick={() => setOpen(false)}
              role="menuitem"
            >
              <UserIcon className="h-4 w-4 text-white/60" />
              Profile
            </Link>
            <Link
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-white/80 transition hover:bg-white/5 hover:text-white"
              href="/settings"
              onClick={() => setOpen(false)}
              role="menuitem"
            >
              <Settings2 className="h-4 w-4 text-white/60" />
              Settings
            </Link>
          </div>

          {onSignOut ? (
            <div className="border-t border-white/10 py-1">
              <button
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-rose-200 transition hover:bg-rose-500/10"
                onClick={() => {
                  setOpen(false)
                  onSignOut()
                }}
                role="menuitem"
                type="button"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function AppShell({
  title,
  subtitle,
  children,
  headerActions,
  onSignOut,
  eyebrow = "Control Room",
}: AppShellProps) {
  const pathname = usePathname()
  const [user, setUser] = useState<UserProfile | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with localStorage (external system)
    setUser(readStoredUser())
  }, [])

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  return (
    <main className="console-grid-bg min-h-screen px-3 py-4 text-white md:px-5">
      <WelcomeTour user={user} />
      <div className="mx-auto flex w-full max-w-[1560px] gap-4">
        <aside className="hidden w-72 shrink-0 flex-col rounded-3xl border border-white/10 bg-[#0f0f16]/90 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl lg:flex">
          <Link
            href="/dashboard"
            className="group block rounded-2xl border border-violet-400/25 bg-gradient-to-br from-violet-500/15 to-cyan-400/10 px-4 py-3 transition hover:border-violet-400/40"
          >
            <p className="text-[13px] uppercase tracking-[0.24em] text-violet-200/80">Drift</p>
          </Link>

          <p className="mt-6 px-2 text-[11px] uppercase tracking-[0.2em] text-white/40">Workspace</p>
          <nav className="mt-2 flex flex-col gap-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon, description }) => {
              const active = isActive(href)
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "group flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm transition",
                    active
                      ? "border border-violet-400/40 bg-violet-400/15 text-violet-100"
                      : "border border-transparent text-white/70 hover:border-white/10 hover:bg-white/5 hover:text-white",
                  )}
                >
                  <Icon
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0",
                      active ? "text-violet-200" : "text-white/60 group-hover:text-white",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{label}</span>
                    <span className="block truncate text-[11px] text-white/45 group-hover:text-white/70">
                      {description}
                    </span>
                  </span>
                </Link>
              )
            })}
          </nav>

          <div className="mt-auto pt-6">
            <div className="flex items-center justify-between rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-[11px] text-emerald-200/90">
              <span className="flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                Services online
              </span>
            </div>
          </div>
        </aside>

        <section className="flex-1 overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d14]/90 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl">
          <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 bg-[#13131d]/80 px-3 py-2 lg:hidden">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = isActive(href)
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs transition",
                    active ? "bg-violet-400/20 text-violet-100" : "bg-white/5 text-white/70 hover:bg-white/10",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              )
            })}
          </div>

          <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0d0d14]/95 px-5 py-4 backdrop-blur md:px-6">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.22em] text-violet-200/70">{eyebrow}</p>
              <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
              {subtitle ? <p className="mt-1 max-w-2xl text-base text-white/75">{subtitle}</p> : null}
            </div>
            <div className="flex items-center gap-2">
              {headerActions}
              <UserMenu user={user} onSignOut={onSignOut} />
            </div>
          </header>

          <div className="space-y-6 px-5 pb-8 pt-5 md:px-6">{children}</div>
        </section>
      </div>
    </main>
  )
}
