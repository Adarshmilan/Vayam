import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../shared/api'
import type { Language } from '../shared/types'
import { languages, speechLanguage, speechLocale } from '../i18n/languages'

// Release the device, object URL and pending callbacks together, including when
// the user switches profiles or leaves the current screen mid-request.
export function usePlayback(language: Language, sarvam: boolean) {
  const [current, setCurrent] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const playback = useRef<{ text: string; dispose: () => void } | null>(null)

  const stop = useCallback(() => {
    const previous = playback.current
    playback.current = null
    previous?.dispose()
    setCurrent(null)
    setLoading(false)
    setError(null)
  }, [])

  useEffect(() => {
    // Browsers often populate the list asynchronously on the first query.
    if (!sarvam) window.speechSynthesis?.getVoices()
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [language, sarvam, stop])

  async function play(text: string) {
    const toggleOff = playback.current?.text === text
    stop()
    if (toggleOff || !text.trim()) return
    const hi = language === 'hi'
    const session = { text, dispose: () => {} }
    playback.current = session
    setCurrent(text)
    setLoading(true)
    function finish(message?: string) {
      if (playback.current !== session) return
      stop()
      if (message) setError(message)
    }
    function failed() {
      finish(hi ? 'आवाज़ नहीं चल सकी। फिर कोशिश करें।' : 'Couldn’t play this message. Try again.')
    }
    try {
      if (!sarvam) {
        // Never forward a private message to a remote browser voice by default.
        const synth = window.speechSynthesis
        const voices = synth
          ?.getVoices()
          .filter((v) => v.localService && v.lang.split('-')[0] === speechLocale(language).split('-')[0])
        const voice = voices?.find((v) => v.lang === speechLocale(language)) ?? voices?.[0]
        if (!voice) {
          finish(
            hi
              ? 'इस डिवाइस पर हिंदी की ऑफ़लाइन आवाज़ उपलब्ध नहीं है।'
              : 'No offline ' +
                  languages[speechLanguage(language)][1] +
                  ' voice is available on this device.',
          )
          return
        }
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.voice = voice
        utterance.lang = voice.lang
        utterance.rate = 0.94
        utterance.onstart = () => {
          if (playback.current === session) setLoading(false)
        }
        utterance.onend = () => finish()
        utterance.onerror = failed
        session.dispose = () => synth.cancel()
        synth.speak(utterance)
        return
      }

      const controller = new AbortController()
      session.dispose = () => controller.abort()
      const blob = await api<Blob>('/speak', 'POST', { text }, controller.signal)
      if (playback.current !== session) return
      const audio = new Audio()
      const url = URL.createObjectURL(blob)
      session.dispose = () => {
        audio.pause()
        audio.removeAttribute('src')
        URL.revokeObjectURL(url)
      }
      audio.src = url
      audio.onended = () => finish()
      audio.onerror = failed
      await audio.play()
      if (playback.current === session) setLoading(false)
    } catch {
      failed()
    }
  }

  return { play, stop, current, loading, error }
}

// SpeechRecognition is experimental and isn't included in all TypeScript DOM libraries.
interface BrowserDictation {
  lang: string
  onstart: () => void
  onresult: (event: { results: { 0: { 0: { transcript: string } } } }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
  start(): void
  stop(): void
  abort(): void
}
type DictationConstructor = new () => BrowserDictation
type VoicePhase = 'idle' | 'requesting' | 'listening' | 'transcribing'
type Session = { controller: AbortController; finish: () => void }

export const recordingLimit = 28

/** Starts only after the user agrees to the chosen transcription provider.
 * Dictated text is returned for editing, never automatically submitted to chat.
 */
export function useDictation(language: Language, sarvam: boolean, onText: (text: string) => void) {
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const active = useRef<Session | null>(null)
  const browser = window as Window & {
    SpeechRecognition?: DictationConstructor
    webkitSpeechRecognition?: DictationConstructor
  }
  const Dictation = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
  const supported = sarvam
    ? typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof window.MediaRecorder === 'function'
    : Boolean(Dictation && window.isSecureContext)

  const cancel = useCallback(() => {
    const previous = active.current
    active.current = null
    previous?.controller.abort()
    setPhase('idle')
    setError(null)
  }, [])

  useEffect(() => {
    function stopWhenHidden() {
      if (document.hidden) cancel()
    }
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden)
      cancel()
    }
  }, [language, sarvam, cancel])

  async function start() {
    if (!supported || active.current) return
    const hi = language === 'hi'
    const permission = hi
      ? 'माइक्रोफ़ोन की अनुमति दें या टाइप करें।'
      : 'Allow microphone access or type your message.'
    const noSpeech = hi
      ? 'आवाज़ सुनाई नहीं दी। फिर कोशिश करें।'
      : 'No speech detected. Please try again.'
    const failed = hi
      ? 'आवाज़ को टेक्स्ट में नहीं बदल सके। फिर कोशिश करें या टाइप करें।'
      : 'Couldn’t transcribe that. Try again or type your message.'
    const controller = new AbortController()
    const { signal } = controller
    const session: Session = { controller, finish: () => {} }
    active.current = session
    setPhase('requesting')
    setSeconds(0)
    setError(null)
    function complete(text: string, problem?: string) {
      if (signal.aborted) return
      cancel()
      if (text.trim()) onText(text.trim())
      else setError(problem ?? noSpeech)
    }
    function listen(stopInput: () => void) {
      if (signal.aborted) return
      setPhase('listening')
      const began = Date.now()
      const clock = window.setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 500)
      const deadline = window.setTimeout(() => session.finish(), recordingLimit * 1000)
      function stopClock() {
        clearInterval(clock)
        clearTimeout(deadline)
      }
      signal.addEventListener('abort', stopClock)
      session.finish = () => {
        stopClock()
        if (signal.aborted) return
        setPhase('transcribing')
        stopInput()
      }
    }

    try {
      if (!sarvam && Dictation) {
        const recognition = new Dictation()
        recognition.lang = speechLocale(language)
        recognition.onstart = () => listen(() => recognition.stop())
        recognition.onresult = (event) => complete(event.results[0][0].transcript)
        recognition.onend = () => complete('')
        recognition.onerror = (event) =>
          complete(
            '',
            event.error === 'not-allowed' ? permission : event.error === 'no-speech' ? noSpeech : failed,
          )
        signal.addEventListener('abort', () => recognition.abort())
        recognition.start()
        return
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const release = () => stream.getTracks().forEach((track) => track.stop())
      if (signal.aborted) {
        release()
        return
      }
      signal.addEventListener('abort', release)
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      )
      if (!mimeType) {
        complete('', failed)
        return
      }
      const recorder = new MediaRecorder(stream, { mimeType })
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onerror = () => complete('', failed)
      recorder.onstop = async () => {
        release()
        if (signal.aborted) return
        if (!chunks.length) {
          complete('')
          return
        }
        const type = mimeType.split(';')[0]
        const form = new FormData()
        form.append('file', new Blob(chunks, { type }), 'speech.' + type.split('/')[1])
        try {
          const { text } = await api<{ text: string }>('/transcribe', 'POST', form, signal)
          complete(text)
        } catch {
          complete('', failed)
        }
      }
      recorder.start()
      listen(() => {
        if (recorder.state !== 'inactive') recorder.stop()
        release()
      })
    } catch (reason) {
      complete(
        '',
        reason instanceof DOMException && reason.name === 'NotAllowedError' ? permission : failed,
      )
    }
  }

  return { phase, seconds, supported, error, start, cancel, finish: () => active.current?.finish() }
}
