// Typewriter heading animation for the Welcome stage.
import { useEffect, useState } from 'react'

export function resolveGreetingPeriod(now = new Date()): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 11) return '早上好'
  if (hour >= 11 && hour < 13) return '中午好'
  if (hour >= 13 && hour < 18) return '下午好'
  return '晚上好'
}

export function useWelcomeGreetingKey(): string {
  const [period, setPeriod] = useState(() => resolveGreetingPeriod())
  useEffect(() => {
    const timer = window.setInterval(() => setPeriod(resolveGreetingPeriod()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return period
}

export function TypewriterText({ text, speedMs = 28 }: { text: string; speedMs?: number }) {
  const [shown, setShown] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return text.length
    }
    return 0
  })

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(text.length)
      return
    }
    setShown(0)
    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      setShown(index)
      if (index >= text.length) window.clearInterval(timer)
    }, speedMs)
    return () => window.clearInterval(timer)
  }, [text, speedMs])

  const done = shown >= text.length
  return (
    <span aria-label={text}>
      {text.slice(0, shown)}
      {!done && <span className="aw-typewriter-cursor" aria-hidden="true" />}
    </span>
  )
}
