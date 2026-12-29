import { useApp } from '../shared/context'
import { locale } from '../i18n/languages'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Bell,
  BookHeart,
  Video,
  ChevronRight,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  Mic,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { api, offlineDemo, previewOnly } from '../shared/api'
import { familyCall, reminder, memory, day } from '../shared/prompts'
import { recordingLimit, useDictation, usePlayback } from '../voice/speech'
import './assistant.css'
import { LiveVoice } from './LiveVoice'

interface AssistantProps {
  initialText?: string
  voiceOpen?: boolean
}

const starters = {
  familyCall: {
    Icon: Video,
    ...familyCall,
  },
  reminder: {
    Icon: Bell,
    ...reminder,
  },
  memory: {
    Icon: BookHeart,
    ...memory,
  },
  day: {
    Icon: MessageCircle,
    ...day,
  },
}

function Wave() {
  return (
    <span className="chat-wave" aria-hidden="true">
      {[8, 18, 29, 19, 36, 24, 13, 22, 7].map((height, i) => (
        <i key={i} style={{ height, animationDelay: '-' + i * 0.17 + 's' }} />
      ))}
    </span>
  )
}

export default function Assistant({ initialText, voiceOpen }: AssistantProps) {
  const { state, config, refresh, show, t } = useApp()
  const { sarvam } = config
  const liveVoice = !config.demo && config.voice_agent
  const { me, messages } = state
  const hi = me.language === 'hi'
  const [text, setText] = useState(initialText ?? '')
  const [showMic, setShowMic] = useState(Boolean(voiceOpen))
  const [aloud, setAloud] = useState(me.elder)
  const [sending, setSending] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const history = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const confirmClear = useRef<HTMLDialogElement>(null)
  const request = useRef<AbortController | null>(null)
  const playback = usePlayback(me.language, sarvam)
  const dictation = useDictation(me.language, sarvam, (transcript) => {
    setShowMic(false)
    setText((draft) => [draft.trim(), transcript].filter(Boolean).join(' '))
  })
  const { phase } = dictation
  const drafts = state.items.filter((item) => item.owner_id === me.id && item.status === 'draft')
  // Keep each review card beside its original conversation turn, even when a
  // later message generates a new draft or a previous one stays undecided.
  const thread = [...messages, ...drafts].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
  )
  const hasHistory = thread.length > 0 || Boolean(sending)
  const guest = offlineDemo && !previewOnly
  const limit = guest ? 1000 : 4000
  const tooLong = text.trim().length > limit
  const lastId = messages.at(-1)?.id
  const greeting = t('Hello', 'नमस्ते') + ', ' + me.name + '!'
  const quickStart = [me.elder ? starters.day : starters.familyCall, starters.reminder, starters.memory]
  const cancelLabel = hi ? 'रद्द करें' : 'Cancel'
  const clearLabel = hi ? 'चैट मिटाएँ' : 'Clear chat'
  const talkLabel = t('Tap to speak', 'बोलने के लिए टैप करें')
  const readLabel = hi ? 'जवाब सुनें' : 'Read replies aloud'

  useEffect(() => () => request.current?.abort(), [])
  useLayoutEffect(() => {
    if (history.current) history.current.scrollTop = hasHistory ? history.current.scrollHeight : 0
  }, [lastId, sending, drafts.length, showMic, hasHistory])

  async function update(path: string, method: string, message?: string) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    playback.stop()
    if (message) setSending(message)
    let saved = false
    try {
      const result = await api<{ reply: string } | undefined>(
        path,
        method,
        message ? { text: message } : undefined,
        controller.signal,
      )
      if (controller.signal.aborted) return
      saved = true
      if (message) setText('')
      await refresh()
      if (!controller.signal.aborted && aloud && result?.reply) void playback.play(result.reply)
    } catch (problem) {
      if (controller.signal.aborted) return
      if (saved)
        setError(
          hi
            ? 'बदलाव सहेज लिया गया है। चैट दोबारा खोलें।'
            : 'Saved. Reopen the chat to see the latest changes.',
        )
      else if (message && guest && (hi || problem instanceof TypeError))
        setError(
          hi
            ? 'अभी जवाब नहीं मिला। फिर कोशिश करें या कोई उदाहरण चुनें।'
            : 'Couldn’t reach chat. Check your connection or try a sample prompt.',
        )
      else if (!hi && problem instanceof Error && !(problem instanceof TypeError))
        setError(problem.message)
      else
        setError(hi ? 'बदलाव सहेज नहीं सके। फिर कोशिश करें।' : 'Couldn’t save that. Please try again.')
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setBusy(false)
        setSending('')
      }
    }
  }

  function submit() {
    if (text.trim() && !tooLong && !showMic && !busy) void update('/chat', 'POST', text.trim())
  }
  function openMic() {
    playback.stop()
    setError('')
    setShowMic(true)
  }
  function closeMic() {
    dictation.cancel()
    setShowMic(false)
  }

  function listenButton(value: string) {
    const playing = playback.current === value
    return (
      <button
        type="button"
        className="chat-listen"
        disabled={showMic || busy}
        onClick={() => void playback.play(value)}
        aria-pressed={playing}
      >
        {playing ? playback.loading ? <LoaderCircle className="chat-spin" /> : <Square /> : <Volume2 />}
        {playing ? (hi ? 'रोकें' : 'Stop') : t('Listen', 'सुनें')}
      </button>
    )
  }

  return (
    <section
      className={'assistant-chat' + (me.elder ? ' chat-large' : '')}
      lang={me.language}
      aria-label={hi ? 'निजी AI चैट' : 'Private AI chat'}
    >
      <div className={'chat-toolbar' + (liveVoice ? ' with-live-voice' : '')}>
        <span className="chat-privacy">
          <LockKeyhole /> {t('Private chat', 'निजी चैट')}
        </span>
        <span className="chat-provider">
          {guest
            ? hi
              ? 'सरवम डेमो'
              : 'Sarvam demo'
            : sarvam
              ? 'Sarvam AI'
              : hi
                ? 'डेमो'
                : 'Demo replies'}
        </span>
        {liveVoice && (
          <LiveVoice language={me.language} disabled={busy || showMic} onOpen={playback.stop} />
        )}
        <button
          type="button"
          className="chat-aloud"
          aria-label={readLabel}
          title={readLabel}
          disabled={busy}
          aria-pressed={aloud}
          onClick={() => {
            playback.stop()
            setAloud(!aloud)
          }}
        >
          {aloud ? <Volume2 /> : <VolumeX />} <span>{readLabel}</span>
        </button>
        {!!messages.length && (
          <button
            type="button"
            className="chat-clear"
            aria-label={clearLabel}
            title={clearLabel}
            disabled={busy || showMic}
            onClick={() => {
              playback.stop()
              confirmClear.current?.showModal()
            }}
          >
            <Trash2 />
            <span>{clearLabel}</span>
          </button>
        )}
      </div>

      <div className="chat-history" ref={history}>
        {!hasHistory && (
          <div className="chat-welcome">
            {showMic ? (
              <span className="chat-orb">
                <Wave />
              </span>
            ) : (
              <button
                type="button"
                className="chat-orb"
                onClick={openMic}
                aria-label={hi ? 'आवाज़ से संदेश लिखें' : 'Dictate a message'}
              >
                <Wave />
              </button>
            )}
            <h2>{greeting}</h2>
            <p>
              {t(
                'I’m your AI assistant. What’s on your mind today?',
                'मैं आपका AI सहायक हूँ। आज आप किस बारे में बात करना चाहेंगे?',
              )}
            </p>
            {!showMic && (
              <div className="chat-starters">
                {quickStart.map(({ Icon, en, hi: label, prompt, promptHi }) => (
                  <button
                    type="button"
                    key={en}
                    onClick={() => {
                      setText(hi ? promptHi : prompt)
                      input.current?.focus()
                    }}
                  >
                    <Icon />
                    {t(en, label)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="chat-thread" role="log" aria-live="polite" aria-relevant="additions">
          {thread.map((item) =>
            'role' in item ? (
              <div key={item.id} className={'chat-turn chat-' + item.role}>
                <p>{item.text}</p>
                <div className="chat-meta">
                  {item.role === 'assistant' && listenButton(item.text)}
                  <time dateTime={item.created_at}>
                    {new Date(item.created_at).toLocaleTimeString(locale(me.language), {
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone: me.timezone,
                    })}
                  </time>
                </div>
              </div>
            ) : (
              <div className="chat-draft" key={item.id}>
                <strong>
                  <ShieldCheck />
                  {hi ? 'अभी सिर्फ़ आपके लिए' : 'Only you can see this'}
                </strong>
                <p>{item.summary}</p>
                <div>
                  <button
                    className="chat-primary"
                    disabled={busy || showMic}
                    onClick={() => show({ kind: 'review', id: item.id })}
                  >
                    {t('Review sharing', 'साझा करने से पहले देखें')} <ChevronRight />
                  </button>
                  <button
                    disabled={busy || showMic}
                    onClick={() => void update('/items/' + item.id + '/private', 'POST')}
                  >
                    {t('Keep private', 'निजी रखें')}
                  </button>
                </div>
              </div>
            ),
          )}
          {sending && (
            <>
              <div className="chat-turn chat-user">
                <p>{sending}</p>
              </div>
              <div className="chat-thinking">
                <LoaderCircle className="chat-spin" />
                {hi ? 'सोच रहा हूँ…' : 'Thinking…'}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="chat-dock">
        {(error || playback.error) && (
          <div className="chat-error" role="alert">
            {error || playback.error}
            <button
              type="button"
              onClick={() => {
                playback.stop()
                setError('')
              }}
              aria-label={hi ? 'बंद करें' : 'Close'}
            >
              <X />
            </button>
          </div>
        )}
        {showMic ? (
          <div className="chat-voice">
            <div role="status">
              {!dictation.supported ? (
                <p>
                  {hi
                    ? 'इस ब्राउज़र में आवाज़ उपलब्ध नहीं है। कृपया टाइप करें।'
                    : 'Voice input is unavailable here. Try a supported browser on HTTPS or type instead.'}
                </p>
              ) : phase === 'idle' ? (
                <p>
                  {sarvam
                    ? hi
                      ? 'आवाज़ को टेक्स्ट में बदलने के लिए रिकॉर्डिंग Sarvam को भेजी जाएगी। भेजने से पहले संदेश जाँच लें।'
                      : 'Sarvam will transcribe up to 28 seconds of audio. Review your words before sending.'
                    : hi
                      ? 'ब्राउज़र आपकी आवाज़ अपनी सेवा को भेज सकता है। भेजने से पहले संदेश जाँच लें।'
                      : 'Your browser may send audio to its speech service. Review the transcript before sending.'}
                </p>
              ) : phase === 'listening' ? (
                <strong>
                  <Wave /> {hi ? 'सुन रहा हूँ' : 'Listening'} · {recordingLimit - dictation.seconds}s
                </strong>
              ) : (
                <strong>
                  <LoaderCircle className="chat-spin" />
                  {phase === 'requesting'
                    ? hi
                      ? 'माइक्रोफ़ोन की अनुमति दें…'
                      : 'Waiting for microphone…'
                    : hi
                      ? 'आवाज़ को लिख रहा हूँ…'
                      : 'Transcribing…'}
                </strong>
              )}
            </div>
            {dictation.error && (
              <p role="alert" className="chat-error">
                {dictation.error}
              </p>
            )}
            <div>
              {dictation.supported && phase === 'idle' && (
                <button className="chat-primary" onClick={() => void dictation.start()}>
                  <Mic />
                  {hi ? 'बोलना शुरू करें' : 'Start recording'}
                </button>
              )}
              {phase === 'listening' && (
                <button className="chat-primary" onClick={dictation.finish}>
                  <Square />
                  {hi ? 'रोकें' : 'Finish'}
                </button>
              )}
              <button onClick={closeMic}>{cancelLabel}</button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <button
              type="button"
              className="chat-mic"
              disabled={busy}
              onClick={openMic}
              title={talkLabel}
              aria-label={talkLabel}
            >
              <Mic />
              {me.elder && talkLabel}
            </button>
            <div className="chat-compose">
              <textarea
                ref={input}
                value={sending ? '' : text}
                disabled={busy}
                rows={1}
                onChange={(event) => {
                  setText(event.target.value)
                  setError('')
                }}
                aria-label={t('Message', 'संदेश')}
                placeholder={t('Type your message…', 'अपना संदेश लिखें…')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    submit()
                  }
                }}
              />
              <button
                type="submit"
                className="chat-send"
                disabled={!text.trim() || tooLong || busy}
                aria-label={t('Send message', 'भेजें')}
              >
                <ArrowUp />
              </button>
            </div>
          </form>
        )}
        {tooLong && (
          <p className="chat-error" role="alert">
            {hi
              ? 'संदेश ' + limit + ' अक्षरों तक सीमित रखें।'
              : 'Shorten your message to ' + limit + ' characters.'}
          </p>
        )}
        {!showMic && (
          <small>
            {guest
              ? hi
                ? 'अपने सवाल और पिछले 4 संदेश Sarvam को भेजे जाते हैं। निजी जानकारी न लिखें।'
                : 'Your questions and up to 4 recent messages go to Sarvam. Use fictional details.'
              : t('You decide what your family can see.', 'आपकी अनुमति से ही परिवार में कुछ साझा होगा।')}
          </small>
        )}
      </div>

      <dialog ref={confirmClear} className="chat-confirm" aria-labelledby="chat-clear-title">
        <h2 id="chat-clear-title">{clearLabel}?</h2>
        <p>
          {hi
            ? 'सभी संदेश मिट जाएँगे। यादें, इवेंट और रिमाइंडर बने रहेंगे।'
            : 'This permanently deletes your messages. Memories, events and reminders will stay.'}
        </p>
        <div>
          <button onClick={() => confirmClear.current?.close()}>{cancelLabel}</button>
          <button
            className="chat-primary"
            onClick={() => {
              confirmClear.current?.close()
              void update('/messages', 'DELETE')
            }}
          >
            {clearLabel}
          </button>
        </div>
      </dialog>
    </section>
  )
}
