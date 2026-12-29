// Guest sessions stay in this tab or WebView. No Supabase account or server writes.
import { familyCall } from '../shared/familyCall'
import { demoStore } from '../shared/api'
import type { Item, Me, Reminder } from '../shared/types'
import { demoState } from './state'
import { createProfile, family } from './family'
import { seed, now, id, future, type Store } from './seed'

export function preview(user: string, path: string, method: string, body?: object) {
  const data: Store = JSON.parse(sessionStorage.getItem(demoStore) ?? 'null') ?? seed()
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
  const hi = me.language === 'hi'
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
    let reply = hi
      ? 'डेमो में ऊपर दिए गए उदाहरण आज़माएँ।'
      : 'Try a sample prompt in this preview. Live chat needs a connected account.'
    if (text === familyCall.prompt || text === familyCall.promptHi) {
      draft(hi ? familyCall.hi : familyCall.en, future(10))
      reply = hi
        ? 'सबसे एक पुरानी तस्वीर की कहानी पूछिए। साझा करने से पहले कॉल का समय जाँच लें।'
        : 'Try asking everyone to tell the story behind an old photo. Review the call details before sharing.'
    } else if (/write poetry in college|कॉलेज में कविताएँ/i.test(text)) {
      draft(hi ? 'कॉलेज में कविताएँ लिखना' : 'Writing poetry in college', null)
      reply = hi ? 'आपकी पसंदीदा कविता कौन सी थी?' : 'What was your favourite poem?'
    } else if (/call home tomorrow at 6 PM|कल शाम 6 बजे घर/i.test(text)) {
      remind(hi ? 'घर फ़ोन करें' : 'Call home', future(18))
      reply = hi ? 'रिमाइंडर सहेजा गया।' : 'Added to your preview reminders.'
    } else if (/about my day|आज के दिन/i.test(text))
      reply = hi ? 'आज की सबसे अच्छी बात क्या थी?' : 'What was the best part of your day?'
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
