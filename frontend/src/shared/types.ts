import type { Language } from '../i18n/languages'
export type { Language } from '../i18n/languages'
export interface Member {
  id: string
  name: string
  relation: string
  phone: string | null
  language: Language
  elder: boolean
  avatar: string | null
}
export interface Me extends Member {
  checkins: boolean
  checkin_time: string
  quiet_start: string
  quiet_end: string
  timezone: string
  muted_ids: string[]
}
export interface Config {
  demo: boolean
  sarvam: boolean
  voice_agent?: boolean
  guest_media?: boolean
  guest_voice?: boolean
  profiles: Member[]
}
export interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  created_at: string
}
export interface Item {
  id: string
  kind: 'event' | 'memory'
  owner_id: string
  subject_id: string
  summary: string
  event_time: string | null
  status: 'draft' | 'pending' | 'private' | 'shared' | 'revoked'
  recipient_ids: string[]
  created_at: string
}
export interface Nudge {
  phase: 'before' | 'after' | 'memory' | 'checkin' | 'reminder'
  id: string
  kind: 'event' | 'memory' | 'checkin' | 'reminder'
  text: string
  person_id: string | null
  item_id: string | null
  created_at: string
  read: boolean
}
export interface Reminder {
  id: string
  text: string
  due_at: string | null
  done: boolean
}
export interface State {
  me: Me
  family: { id: string; name: string } | null
  members: Member[]
  messages: Message[]
  items: Item[]
  inbox: Nudge[]
  reminders: Reminder[]
}
