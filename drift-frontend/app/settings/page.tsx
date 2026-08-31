"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import {
  Bell,
  Briefcase,
  Check,
  DollarSign,
  KeyRound,
  LogOut,
  Mail,
  Shield,
  Sparkles,
  User,
  Zap,
} from "lucide-react"

import { AppShell } from "@/components/app-shell"
import { fetchMe, type UserProfile } from "@/lib/api"
import { clearAuth, readStoredUser, readToken } from "@/lib/auth"
import { DEFAULT_PREFERENCES, readPreferences, writePreferences, type DriftPreferences } from "@/lib/preferences"
import { cn } from "@/lib/utils"

type Toggle = {
  key: keyof DriftPreferences
  label: string
  description: string
  icon: React.ReactNode
  tone: "cyan" | "violet" | "emerald"
  type: "boolean"
}

const TOGGLES: Toggle[] = [
  {
    key: "realtimeAlerts",
    label: "Realtime price alerts",
    description: "Notify when holdings swing more than your threshold.",
    icon: <Bell className="h-4 w-4" />,
    tone: "cyan",
    type: "boolean",
  },
  {
    key: "weeklyDigest",
    label: "Weekly digest",
    description: "Short email covering PnL, risk shifts, and top movers.",
    icon: <Mail className="h-4 w-4" />,
    tone: "emerald",
    type: "boolean",
  },
  {
    key: "reducedMotion",
    label: "Reduced motion",
    description: "Trim non-essential animations for a calmer interface.",
    icon: <Sparkles className="h-4 w-4" />,
    tone: "violet",
    type: "boolean",
  },
]

