import { locale } from '../i18n/languages'
import { createContext, useContext } from 'react'
import type { Config, Me, State } from './types'

export type Page =
  'home' | 'assistant' | 'family' | 'memories' | 'reminders' | 'inbox' | 'privacy' | 'settings'
export type Dialog =
  | { kind: 'member' | 'review' | 'nudge'; id: string }
  | { kind: 'account' | 'invite' | 'setup' | 'more' | 'reminder' | 'language' | 'create' }
  | { kind: 'contact'; id: string; method: 'call' | 'message' }
export type Translator = (en: string, hi: string) => string
export interface AppData {
  state: State
  config: Config
  t: Translator
  go: (page: Page, options?: { text?: string; voice?: boolean }) => void
  show: (dialog: Dialog | null) => void
  notify: (message: string) => void
  refresh: () => Promise<void>
  mutate: (path: string, body?: object, method?: string, success?: string) => Promise<boolean>
  busy: boolean
  alert: { text: string; error: boolean }
  dark: boolean
  toggleTheme: () => void
}
export const Data = createContext<AppData | null>(null)
export function useApp() {
  const value = useContext(Data)
  if (!value) throw new Error('Application unavailable')
  return value
}
export function when(iso: string, me: Me, withTime = true) {
  const opts: Intl.DateTimeFormatOptions = { timeZone: me.timezone, day: 'numeric', month: 'short' }
  if (withTime) Object.assign(opts, { hour: 'numeric', minute: '2-digit', hour12: true })
  return new Date(iso).toLocaleString(locale(me.language), opts)
}

// datetime-local uses the device time zone. Send an absolute instant to the API.
export function localInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
export function describe(error: unknown) {
  return error instanceof Error ? error.message : 'Please try again.'
}
