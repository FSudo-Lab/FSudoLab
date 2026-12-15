'use client'

import { ArrowUpRight, Play } from 'lucide-react'
import { useState } from 'react'
import { story } from '@/lib/story-content'

export function VideoSection() {
  const v = story.film
  const ytId = v.youtubeId || 'IU1tapENB7I'
  const [playing, setPlaying] = useState(false)

  const embedSrc = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`

  return (
    <section
      id="film"
      data-bg={v.bg}
      data-theme="light"
      aria-labelledby="film-title"
      className="fs-section relative z-[2] text-[#0B0912]"
    >
      <div className="fs-wrap relative z-[2]">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#7136D0]">{v.chapter}</p>
            <h2 id="film-title" className="fs-display fs-h2 mt-3 max-w-[16ch]">
              {v.title}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:col-span-5 lg:justify-end">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#544a6e]">
              {v.label} · {v.duration}
            </span>
            <a
              href={v.youtubeUrl || `https://youtu.be/${ytId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B0912]/15 px-4 py-2 text-xs font-semibold text-[#0B0912] transition-colors hover:border-[#7136D0] hover:text-[#7136D0]"
            >
              Watch on YouTube <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </a>
          </div>
        </div>

        <div className="mt-8 sm:mt-10">
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#0B0912]/10 bg-[#0B0912] shadow-[0_32px_80px_-32px_rgba(11,9,18,0.45)]">
            {playing ? (
              <iframe
                src={embedSrc}
                title={v.label}
                className="absolute inset-0 h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="cine-poster group relative block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7136D0]"
                aria-label={`Play ${v.label} on YouTube`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={v.poster}
                  alt={v.label}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                  loading="lazy"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0912]/70 via-[#0B0912]/15 to-transparent" />
                <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#0B0912] shadow-[0_14px_38px_rgba(11,9,18,0.45)] transition-transform duration-300 group-hover:scale-110 sm:h-20 sm:w-20">
                  <Play className="ml-1 h-7 w-7 fill-current sm:h-8 sm:w-8" aria-hidden />
                </span>
                <span className="absolute bottom-4 left-4 rounded-full bg-[#0B0912]/75 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm sm:bottom-6 sm:left-6">
                  Play film · {v.duration}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
