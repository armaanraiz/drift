"use client"

import { useEffect, useMemo, useState } from "react"

import { cn } from "@/lib/utils"

type SplitTextProps = {
  text: string
  className?: string
  fragmentClassName?: string
  delayMs?: number
}

export function SplitText({
  text,
  className,
  fragmentClassName,
  delayMs = 24,
}: SplitTextProps) {
  const [visible, setVisible] = useState(false)

  const tokens = useMemo(() => text.split(/(\s+)/), [text])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setVisible(true))
    return () => window.cancelAnimationFrame(frame)
  }, [])

  return (
    <span aria-label={text} className={cn("inline-flex flex-wrap", className)} role="text">
      {tokens.map((token, tokenIndex) => {
        const charStart = tokens
          .slice(0, tokenIndex)
          .reduce((count, currentToken) => count + Array.from(currentToken).length, 0)

        if (!token.trim()) {
          return (
            <span aria-hidden="true" key={`space-${tokenIndex}`} className="whitespace-pre">
              {token}
            </span>
          )
        }

        return (
          <span aria-hidden="true" key={`token-${tokenIndex}`} className="inline-flex whitespace-nowrap">
            {Array.from(token).map((character, index) => (
              <span
                className={cn("inline-block will-change-transform", fragmentClassName)}
                key={`${character}-${tokenIndex}-${index}`}
                style={{
                  opacity: visible ? 1 : 0,
                  transform: visible ? "translate3d(0,0,0)" : "translate3d(0,0.65em,0)",
                  filter: visible ? "blur(0px)" : "blur(8px)",
                  transition:
                    "opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 620ms cubic-bezier(0.22, 1, 0.36, 1), filter 620ms cubic-bezier(0.22, 1, 0.36, 1)",
                  transitionDelay: `${(charStart + index) * delayMs}ms`,
                }}
              >
                {character}
              </span>
            ))}
          </span>
        )
      })}
    </span>
  )
}
