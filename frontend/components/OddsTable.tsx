'use client'

import { memo } from 'react'

import { badgeBg, textOn } from '@/lib/contrast'
import type { HorseInfo, Pools } from '@/types/game'

interface Props {
  horses: HorseInfo[]
  winOdds: Record<string, number>
  showOdds: Record<string, [number, number]>
  pools: Pools
}

function OddsTable({ horses, winOdds, showOdds, pools }: Props) {
  if (horses.length === 0) return null

  return (
    <div className="bg-[#fffaf0] border-2 border-[#4a3524] rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 bg-[#fdeec9]">
        <h3 className="text-[#4a3524] font-bold text-sm">出馬表・オッズ</h3>
        <div className="flex gap-4 text-xs text-[#6f563c]">
          <span>単勝総額 <span className="text-[#8f6305] font-mono">¥{pools.win_total.toLocaleString()}</span></span>
          <span>複勝総額 <span className="text-[#2f6aa8] font-mono">¥{pools.show_total.toLocaleString()}</span></span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[#6f563c] text-xs border-b border-[#e2c893]">
              <th className="px-3 py-1.5 text-left w-8">枠</th>
              <th className="px-3 py-1.5 text-left">馬名</th>
              <th className="px-3 py-1.5 text-center">脚質</th>
              <th className="px-3 py-1.5 text-center">強さ</th>
              <th className="px-3 py-1.5 text-right">単勝</th>
              <th className="px-3 py-1.5 text-right">複勝</th>
            </tr>
          </thead>
          <tbody>
            {horses.map(h => {
              const wo = winOdds[String(h.number)]
              const so = showOdds[String(h.number)]
              return (
                <tr key={h.number} className="border-b border-[#f0dcb0] hover:bg-[#fffaf0]">
                  <td className="px-3 py-2">
                    <span
                      className="inline-flex w-7 h-7 items-center justify-center rounded-full text-xs font-bold ring-1 ring-[#4a3524]/40"
                      style={{
                        background: badgeBg(h.color),
                        color: textOn(badgeBg(h.color)),
                      }}
                    >
                      {h.number}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[#4a3524] font-medium whitespace-nowrap">{h.name}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={`text-xs px-1.5 py-0.5 rounded font-bold whitespace-nowrap ${styleColor(h.running_style)}`}>
                      {styleShort(h.running_style)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center text-[#8f6305] text-xs tracking-tight">
                    {h.stars}
                  </td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                    {wo ? (
                      <span className={`font-bold ${oddsColor(wo)}`}>{wo.toFixed(1)}倍</span>
                    ) : (
                      <span className="text-[#7d6446]">-</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                    {so ? (
                      <span className={`font-bold text-xs ${oddsColor(so[0])}`}>
                        {so[0].toFixed(1)}{so[0] !== so[1] ? `〜${so[1].toFixed(1)}` : ''}倍
                      </span>
                    ) : (
                      <span className="text-[#7d6446]">-</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}


function styleShort(style: string): string {
  return { '逃げ': '逃', '先行': '先', '差し': '差', '追い込み': '追' }[style] ?? style[0]
}

function styleColor(style: string): string {
  return {
    '逃げ':   'bg-[#fadcd4] text-[#a82622]',
    '先行':   'bg-[#fbe2cf] text-[#a44b18]',
    '差し':   'bg-[#dce9f6] text-[#245685]',
    '追い込み': 'bg-[#ebe0f7] text-[#6b41a8]',
  }[style] ?? 'bg-[#fdeec9] text-[#5c4733]'
}

function oddsColor(odds: number): string {
  if (odds < 2)   return 'text-[#b82a25]'
  if (odds < 5)   return 'text-[#a8501c]'
  if (odds < 10)  return 'text-[#8f6305]'
  if (odds < 30)  return 'text-[#2f7a3c]'
  return 'text-[#2f6aa8]'
}

// レース中は位置情報が毎秒5回届き、そのたびに画面全体が作り直されていた。
// ここは位置に関係しないので、受け取る値が変わらない限り作り直さない。
export default memo(OddsTable)
