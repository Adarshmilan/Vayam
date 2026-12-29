import type { Me } from '../shared/types'

// Stable IDs keep private notes and reminders attached to the right profile after a rename.
export const family = [
  { id: 'adarsh', name: 'Adarsh', relation: 'Son', avatar: 'adarsh' },
  { id: 'grandpa', name: 'Grandpa', relation: 'Grandfather', avatar: 'grandpa' },
  { id: 'mom', name: 'Mom', relation: 'Mother', avatar: 'mom' },
  { id: 'dad', name: 'Dad', relation: 'Father', avatar: 'dad' },
  { id: 'arpan', name: 'Arpan', relation: 'Son', avatar: 'arpan' },
]

export function createProfile(person: (typeof family)[number]): Me {
  return {
    ...person,
    phone: null,
    language: person.id === 'grandpa' ? 'hi' : 'en',
    elder: person.id === 'grandpa',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    muted_ids: [],
    quiet_start: '22:00',
    quiet_end: '07:00',
    checkins: false,
    checkin_time: '10:00',
  }
}
