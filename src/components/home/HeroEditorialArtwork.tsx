import { formatInr } from "@/lib/services/gold-calculator";

interface HeroEditorialArtworkProps {
  rate22k: number;
  rate24k: number;
}

export function HeroEditorialArtwork({ rate22k, rate24k }: HeroEditorialArtworkProps) {
  return (
    <div className="relative mx-auto w-full max-w-[480px] py-6 sm:py-8 select-none">
      {/* Subtle orbital ring lines echoing unified clarity */}
      <svg
        aria-hidden="true"
        viewBox="0 0 480 340"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-70"
      >
        <ellipse
          cx="240"
          cy="170"
          rx="165"
          ry="118"
          fill="none"
          stroke="#DFD7C4"
          strokeWidth="1"
        />
        <ellipse
          cx="240"
          cy="170"
          rx="125"
          ry="86"
          fill="none"
          stroke="#E8E1D0"
          strokeWidth="1"
        />
      </svg>

      <div className="relative flex items-center justify-center gap-4 sm:gap-7">
        {/* Card 01: Swarna Bullion Panel */}
        <div className="relative w-[176px] sm:w-[205px] -rotate-3 rounded-md bg-gradient-to-br from-[#F1DA9D] via-[#EAD08C] to-[#DEC075] p-4 sm:p-5 text-bhumi-900 shadow-[0_22px_45px_-18px_rgba(73,50,11,0.28)] border border-swarna-400/50 transition-transform duration-500 hover:rotate-0">
          <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.18em] text-swarna-900/80">
            <span>Swarna</span>
            <span>01</span>
          </div>

          <div className="my-6 sm:my-7 flex justify-center">
            <div className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full border-2 border-swarna-600/50 bg-gradient-to-br from-[#F7E5B4] to-[#CE9D3F] shadow-inner">
              <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border border-swarna-700/35">
                <span className="font-serif text-3xl sm:text-4xl font-semibold text-swarna-900">
                  S
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-swarna-900/15 pt-2.5 flex items-end justify-between">
            <div>
              <div className="text-[9px] uppercase tracking-[0.18em] text-swarna-900/75">
                Gold, Made Clear
              </div>
              <div className="font-serif text-sm font-semibold">
                22K {formatInr(rate22k)}/g
              </div>
            </div>
            <span className="text-[11px] text-swarna-900/70">↗</span>
          </div>
        </div>

        {/* Card 02: Bhumi Architectural Panel */}
        <div className="relative mt-10 w-[176px] sm:w-[205px] rotate-3 rounded-md bg-gradient-to-br from-[#193B2C] to-[#112A1F] p-4 sm:p-5 text-ivory-50 shadow-[0_24px_48px_-18px_rgba(13,34,24,0.45)] border border-bhumi-500/40 transition-transform duration-500 hover:rotate-0">
          <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.18em] text-ivory-200/75">
            <span>Bhumi</span>
            <span>02</span>
          </div>

          {/* Minimal architectural facade geometry */}
          <div className="my-5 sm:my-6 flex items-end justify-center gap-1.5 h-24">
            <div className="h-14 w-8 rounded-t-[2px] bg-bhumi-500/55" />
            <div className="h-22 w-16 rounded-t-[2px] bg-ivory-200/90 p-2 grid grid-cols-2 gap-1.5 items-center">
              <div className="h-2.5 w-full bg-bhumi-700/80" />
              <div className="h-2.5 w-full bg-bhumi-700/80" />
              <div className="h-2.5 w-full bg-bhumi-700/80" />
              <div className="h-2.5 w-full bg-bhumi-700/80" />
              <div className="h-2.5 w-full bg-bhumi-700/80" />
              <div className="h-2.5 w-full bg-bhumi-700/80" />
            </div>
          </div>

          <div className="border-t border-ivory-100/15 pt-2.5 flex items-end justify-between">
            <div>
              <div className="text-[9px] uppercase tracking-[0.18em] text-ivory-200/75">
                Find Your Place
              </div>
              <div className="font-serif text-sm font-semibold text-ivory-50">
                RERA &amp; Plot Verified
              </div>
            </div>
            <span className="text-[11px] text-ivory-200/80">↗</span>
          </div>
        </div>
      </div>

      {/* Floating clarity indicator */}
      <div className="relative z-10 -mt-5 ml-4 sm:ml-10 inline-flex items-center gap-3 rounded-md border border-ivory-300 bg-card px-4 py-2.5 shadow-[0_14px_30px_-10px_rgba(22,54,40,0.14)]">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-swarna-50 border border-swarna-200 text-swarna-700 text-xs">
          ✦
        </div>
        <div>
          <div className="text-xs font-semibold text-bhumi-900">
            One platform &middot; Odisha Pilot
          </div>
          <div className="text-[11px] text-muted-foreground">
            24K {formatInr(rate24k)}/g &middot; Talcher, Angul &amp; Bhubaneswar
          </div>
        </div>
      </div>
    </div>
  );
}
