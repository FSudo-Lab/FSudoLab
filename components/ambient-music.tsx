'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { setSound, soundOn } from '@/components/blob/sudo-sfx'

// Lusion-inspired atmospheric ambient synthesizer (pure Web Audio API, 0 KB external audio, smooth fade in/out).
// Headless audio controller mounted once in app/page.tsx; UI button (<SoundWaveButton />) lives in Navbar.
const CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 293.66, 392.0], // Cmaj9
  [110.0, 164.81, 220.0, 246.94, 329.63], // Am9
  [146.83, 220.0, 261.63, 329.63, 440.0], // Dm9
  [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
]

type Engine = {
  ctx: AudioContext
  master: GainNode
  filter: BiquadFilterNode
  voices: { osc: OscillatorNode; gain: GainNode }[]
  lfo: OscillatorNode
  chordTimer: number
  sparkleTimer: number
  chordIdx: number
}

type MusicStateDetail = { playing: boolean; muted: boolean }

let lastMusicState: MusicStateDetail = { playing: false, muted: false }

function broadcastMusicState(playing: boolean, muted: boolean) {
  lastMusicState = { playing, muted }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<MusicStateDetail>('fs:music-state', { detail: lastMusicState }))
  }
}

export function AmbientMusic() {
  const engineRef = useRef<Engine | null>(null)
  const videoOpenRef = useRef(false)
  const userMutedRef = useRef(false)

  const syncGain = useCallback((immediate = false) => {
    const eng = engineRef.current
    if (!eng) {
      broadcastMusicState(false, userMutedRef.current)
      return
    }
    const dimOn = document.documentElement.dataset.dimension === 'on'
    const shouldHear = !userMutedRef.current && !videoOpenRef.current && !dimOn && !document.hidden
    const target = shouldHear ? 0.16 : 0.0001
    const now = eng.ctx.currentTime
    eng.master.gain.cancelScheduledValues(now)
    eng.master.gain.setValueAtTime(Math.max(0.0001, eng.master.gain.value), now)
    if (immediate) {
      eng.master.gain.setValueAtTime(target, now)
    } else {
      eng.master.gain.exponentialRampToValueAtTime(target, now + (shouldHear ? 0.9 : 0.45))
    }
    broadcastMusicState(shouldHear && eng.ctx.state === 'running', userMutedRef.current)
  }, [])

  const startEngine = useCallback(() => {
    if (userMutedRef.current) return
    if (typeof window === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let eng = engineRef.current
    if (!eng) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      const master = ctx.createGain()
      master.gain.value = 0.0001

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 540
      filter.Q.value = 1.4

      const delay = ctx.createDelay(1.2)
      delay.delayTime.value = 0.48
      const fb = ctx.createGain()
      fb.gain.value = 0.34
      const wet = ctx.createGain()
      wet.gain.value = 0.28

      filter.connect(master)
      filter.connect(delay)
      delay.connect(fb)
      fb.connect(delay)
      delay.connect(wet)
      wet.connect(master)
      master.connect(ctx.destination)

      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.type = 'sine'
      lfo.frequency.value = 0.09
      lfoGain.gain.value = 210
      lfo.connect(lfoGain)
      lfoGain.connect(filter.frequency)
      lfo.start()

      const chord = CHORDS[0]!
      const voices = chord.map((freq, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = idx === 0 ? 'sine' : idx % 2 === 0 ? 'triangle' : 'sine'
        osc.frequency.value = freq
        osc.detune.value = (idx - 2) * 4.5
        gain.gain.value = idx === 0 ? 0.32 : 0.14
        osc.connect(gain)
        gain.connect(filter)
        osc.start()
        return { osc, gain }
      })

      eng = { ctx, master, filter, voices, lfo, chordTimer: 0, sparkleTimer: 0, chordIdx: 0 }

      eng.chordTimer = window.setInterval(() => {
        if (!engineRef.current || engineRef.current.ctx.state !== 'running') return
        const e = engineRef.current
        e.chordIdx = (e.chordIdx + 1) % CHORDS.length
        const next = CHORDS[e.chordIdx]!
        const now = e.ctx.currentTime
        e.voices.forEach((v, idx) => {
          const f = next[idx] ?? next[0]!
          v.osc.frequency.cancelScheduledValues(now)
          v.osc.frequency.setValueAtTime(v.osc.frequency.value, now)
          v.osc.frequency.exponentialRampToValueAtTime(f, now + 3.2)
        })
      }, 8500)

      const sparkleNotes = [523.25, 587.33, 659.25, 783.99, 987.77, 1046.5]
      eng.sparkleTimer = window.setInterval(() => {
        const e = engineRef.current
        if (!e || e.ctx.state !== 'running' || userMutedRef.current || videoOpenRef.current || document.hidden) return
        if (document.documentElement.dataset.dimension === 'on') return
        const now = e.ctx.currentTime
        const osc = e.ctx.createOscillator()
        const g = e.ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = sparkleNotes[Math.floor(Math.random() * sparkleNotes.length)]!
        g.gain.setValueAtTime(0.0001, now)
        g.gain.exponentialRampToValueAtTime(0.032, now + 0.12)
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6)
        osc.connect(g)
        g.connect(e.filter)
        osc.start(now)
        osc.stop(now + 2.7)
      }, 5200)

      engineRef.current = eng
    }

    if (eng.ctx.state === 'suspended') {
      eng.ctx.resume().then(() => syncGain()).catch(() => {})
    } else {
      syncGain()
    }
  }, [syncGain])

  const toggle = useCallback(() => {
    const nextMuted = !userMutedRef.current
    userMutedRef.current = nextMuted
    setSound(!nextMuted)
    if (!nextMuted) {
      startEngine()
    } else {
      syncGain()
    }
  }, [startEngine, syncGain])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('fs-sound')
      if (saved === '0') {
        userMutedRef.current = true
      }
    } catch {}
    broadcastMusicState(false, userMutedRef.current)

    const onGesture = () => {
      if (!userMutedRef.current) startEngine()
    }
    const onToggle = () => toggle()
    const onVideoPlay = () => {
      videoOpenRef.current = true
      syncGain()
    }
    const onVideoStop = () => {
      videoOpenRef.current = false
      syncGain()
    }
    const onVis = () => syncGain()
    const onPref = () => {
      const on = soundOn()
      userMutedRef.current = !on
      if (on) startEngine()
      else syncGain()
    }

    const mo = new MutationObserver(() => syncGain())
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-dimension'] })

    window.addEventListener('pointerdown', onGesture, { passive: true })
    window.addEventListener('keydown', onGesture, { passive: true })
    window.addEventListener('wheel', onGesture, { passive: true })
    window.addEventListener('fs:music-toggle', onToggle)
    window.addEventListener('fs:video-play', onVideoPlay)
    window.addEventListener('fs:video-stop', onVideoStop)
    window.addEventListener('fs:sound-pref', onPref)
    document.addEventListener('visibilitychange', onVis)

    return () => {
      mo.disconnect()
      window.removeEventListener('pointerdown', onGesture)
      window.removeEventListener('keydown', onGesture)
      window.removeEventListener('wheel', onGesture)
      window.removeEventListener('fs:music-toggle', onToggle)
      window.removeEventListener('fs:video-play', onVideoPlay)
      window.removeEventListener('fs:video-stop', onVideoStop)
      window.removeEventListener('fs:sound-pref', onPref)
      document.removeEventListener('visibilitychange', onVis)
      const eng = engineRef.current
      if (eng) {
        window.clearInterval(eng.chordTimer)
        window.clearInterval(eng.sparkleTimer)
        eng.ctx.close().catch(() => {})
        engineRef.current = null
      }
    }
  }, [startEngine, syncGain, toggle])

  return null
}

