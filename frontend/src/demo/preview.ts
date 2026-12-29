// Guest sessions stay in this tab or WebView. No Supabase account or server writes.
import { replyToGuest } from './chat'
import { demoStore } from '../shared/api'
import type { Item, Me, Reminder } from '../shared/types'
import { demoState } from './state'
import { createProfile, family } from './family'
import { seed, now, id, type Store } from './seed'

export async function preview(
  user: string,
  path: string,
  method: string,
  body?: object,
  signal?: AbortSignal,
) {
  const snapshot = sessionStorage.getItem(demoStore)
  const data: Store = snapshot ? JSON.parse(snapshot) : seed()
  const { profiles, items } = data
  if (path === '/config') {
    // Preserve existing edits and recipients when a new demo profile is added.
    for (const person of family) {
      const current = profiles.find((p) => p.id === person.id)
      if (current) current.avatar = person.avatar
      else profiles.push(createProfile(person))
    }
    return save({ demo: true, sarvam: false, profiles })
  }
  const me = profiles.find((p) => p.id === user)
  if (!me) throw new Error('Choose a demo profile.')
  const input = (body ?? {}) as Partial<Item & Reminder & Me>
  const [, resource, target, action] = path.split('/')
  function save(result?: object) {
    sessionStorage.setItem(demoStore, JSON.stringify(data))
    return result
  }
  function draft(summary: string, event_time: string | null, subject_id = user) {
    const item: Item = {
      id: id(),
      kind: event_time ? 'event' : 'memory',
      owner_id: user,
      subject_id,
      summary,
      event_time,
      created_at: now(),
      status: 'draft',
      recipient_ids: [],
    }
    items.unshift(item)
    return item
  }
  function remind(text: string, due_at: string | null) {
    const reminders = (data.reminders[user] ??= [])
    reminders.unshift({ id: id(), text, due_at, done: false })
  }
  if (resource === 'state') return demoState(data, me)
  if (resource === 'me') {
    Object.assign(me, body)
    return save()
  }
  if (resource === 'messages') {
    data.messages[user] = []
    return save()
  }
  if (resource === 'chat') {
    const text = input.text ?? ''
    const { reply, candidate } = await replyToGuest(text, me, data.messages[user] ?? [], signal)
    if (signal?.aborted) return
    if (sessionStorage.getItem(demoStore) !== snapshot)
      throw new Error('Your demo changed during this reply. Please send again.')
    if (candidate?.kind === 'reminder') remind(candidate.summary, candidate.event_time)
    else if (candidate) draft(candidate.summary, candidate.event_time, candidate.subject_id ?? user)
    const messages = (data.messages[user] ??= [])
    messages.push(
      { id: id(), role: 'user', text, created_at: now() },
      { id: id(), role: 'assistant', text: reply, created_at: now() },
    )
    return save({ reply })
  }
  if (resource === 'reminders') {
    const reminders = data.reminders[user] ?? []
    if (!target) remind(input.text!, input.due_at ?? null)
    else if (method === 'DELETE') data.reminders[user] = reminders.filter((r) => r.id !== target)
    else {
      const r = reminders.find((r) => r.id === target)
      if (r) r.done = !!input.done
    }
    return save()
  }
  const item = items.find((i) => i.id === target)
  if (resource === 'items') {
    if (!target)
      return save({ id: draft(input.summary!, input.event_time ?? null, input.subject_id).id })
    if (item && (item.owner_id === user || item.subject_id === user)) {
      if (method === 'DELETE') data.items = items.filter((i) => i !== item)
      else if (action === 'share' || action === 'private') {
        Object.assign(item, body)
        item.status = action === 'private' ? 'private' : item.subject_id === user ? 'shared' : 'pending'
      } else if (action === 'approve' && item.subject_id === user) item.status = 'shared'
      else {
        item.recipient_ids = []
        item.status = action === 'revoke' ? 'revoked' : 'private'
      }
      return save()
    }
  }
  if (resource === 'inbox' && item) {
    // Reading or snoozing a shared story affects only the current profile.
    const key = user + target
    if (action === 'snooze') {
      data.snoozedUntil ??= {}
      data.snoozedUntil[key] = Date.now() + 60 * 60 * 1000
      data.read = data.read.filter((id) => id !== key)
    } else if (!data.read.includes(key)) data.read.push(key)
    if (action === 'dismiss') data.hidden.push(key)
    if (action === 'mute') me.muted_ids.push(item.subject_id)
    return save()
  }
  throw new Error('This feature needs the connected version of Vayam.')
}