export default function SettingsPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)

  const [prefs, setPrefs] = useState<DriftPreferences>(DEFAULT_PREFERENCES)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const token = readToken()
    if (!token) {
      router.replace("/signin")
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrating from localStorage (external system)
    setProfile(readStoredUser())
    setPrefs(readPreferences())

    fetchMe(token)
      .then((p) => setProfile(p))
      .catch(() => {
        clearAuth()
        router.replace("/signin")
      })
      .finally(() => setProfileLoading(false))
  }, [router])

  function updatePref<K extends keyof DriftPreferences>(key: K, value: DriftPreferences[K]) {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value }
      writePreferences(next)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 1400)
      return next
    })
  }

  function onSignOut() {
    clearAuth()
    router.push("/signin")
  }

  function onResetPrefs() {
    setPrefs(DEFAULT_PREFERENCES)
    writePreferences(DEFAULT_PREFERENCES)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1400)
  }

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—"

  return (
    <AppShell
      eyebrow="Workspace"
      headerActions={
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm transition hover:border-white/25 hover:bg-white/10"
        >
          <Briefcase className="h-3.5 w-3.5" />
          Dashboard
        </Link>
      }
      subtitle="Manage your profile, preferences, and session."
      title="Settings"
      onSignOut={onSignOut}
    >
      <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-cyan-400 text-lg font-semibold text-slate-950">
              {profile
                ? (profile.full_name || profile.email).slice(0, 2).toUpperCase()
                : "··"}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold">
                {profile?.full_name || profile?.email || (profileLoading ? "Loading..." : "Operator")}
              </h2>
              <p className="truncate text-sm text-white/55">{profile?.email ?? "—"}</p>
              <p className="mt-1 text-xs text-white/40">
                Member since {memberSince}
              </p>
            </div>
          </div>
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200 transition hover:bg-rose-500/20"
            type="button"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-white/10 pt-6 sm:grid-cols-3">
          <div>
            <dt className="text-xs uppercase tracking-[0.18em] text-white/45">Display name</dt>
            <dd className="mt-1 text-sm text-white">{profile?.full_name || "Not set"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.18em] text-white/45">Email</dt>
            <dd className="mt-1 truncate text-sm text-white">{profile?.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[0.18em] text-white/45">Account ID</dt>
            <dd className="mt-1 text-sm text-white">#{profile?.id ?? "—"}</dd>
          </div>
        </dl>
        <p className="mt-4 flex items-center gap-2 text-xs text-white/40">
          <User className="h-3.5 w-3.5" />
          In-app profile editing is planned. For now, contact support to update these fields.
        </p>
      </section>

      <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Preferences</h2>
            <p className="text-xs text-white/55">
              Stored locally on this device. Syncs to your account in a future release.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {saved ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200">
                <Check className="h-3 w-3" />
                Saved
              </span>
            ) : null}
            <button
              onClick={onResetPrefs}
              className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-white/70 transition hover:border-white/25 hover:bg-white/10"
              type="button"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {TOGGLES.map((toggle) => {
            const on = prefs[toggle.key] as boolean
            const palette =
              toggle.tone === "cyan"
                ? on
                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-100"
                  : "border-white/15 bg-white/[0.03] text-white/75"
                : toggle.tone === "emerald"
                  ? on
                    ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-100"
                    : "border-white/15 bg-white/[0.03] text-white/75"
                  : on
                    ? "border-violet-400/40 bg-violet-400/10 text-violet-100"
                    : "border-white/15 bg-white/[0.03] text-white/75"

            return (
              <button
                key={toggle.key}
                onClick={() => updatePref(toggle.key, !on as DriftPreferences[typeof toggle.key])}
                className={cn(
                  "flex h-full flex-col items-start gap-3 rounded-xl border p-4 text-left transition",
                  palette,
                )}
                type="button"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                    {toggle.icon}
                  </span>
                  <span
                    className={cn(
                      "relative h-5 w-9 rounded-full border transition",
                      on ? "border-white/30 bg-white/20" : "border-white/15 bg-white/5",
                    )}
                    aria-hidden
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition",
                        on ? "left-4" : "left-0.5",
                      )}
                    />
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium">{toggle.label}</p>
                  <p className="mt-1 text-xs text-white/55">{toggle.description}</p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <label className="flex flex-wrap items-center justify-between gap-3 text-sm text-white/80">
            <span className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-white/60" />
              Default currency
            </span>
            <select
              value={prefs.defaultCurrency}
              onChange={(e) =>
                updatePref("defaultCurrency", e.target.value as DriftPreferences["defaultCurrency"])
              }
              className="rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-sm outline-none transition focus:border-cyan-400/50"
            >
              <option value="USD">USD · US Dollar</option>
              <option value="AUD">AUD · Australian Dollar</option>
            </select>
          </label>
          <p className="mt-2 text-[11px] text-white/40">
            Used for display formatting. Underlying data is always stored in native currency.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-white/70">
            <Shield className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold">Security</h2>
            <p className="mt-1 text-sm text-white/60">
              Your session is authenticated with a bearer token stored on this device. Sign out
              to invalidate it locally.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-white/45">
              <KeyRound className="h-3.5 w-3.5" />
              Password
            </p>
            <p className="mt-2 text-sm text-white/75">
              Password reset flow is coming soon. Contact support if you&apos;ve lost access.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-white/45">
              <Zap className="h-3.5 w-3.5" />
              Active session
            </p>
            <p className="mt-2 text-sm text-white/75">
              This browser · {profile?.email ?? "—"}
            </p>
            <button
              onClick={onSignOut}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-white/80 transition hover:bg-white/10"
              type="button"
            >
              <LogOut className="h-3 w-3" />
              End session
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-black/25 p-6">
        <h2 className="text-base font-semibold">Legal &amp; data</h2>
        <p className="mt-1 text-xs text-white/55">
          Drift is an educational portfolio and simulation tool. It does not provide financial
          advice, and nothing shown should be used as the sole basis for investment decisions.
        </p>
        <ul className="mt-4 space-y-2 text-sm text-white/70">
          <li>• Historical data is sourced from public market endpoints and cached locally.</li>
          <li>• Playground trades are simulated and never touch a real broker.</li>
          <li>• Removing your account permanently deletes your holdings &amp; sessions.</li>
        </ul>
      </section>
    </AppShell>
  )
}
