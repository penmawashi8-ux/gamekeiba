'use client'

import NextGames from './NextGames'
import { badgeBg, textOn } from '@/lib/contrast'
import type { HorseInfo, PayoutInfo } from '@/types/game'

interface Props {
  ranking: number[]
  horses: HorseInfo[]
  winOdds: Record<string, number>
  showOdds: Record<string, [number, number]>
  payouts: PayoutInfo[]
  showPayoutOdds: Record<string, number>
  myPublicId: string
  countdown: number
  hasBet: boolean
}

const PLACE_LABELS = ['1着', '2着', '3着']
// 金・銀・銅。銀を紙と同じ色にすると帯が消えるので、少し濃い灰にしてある。
// 銅は白文字を載せるため、載せたうえで読める濃さまで落としてある。
const PLACE_STYLES = [
  'bg-[#ffd277] text-[#4a3524]',
  'bg-[#ded2bd] text-[#4a3524]',
  'bg-[#9c5f20] text-white',
]

export default function ResultsPanel({
  ranking, horses, winOdds, showOdds, payouts, showPayoutOdds, myPublicId, countdown, hasBet
}: Props) {
  const horseMap = Object.fromEntries(horses.map(h => [h.number, h]))
  const myPayouts = payouts.filter(p => !!myPublicId && p.public_id === myPublicId)
  const myTotal   = myPayouts.reduce((s, p) => s + p.payout_amount, 0)
  // 旧バックエンドは show_payout_odds を送らず、payouts に CPU を混ぜていたのでそこから拾う
  const showActualOdds: Record<string, number> = {
    ...Object.fromEntries(
      payouts.filter(p => p.bet_type === 'show').map(p => [String(p.horse), p.odds])
    ),
    ...showPayoutOdds,
  }
  const popularityMap: Record<string, number> = Object.fromEntries(
    Object.entries(winOdds)
      .sort(([, a], [, b]) => a - b)
      .map(([horseNum], idx) => [horseNum, idx + 1])
  )

  return (
    <div className="bg-[#fffaf0] border-2 border-[#4a3524] rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[#4a3524] font-bold text-lg">レース結果</h2>
        <span className="text-[#6f563c] text-sm">
          次のレースまで <span className="text-[#8f6305] font-mono">{countdown}秒</span>
        </span>
      </div>

      {/* top 3 */}
      <div className="flex gap-2">
        {ranking.slice(0, 3).map((num, i) => {
          const h = horseMap[num]
          if (!h) return null
          const wo  = winOdds[String(num)]
          const actualShowOdds = showActualOdds[String(num)]
          const soRange = showOdds[String(num)]
          return (
            <div key={i} className="flex-1 rounded-lg overflow-hidden border border-[#e2c893]">
              <div className={`text-center text-xs font-bold py-1 ${PLACE_STYLES[i]}`}>
                {PLACE_LABELS[i]}
              </div>
              <div className="p-2 text-center">
                <span
                  className="inline-flex w-8 h-8 items-center justify-center rounded-full text-sm font-bold mb-1 ring-1 ring-[#4a3524]/40"
                  style={{ background: badgeBg(h.color), color: textOn(badgeBg(h.color)) }}
                >
                  {h.number}
                </span>
                <p className="text-[#4a3524] text-xs font-medium leading-tight">{h.name}</p>
                <p className="text-[#6f563c] text-xs">
                  {popularityMap[String(h.number)] != null
                    ? `${popularityMap[String(h.number)]}番人気`
                    : h.running_style}
                </p>
                {i === 0 && wo && (
                  <p className="text-[#8f6305] text-xs mt-1">単勝 {wo.toFixed(1)}倍</p>
                )}
                {i <= 2 && (actualShowOdds != null ? (
                  <p className="text-[#2f6aa8] text-xs">複勝 {actualShowOdds.toFixed(1)}倍</p>
                ) : soRange ? (
                  <p className="text-[#2f6aa8] text-xs">複勝 {soRange[0].toFixed(1)}〜{soRange[1].toFixed(1)}倍</p>
                ) : null)}
              </div>
            </div>
          )
        })}
      </div>

      {/* personal payout */}
      {myTotal > 0 ? (
        <div className="bg-[#eaf6e6] border border-[#b9ddb2] rounded-lg p-3">
          <p className="text-[#246330] font-bold text-center text-lg">
            払い戻し ¥{myTotal.toLocaleString()}
          </p>
          <div className="mt-2 space-y-1">
            {myPayouts.map((p, i) => (
              <div key={i} className="flex justify-between text-xs text-[#2f7a3c]">
                <span>
                  {p.bet_type === 'win' ? '単勝' : '複勝'} {p.horse}番
                  × {p.odds.toFixed(1)}倍
                </span>
                <span className="font-mono">¥{p.payout_amount.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      ) : hasBet ? (
        <div className="bg-[#fdeee9] border border-[#edc3b8] rounded-lg p-3 text-center text-[#b82a25] text-sm">
          ハズレ...
        </div>
      ) : null}

      {/* all payouts */}
      {payouts.length > 0 && (
        <div className="border-t border-[#e2c893] pt-3">
          <p className="text-[#6f563c] text-xs mb-2">全払い戻し情報</p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {payouts.map((p, i) => (
              <div key={i} className="flex justify-between text-xs bg-[#fffaf0] border border-[#f0dcb0] rounded px-2 py-1">
                <span className="text-[#5c4733]">
                  {p.display_name} — {p.bet_type === 'win' ? '単勝' : '複勝'} {p.horse}番
                </span>
                <span className="text-[#2f7a3c] font-mono">¥{p.payout_amount.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <NextGames />
    </div>
  )
}

