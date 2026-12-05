'use client'

import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { setSound, soundOn } from '@/components/blob/sudo-sfx'

// WEB-08: the site's one sound preference (the intro's Sound toggle) reachable after the intro, as a quiet control in the
// footer (Gio: not in the header or the navigation; no floating control). Keyboard users can also press M on Sudo.
// Reflects changes made in the intro or on Sudo.
export function SoundToggle() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    setOn(soundOn())
    const sync = () => setOn(soundOn())
    window.addEventListener('fs:sound-pref', sync)
    window.addEventListener('focus', sync)
    const t = window.setInterval(sync, 2000) // the intro writes the preference directly
    return () => { window.removeEventListener('fs:sound-pref', sync); window.removeEventListener('focus', sync); window.clearInterval(t) }
  }, [])
  const Icon = on ? Volume2 : VolumeX
  return (
    <button type="button" aria-pressed={on} onClick={() => { setSound(!on); setOn(!on) }} className="footer-sound inline-flex min-h-11 items-center gap-2 transition-colors hover:text-white">
      <Icon aria-hidden className="size-4" /> Sudo sounds {on ? 'on' : 'off'}
    </button>
  )
}
