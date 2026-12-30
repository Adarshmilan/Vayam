import type { SupabaseClient } from '@supabase/supabase-js'
import type { Config } from './types'

let supabase: SupabaseClient | undefined
let capabilities: Pick<Config, 'guest_voice' | 'guest_media'> | undefined

export async function initAuth() {
  if (supabase) return supabase
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key)
    throw new Error('Add your Supabase URL and publishable key in frontend/.env to sign in.')
  const { createClient } = await import('@supabase/supabase-js')
  supabase = createClient(url, key)
  return supabase
}

const userKey = 'vayam:demo'
export const usbTest = import.meta.env.MODE === 'usb-apk'
export const previewOnly = import.meta.env.MODE === 'preview-apk'
export const offlineDemo = previewOnly || sessionStorage.getItem('vayam:mode') === 'demo'
export const demoStore = 'vayam:preview-v2'

// A fresh page clears any in-flight audio, auth listeners and previous family state.
export function toggleDemo() {
  sessionStorage.removeItem(demoStore)
  sessionStorage.removeItem(userKey)
  if (offlineDemo) {
    sessionStorage.removeItem('vayam:features')
    sessionStorage.removeItem('vayam:mode')
  } else {
    sessionStorage.setItem('vayam:mode', 'demo')
    if (capabilities) sessionStorage.setItem('vayam:features', JSON.stringify(capabilities))
  }
  window.location.replace(window.location.pathname)
}

export function setProfile(id: string) {
  sessionStorage.setItem(userKey, id)
}

export async function api<T = void>(
  path: string,
  method = 'GET',
  body?: object | FormData,
  signal?: AbortSignal,
): Promise<T> {
  const profile = sessionStorage.getItem(userKey) || 'adarsh'
  if (offlineDemo) {
    const { preview } = await import('../demo/preview')
    return preview(profile, path, method, body, signal) as Promise<T>
  }
  const headers = new Headers()
  if (path !== '/config') {
    if (supabase) {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) throw new Error('Please sign in again.')
      headers.set('Authorization', 'Bearer ' + session.access_token)
    } else {
      headers.set('X-Demo-User', profile)
    }
  }
  const result = await request<T>(path, method, headers, body, signal)
  if (path === '/config') {
    const { guest_media, guest_voice } = result as Config
    capabilities = { guest_media, guest_voice }
  }
  return result
}

// Guest requests never inherit sign-in tokens or a demo profile header.
export function guestRequest<T>(path: string, body: object, signal?: AbortSignal) {
  return request<T>('/demo/' + path, 'POST', new Headers(), body, signal)
}

// A guest can enter while the API is waking up. Discover voice without blocking the local demo.
export async function loadGuestFeatures(signal: AbortSignal) {
  if (!sessionStorage.getItem('vayam:features')) {
    const { guest_media, guest_voice } = await request<Config>(
      '/config',
      'GET',
      new Headers(),
      undefined,
      signal,
    )
    if (!signal.aborted && sessionStorage.getItem('vayam:mode') === 'demo')
      sessionStorage.setItem('vayam:features', JSON.stringify({ guest_media, guest_voice }))
  }
  return guestFeatures()
}

export function guestFeatures(): Pick<Config, 'guest_voice' | 'guest_media'> {
  if (previewOnly || !navigator.onLine) return {}
  return JSON.parse(sessionStorage.getItem('vayam:features') ?? '{}')
}

async function request<T>(
  path: string,
  method: string,
  headers: Headers,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const multipart = body instanceof FormData
  if (body && !multipart) headers.set('Content-Type', 'application/json')
  const base = import.meta.env.VITE_API_BASE || '/api'
  if ((usbTest || import.meta.env.MODE === 'android') && !base.startsWith('https://')) {
    throw new Error('This build needs a hosted HTTPS API.')
  }
  const res = await fetch(base + path, {
    method,
    headers,
    signal,
    cache: 'no-store',
    body: multipart ? body : JSON.stringify(body),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const detail = data.detail
    throw new Error(
      typeof detail === 'string' ? detail : detail?.[0]?.msg || 'The request failed. Please try again.',
    )
  }
  if (res.status === 204) return undefined as T
  if (res.headers.get('content-type')?.includes('application/json')) return res.json()
  return (await res.blob()) as T
}
