// Hash routes, which keep the static server trivial.
import { useEffect, useState } from 'react'

export type Route =
  | { name: 'chat'; sessionId?: string; agent?: string; prompt?: string }
  | { name: 'agents'; agent?: string; mode?: 'new' }
  | { name: 'skills' }
  | { name: 'dashboards'; dashboardId?: string }
  | { name: 'knowledge'; kb?: string; tab?: string; item?: string }
  | { name: 'settings' }

export function parseRoute(hash: string): Route {
  const [path = '', search = ''] = hash.replace(/^#\/?/, '').split('?')
  const [section, id] = path.split('/')
  switch (section) {
    case 'agents': {
      if (id === 'new') return { name: 'agents', mode: 'new' }
      return { name: 'agents', ...(id ? { agent: decodeSegment(id) } : {}) }
    }
    case 'skills':
      return { name: 'skills' }
    case 'dashboards':
      return { name: 'dashboards', ...(id ? { dashboardId: decodeSegment(id) } : {}) }
    case 'knowledge': {
      const params = new URLSearchParams(search)
      const tab = params.get('tab')?.trim()
      const item = params.get('item')?.trim()
      return {
        name: 'knowledge',
        ...(id ? { kb: decodeSegment(id) } : {}),
        ...(id && tab ? { tab } : {}),
        ...(id && item ? { item } : {}),
      }
    }
    case 'settings':
      return { name: 'settings' }
    default: {
      const params = new URLSearchParams(search)
      const agent = params.get('agent')
      const prompt = params.get('prompt')
      return {
        name: 'chat',
        ...(id ? { sessionId: decodeSegment(id) } : {}),
        ...(agent ? { agent } : {}),
        ...(prompt ? { prompt } : {}),
      }
    }
  }
}

/** A malformed escape in a pasted link must not crash the app; the raw segment then fails as an unknown session. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function routeHash(route: Route): string {
  if (route.name === 'agents') {
    if (route.mode === 'new') return '#/agents/new'
    return route.agent ? `#/agents/${encodeURIComponent(route.agent)}` : '#/agents'
  }
  if (route.name === 'dashboards') {
    return route.dashboardId ? `#/dashboards/${encodeURIComponent(route.dashboardId)}` : '#/dashboards'
  }
  if (route.name === 'knowledge') {
    if (!route.kb) return '#/knowledge'
    const base = `#/knowledge/${encodeURIComponent(route.kb)}`
    const params = new URLSearchParams()
    if (route.tab && route.tab !== 'overview') params.set('tab', route.tab)
    if (route.item) params.set('item', route.item)
    const qs = params.toString()
    return qs ? `${base}?${qs}` : base
  }
  if (route.name !== 'chat') return `#/${route.name}`
  const base = route.sessionId ? `#/chat/${encodeURIComponent(route.sessionId)}` : '#/chat'
  if (route.prompt) {
    const params = new URLSearchParams()
    if (route.agent) params.set('agent', route.agent)
    params.set('prompt', route.prompt)
    return `${base}?${params.toString()}`
  }
  return route.agent ? `${base}?agent=${encodeURIComponent(route.agent)}` : base
}

export function navigate(route: Route): void {
  window.location.hash = routeHash(route)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => {
    const onChange = (): void => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
