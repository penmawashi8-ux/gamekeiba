'use client'

import { useState, memo } from 'react'

import { PlaceBadge } from '@/components/Icon'

import type { RankingRow } from '@/types/game'

interface Props {
  leaderboard: RankingRow[]
  onlineLeaderboard: RankingRow[]
  myName: string
  myPublicId: string
}

type Tab = 'online' | 'total'

const TABS: { key: Tab; label: string }[] = [
  { key: 'online', label: 'オンライン' },
  { key: 'total',  label: 'トータル' },
]

function Leaderboard({ leaderboard, onlineLeaderboard, myName, myPublicId }: Props) {
  const [tab, setTab] = useState<Tab>('online')
  const rows = tab === 'online' ? onlineLeaderboard : leaderboard
  // 名前は重複しうるので識別子で見分ける。識別子が無い（古いサーバー）ときだけ名前で比べる
  const isMe = ([name, , pid]: RankingRow) => pid ? pid === myPublicId : name === myName

  return (
    <div className="bg-[#fffaf0] border-2 border-[#4a3524] rounded-lg overflow-hidden">
      <div className="px-4 py-2 bg-[#fdeec9] flex items-center justify-between gap-2">
        <h3 className="text-[#4a3524] font-bold text-sm">残高ランキング TOP5</h3>
        <div className="flex rounded-md border border-[#d6b87f] overflow-hidden text-xs">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-2 py-1 ${tab === t.key
                ? 'bg-[#4a3524] text-white font-bold'
                : 'bg-[#fffaf0] text-[#5c4733]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-xs text-[#6f563c] text-center">まだランキングはありません</p>
      ) : (
        <div className="divide-y divide-[#f0dcb0]">
          {rows.map((row, i) => {
            const [name, balance] = row
            const me = isMe(row)
            return (
            <div
              key={i}
              className={`flex items-center justify-between px-4 py-2
                ${me ? 'bg-[#fff6dd]' : ''}`}
            >
              <div className="flex items-center gap-2">
                <PlaceBadge place={i + 1} />
                <span className={`text-sm font-medium ${me ? 'text-[#8f6305]' : 'text-[#5c4733]'}`}>
                  {name}{me ? ' (あなた)' : ''}
                </span>
              </div>
              <span className="font-mono text-sm text-[#2f7a3c]">
                ¥{balance.toLocaleString()}
              </span>
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// レース中は位置情報が毎秒5回届き、そのたびに画面全体が作り直されていた。
// ここは位置に関係しないので、受け取る値が変わらない限り作り直さない。
export default memo(Leaderboard)
