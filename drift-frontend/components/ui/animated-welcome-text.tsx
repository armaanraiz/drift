"use client"

import { useEffect, useMemo, useRef } from "react"
import { gsap } from "gsap"

import { cn } from "@/lib/utils"

type AnimatedWelcomeTextProps = {
  text: string
  className?: string
  delay?: number
  duration?: number
  onAnimationComplete?: () => void
}

export function AnimatedWelcomeText({
  text,
  className,
  delay = 0.045,
  duration = 1.15,
  onAnimationComplete,
}: AnimatedWelcomeTextProps) {
  const rootRef = useRef<HTMLSpanElement | null>(null)
  const onCompleteRef = useRef(onAnimationComplete)

  useEffect(() => {
    onCompleteRef.current = onAnimationComplete
  }, [onAnimationComplete])

  const words = useMemo(() => text.split(" "), [text])

  useEffect(() => {
    if (!rootRef.current) {
      return
    }

    const ctx = gsap.context(() => {
      const chars = rootRef.current?.querySelectorAll<HTMLElement>("[data-char]")
      if (!chars || chars.length === 0) {
        return
      }

      gsap.set(chars, {
        opacity: 0,
        y: 40,
        filter: "blur(10px)",
        willChange: "transform, opacity, filter",
      })

      gsap.to(chars, {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration,
        ease: "power3.out",
        stagger: delay,
        onComplete: () => onCompleteRef.current?.(),
      })
    }, rootRef)

    return () => ctx.revert()
  }, [delay, duration, text])

  return (
    <span
      aria-label={text}
      className={cn("inline-flex flex-wrap justify-center gap-y-2", className)}
      ref={rootRef}
      role="text"
    >
      {words.map((word, wordIndex) => (
        <span className="inline-flex whitespace-nowrap" key={`${word}-${wordIndex}`}>
          {Array.from(word).map((character, charIndex) => (
            <span data-char key={`${character}-${wordIndex}-${charIndex}`}>
              {character}
            </span>
          ))}
          {wordIndex < words.length - 1 ? <span aria-hidden="true">&nbsp;</span> : null}
        </span>
      ))}
    </span>
  )
}
