import type { Item, Me, Message, Reminder } from '../shared/types'
import { createProfile, family } from './family'

export type Store = {
  profiles: Me[]
  households?: { id: string; name: string; members: string[] }[]
  invites?: { code: string; household: string; expires: number }[]
  translations?: Record<string, Record<string, string>>
  items: Item[]
  messages: Record<string, Message[]>
  reminders: Record<string, Reminder[]>
  hidden: string[]
  read: string[]
  feedback?: Record<string, { useful?: boolean; connected?: boolean }>
  snoozedUntil?: Record<string, number>
}
export const now = () => new Date().toISOString()
export const id = () => crypto.randomUUID()
export function future(hour: number, days = 1) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}
export const pickle = 'Dad is making mango pickle with Mom.'
export const poetry = 'Grandpa used to write poetry in college.'

export function seed(): Store {
  const profiles = family.map(createProfile)
  // Relative dates keep the walkthrough useful whenever the APK is opened.
  function story(owner: string, summary: string, age: number, event_time: string | null = null): Item {
    return {
      id: id(),
      owner_id: owner,
      subject_id: owner,
      kind: event_time ? 'event' : 'memory',
      event_time,
      created_at: new Date(Date.now() - age * 86400000).toISOString(),
      status: 'shared',
      recipient_ids: profiles.map((p) => p.id).filter((key) => key !== owner),
      summary,
    }
  }
  return {
    profiles,
    items: [
      story('grandpa', poetry, 1),
      story('dad', pickle, 2, future(16)),
      story('mom', 'Mom is starting pottery classes.', 4, future(16, 3)),
      story('arpan', 'Arpan learned to ride a bike with Grandpa in the park.', 6),
      story('dad', 'Dad spent childhood summers exploring the backwaters of Kerala.', 8),
      story('mom', 'Mom learned her mango pickle recipe from her grandmother.', 16),
      story('dad', 'Dad still has the radio he built with Grandpa.', 21),
      story('mom', 'Mom sang her first solo at the school festival.', 28),
    ],
    messages: {},
    reminders: {
      grandpa: [{ id: id(), text: 'पुरानी तस्वीरें ढूँढें', due_at: future(9), done: false }],
      arpan: [{ id: id(), text: 'Visit Grandpa with the photo album', due_at: future(15), done: false }],
      dad: [{ id: id(), text: 'Pick up mangoes', due_at: future(9), done: false }],
      mom: [{ id: id(), text: 'Pack the pottery tools', due_at: future(14, 3), done: false }],
      adarsh: [
        { id: id(), text: 'Call Grandpa', due_at: future(18), done: false },
        { id: id(), text: 'Scan the old family photos', due_at: future(11, 2), done: false },
        { id: id(), text: 'Ask Mom for her mango pickle recipe', due_at: future(17, 4), done: false },
      ],
    },
    hidden: [],
    read: [],
  }
}
