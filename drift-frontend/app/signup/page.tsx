"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { FormEvent, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react"

import { AuthShell } from "@/components/auth-shell"
import { signup } from "@/lib/api"
import { persistAuth } from "@/lib/auth"
import { markWelcomeTourPending } from "@/lib/onboarding"

function scorePassword(password: string): number {
  if (!password) return 0
  let score = 0
  if (password.length >= 8) score += 1
  if (password.length >= 12) score += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  return Math.min(score, 4)
}

const STRENGTH_LABELS = ["Too short", "Weak", "Fair", "Strong", "Excellent"]
const STRENGTH_COLORS = [
  "bg-rose-500/70",
  "bg-rose-400/80",
  "bg-amber-400/80",
  "bg-emerald-400/80",
  "bg-cyan-300/90",
]

export default function SignUpPage() {
  const router = useRouter()
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  const strength = useMemo(() => scorePassword(password), [password])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError("")
    try {
      const response = await signup({
        email: email.trim(),
        password,
        full_name: fullName.trim() || undefined,
      })
      persistAuth(response.access_token, response.user)
      markWelcomeTourPending(response.user.id)
      router.push("/dashboard")
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Unable to create account."
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="Create account"
      title="Get started with Drift"
      subtitle="Spin up a workspace in seconds. No card, no noise—just a cleaner way to read your portfolio."
      footer={
        <p>
          Already have an account?{" "}
          <Link className="font-medium text-cyan-300 transition hover:text-cyan-200" href="/signin">
            Sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block">
          <span className="mb-1.5 flex items-center justify-between text-xs uppercase tracking-[0.18em] text-white/50">
            Full name
            <span className="text-white/30 lowercase tracking-normal">optional</span>
          </span>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              autoComplete="name"
              className="w-full rounded-xl border border-white/15 bg-black/35 py-2.5 pl-9 pr-3 text-sm text-white outline-none transition focus:border-cyan-400/50 focus:bg-black/50"
              maxLength={120}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Your name"
              type="text"
              value={fullName}
            />
          </div>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-white/50">Email</span>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              autoComplete="email"
              className="w-full rounded-xl border border-white/15 bg-black/35 py-2.5 pl-9 pr-3 text-sm text-white outline-none transition focus:border-cyan-400/50 focus:bg-black/50"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </div>
        </label>

        <label className="block">
          <span className="mb-1.5 flex items-center justify-between text-xs uppercase tracking-[0.18em] text-white/50">
            Password
            <span className="text-white/30 lowercase tracking-normal">min 8 characters</span>
          </span>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              autoComplete="new-password"
              className="w-full rounded-xl border border-white/15 bg-black/35 py-2.5 pl-9 pr-10 text-sm text-white outline-none transition focus:border-cyan-400/50 focus:bg-black/50"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Choose a strong password"
              required
              type={showPassword ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-white/50 transition hover:bg-white/10 hover:text-white"
              onClick={() => setShowPassword((v) => !v)}
              type="button"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password ? (
            <div className="mt-2">
              <div className="flex gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      i < strength ? STRENGTH_COLORS[strength] : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-white/50">{STRENGTH_LABELS[strength]}</p>
            </div>
          ) : null}
        </label>

        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-slate-950 shadow-[0_12px_40px_rgba(255,255,255,0.12)] transition hover:translate-y-[-1px] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
          disabled={submitting}
          type="submit"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              Create account
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </>
          )}
        </button>

        <p className="pt-1 text-[11px] leading-5 text-white/40">
          By creating an account you agree to Drift&apos;s terms and acknowledge the privacy notice.
          This tool provides educational analytics only and is not investment advice.
        </p>
      </form>
    </AuthShell>
  )
}
