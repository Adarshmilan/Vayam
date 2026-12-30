import { useEffect, useRef, useState } from 'react'
import type { ConversationAgent, InteractionConfig } from '@sarvam/voice-agents-sdk/browser'
import { initAuth, offlineDemo } from '../shared/api'
import { calls } from '../i18n/calls'
import { languages, speechLanguage, type Language } from '../i18n/languages'

type Call = { agent?: ConversationAgent; timer?: number }

// Each call owns its audio resources. Ignore callbacks from cancelled or previous calls.
export function useLiveVoice(language: Language) {
  const current = useRef<Call | null>(null)
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'live' | 'failed' | 'ended'>('idle')
  const [muted, setMuted] = useState(false)
  const active = phase === 'connecting' || phase === 'live'

  function finish(next: 'failed' | 'ended' = 'ended') {
    const call = current.current
    if (!call) return
    current.current = null
    window.clearTimeout(call.timer)
    void call.agent?.stop().catch(() => {})
    setMuted(false)
    setPhase(next)
  }

  useEffect(() => {
    const leave = () => finish()
    const visibility = () => {
      if (document.hidden) leave()
    }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', visibility)
      leave()
    }
  }, [language])

  async function start() {
    if (current.current) return
    const call: Call = {}
    current.current = call
    const fresh = () => current.current === call
    const fail = () => {
      if (fresh()) finish('failed')
    }
    setPhase('connecting')
    call.timer = window.setTimeout(fail, 30000)
    try {
      const sdk = await import('@sarvam/voice-agents-sdk/browser')
      const headers: Record<string, string> = {}
      if (!offlineDemo) {
        const {
          data: { session },
        } = await (await initAuth()).auth.getSession()
        if (!session) throw new Error()
        headers.Authorization = 'Bearer ' + session.access_token
      }
      if (!fresh()) return
      if (!window.isSecureContext || !navigator.mediaDevices) throw new Error()
      // Permission prompts can outlive a cancelled connection. Close any late stream.
      class CallAudio extends sdk.BrowserAudioInterface {
        override async start(
          input: Parameters<InstanceType<typeof sdk.BrowserAudioInterface>['start']>[0],
        ) {
          if (!fresh()) return
          try {
            await super.start(input)
            if (fresh()) {
              window.clearTimeout(call.timer)
              if (offlineDemo)
                call.timer = window.setTimeout(() => {
                  if (fresh()) finish()
                }, 120000)
              setPhase('live')
            }
          } catch {
            fail()
          } finally {
            if (!fresh()) await this.stop().catch(() => {})
          }
        }
      }
      // The SDK uses a string enum for the English names in our language picker.
      const voiceName = languages[speechLanguage(language)][1]
      const agent = new sdk.ConversationAgent({
        apiKey: '',
        baseUrl: (import.meta.env.VITE_API_BASE || '/api') + (offlineDemo ? '/demo/voice/' : '/voice/'),
        customHeaders: headers,
        config: {
          // Fixed proxy aliases. Only FastAPI knows the actual workspace and app.
          org_id: 'vayam',
          workspace_id: 'vayam',
          app_id: 'vayam',
          user_identifier: crypto.randomUUID(),
          user_identifier_type: 'custom',
          interaction_type: sdk.InteractionType.CALL,
          input_sample_rate: 16000,
          output_sample_rate: 16000,
          initial_language_name: voiceName as InteractionConfig['initial_language_name'],
          initial_bot_message: calls[language].greeting,
        },
        audioInterface: new CallAudio(),
        stateCallback: (state) => {
          if (state === sdk.AgentState.ERROR) fail()
        },
        endCallback: async () => {
          if (fresh()) finish()
        },
      })
      call.agent = agent
      await agent.start()
      if (!fresh()) {
        await agent.stop()
        return
      }
      await agent.waitForDisconnect()
      if (fresh()) finish()
    } catch {
      fail()
    }
  }

  function toggleMute() {
    const agent = current.current?.agent
    if (!agent) return
    if (muted) agent.unmute()
    else agent.mute()
    setMuted(agent.isMuted())
  }
  return { phase, muted, active, start, finish, toggleMute, reset: () => setPhase('idle') }
}
