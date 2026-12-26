import { useState } from 'react'
import { Check } from 'lucide-react'
import { useApp } from '../shared/context'
import { languages, languageCodes, type Language } from '../shared/languages'

export function LanguagePicker({
  value,
  onSelect,
}: {
  value: Language
  onSelect: (language: Language) => void
}) {
  const { t, busy } = useApp()
  const [query, setQuery] = useState('')
  const search = query.trim().normalize().toLowerCase()
  const matches = languageCodes.filter(
    (code) =>
      languages[code].some((name) => name.normalize().toLowerCase().includes(search)) || code === search,
  )
  const label = t('Search languages', 'भाषा खोजें')
  return (
    <div className="language-picker">
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault()
        }}
      />
      <div className="menu-list">
        {matches.map((code) => {
          const [native, english] = languages[code]
          return (
            <button
              key={code}
              type="button"
              disabled={busy}
              aria-pressed={value === code}
              onClick={() => onSelect(code)}
            >
              <span>
                <span lang={code}>{native}</span>
                {code !== 'en' && <small lang="en">{english}</small>}
                {code === 'bho' && (
                  <small lang="bho">आवाज आ अनुवाद हिन्दी में · Hindi voice & translation</small>
                )}
              </span>
              {value === code && <Check className="ml-auto" />}
            </button>
          )
        })}
        {!matches.length && <p role="status">{t('No languages found', 'कोई भाषा नहीं मिली')}</p>}
      </div>
    </div>
  )
}
