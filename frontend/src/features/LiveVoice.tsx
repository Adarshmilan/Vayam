import { useRef } from 'react'
import { offlineDemo } from '../shared/api'
import { calls } from '../i18n/calls'
import type { Language } from '../i18n/languages'
import { useLiveVoice } from '../voice/useLiveVoice'

type Props = { language: Language; disabled: boolean; onOpen: () => void }

export function LiveVoice({ language, disabled, onOpen }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const { phase, muted, active, start, finish, toggleMute, reset } = useLiveVoice(language)
  const copy = calls[language]
  const status = phase === 'idle' ? '' : muted ? copy.muted : copy[phase]

  function close() {
    finish()
    modal.current?.close()
  }
  return (
    <>
      <button
        type="button"
        className="live-trigger"
        disabled={disabled}
        onClick={() => {
          onOpen()
          reset()
          modal.current?.showModal()
        }}
      >
        {copy.title}
      </button>
      <dialog
        ref={modal}
        className="chat-confirm live-dialog"
        aria-label={copy.title}
        onCancel={close}
        onClose={() => finish()}
      >
        <h2>{copy.title}</h2>
        <p>{copy.notice}</p>
        {offlineDemo && (
          <p>
            {language === 'hi'
              ? 'डेमो कॉल 2 मिनट तक चलती है।'
              : 'Demo calls last up to 2 minutes. Use fictional details.'}
          </p>
        )}
        {language === 'bho' && <p>आवाज हिन्दी में बा।</p>}
        <p role="status">{status}</p>
        <div className="live-actions">
          {!active && (
            <button type="button" className="chat-primary" onClick={start}>
              {copy.start}
            </button>
          )}
          {phase === 'live' && (
            <button type="button" onClick={toggleMute}>
              {muted ? copy.unmute : copy.mute}
            </button>
          )}
          <button type="button" onClick={close}>
            {active ? copy.end : copy.close}
          </button>
        </div>
      </dialog>
    </>
  )
}