// Unique FSudoLab "Orbital Pulse" header sound button:
// - Playing: glowing violet-magenta core with 2 counter-orbiting sonic arcs gently pulsing
// - Muted: arcs settle into a quiet minimal ring with a crisp diagonal mute slash
export function SoundWaveButton() {
  const [state, setState] = useState<MusicStateDetail>(lastMusicState)
  const active = state.playing && !state.muted

  useEffect(() => {
    setState(lastMusicState)
    const onState = (e: Event) => {
      const detail = (e as CustomEvent<MusicStateDetail>).detail
      if (detail) setState(detail)
    }
    window.addEventListener('fs:music-state', onState)
    return () => window.removeEventListener('fs:music-state', onState)
  }, [])

  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.currentTarget.blur()
        window.dispatchEvent(new Event('fs:music-toggle'))
      }}
      aria-pressed={active}
      aria-label={active ? 'Mute background sound' : 'Unmute background sound'}
      title={active ? 'Ambient sound on — click to mute' : 'Ambient sound off — click to play'}
      className={`nav-sound-btn group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7136D0] ${
        active ? 'is-sound-on' : 'is-sound-off'
      }`}
    >
      <svg viewBox="0 0 28 28" className="h-[22px] w-[22px] overflow-visible" fill="none" aria-hidden="true">
        {/* Outer sonic orbital arc */}
        <circle
          cx="14"
          cy="14"
          r="10"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray={active ? '18 14 10 20' : '63 0'}
          className="fs-sound-orbit-outer"
          opacity={active ? 0.85 : 0.35}
        />
        {/* Inner harmonic counter-arc */}
        <circle
          cx="14"
          cy="14"
          r="6.2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray={active ? '13 10 8 10' : '0 40'}
          className="fs-sound-orbit-inner"
          opacity={active ? 0.95 : 0}
        />
        {/* Glowing studio core dot */}
        <circle
          cx="14"
          cy="14"
          r={active ? 2.6 : 2}
          fill="currentColor"
          className="fs-sound-core"
        />
        {/* Crisp mute slash (only visible when muted) */}
        <line
          x1="7.5"
          y1="20.5"
          x2="20.5"
          y2="7.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="fs-sound-slash"
          opacity={active ? 0 : 0.85}
        />
      </svg>
    </button>
  )
}
