'use client'

import { useRef } from 'react'
import type { GameState } from '@/types/game'

const RESULTS_SECONDS = 12

/**
 * レースが終わって次の馬券が買えるまでの、おおよその秒数。
 * いちばん後ろの馬の進み方から出す。300レースの試算では、序盤はずれても7秒ほど、終わりに近いほど合う。
 */
export function secondsToNextBet(game: Pick<GameState, 'positions' | 'posTime'>): number | null {
  const last = Math.min(...Object.values(game.positions).map(p => p.progress))
  if (!game.posTime || !Number.isFinite(last) || last < 0.05) return null
  return (game.posTime / last) * (0.93 + 0.07 * last) - game.posTime + RESULTS_SECONDS
}

interface Props {
  game: GameState
  hasBet: boolean
  firstTime: boolean
}

/** 馬券を買っていない人に、いま何を待っているか・次に何をするかを大きく出す。 */
export default function NextStep({ game, hasBet, firstTime }: Props) {
  // 見積もりが揺れて秒が増えないように、いちばん小さい値を出す
  const low = useRef({ race: 0, sec: Infinity })
  if (hasBet) return null

  if (game.phase === 'racing') {
    if (low.current.race !== game.raceNumber) low.current = { race: game.raceNumber, sec: Infinity }
    const raw = secondsToNextBet(game)
    if (raw != null) low.current.sec = Math.min(low.current.sec, Math.max(15, Math.ceil(raw / 5) * 5))
    return (
      <Box>
        いまはレース中です。
        {low.current.sec < Infinity
          ? <>あと<Big>約{low.current.sec}秒</Big>で、次の馬券が買えます</>
          : '終わると、すぐ次の馬券が買えます'}
      </Box>
    )
  }
  if (game.phase === 'results') {
    return <Box>{game.countdown > 0 ? <>あと<Big>{game.countdown}秒</Big>で、次の馬券が買えます</> : 'もうすぐ、次の馬券が買えます'}</Box>
  }
  if (game.phase === 'betting' && firstTime) {
    const go = () => document.getElementById('bet-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return (
      <Box>
        馬を1頭選んで、馬券を買ってみましょう
        <button type="button" onClick={go}
          className="lg:hidden block mx-auto mt-2 px-5 py-2 rounded-lg bg-[#4a3524] text-[#fff3d6] text-sm font-bold active:scale-95 transition-all">
          馬を選ぶ ↓
        </button>
      </Box>
    )
  }
  return null
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    <div data-next-step className="bg-[#ffe9a8] border-2 border-[#4a3524] rounded-xl px-3 py-2.5 text-center text-[#4a3524] text-sm font-bold leading-relaxed text-balance">
      {children}
    </div>
  )
}

function Big({ children }: { children: React.ReactNode }) {
  return <span className="text-xl font-black tabular-nums mx-1">{children}</span>
}
