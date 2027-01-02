'use client'

import { useState, memo } from 'react'
import Icon from '@/components/Icon'
import { badgeBg, textOn } from '@/lib/contrast'
import type { HorseInfo, Bet } from '@/types/game'
import type { UserState } from '@/types/game'

interface Props {
  horses: HorseInfo[]
  winOdds: Record<string, number>
  showOdds: Record<string, [number, number]>
  user: UserState
  onBet: (betType: 'win' | 'show', horse: number, amount: number) => void
  disabled: boolean
  /** 初めての人に、買い方の順番を出す */
  guide: boolean
}

const PRESETS = [100, 500, 1000, 5000, 10000]

function BettingPanel({ horses, winOdds, showOdds, user, onBet, disabled, guide }: Props) {
  const [selectedHorse, setSelectedHorse] = useState<number | null>(null)
  const [betType, setBetType] = useState<'win' | 'show'>('win')
  const [amount, setAmount] = useState(500)
  const [flash, setFlash] = useState<string | null>(null)
  const [amountTouched, setAmountTouched] = useState(false)

  const handleBet = () => {
    if (!selectedHorse) { setFlash('馬を選択してください'); return }
    if (amount < 100)   { setFlash('最低100円から'); return }
    if (amount > user.balance) { setFlash('残高不足です'); return }
    onBet(betType, selectedHorse, amount)
    setFlash(`${selectedHorse}番に${betType === 'win' ? '単勝' : '複勝'} ${amount.toLocaleString()}円`)
    setTimeout(() => setFlash(null), 2000)
  }

  const selectedWinOdds  = (betType === 'win'  && selectedHorse) ? winOdds[String(selectedHorse)]  ?? null : null
  const selectedShowRange = (betType === 'show' && selectedHorse) ? showOdds[String(selectedHorse)] ?? null : null

  return (
    <div className="bg-[#fffaf0] border-2 border-[#4a3524] rounded-lg p-4 space-y-4 h-full">
      <div className="flex items-center justify-between">
        <h2 className="text-[#4a3524] font-bold text-lg">馬券購入</h2>
        <span className="text-[#8f6305] font-mono text-sm">
          残高 ¥{user.balance.toLocaleString()}
        </span>
      </div>

      {guide && (
        <ol data-guide className="grid grid-cols-3 gap-1 text-center text-xs font-bold leading-tight">
          {['馬を選ぶ', '金額を選ぶ', '買う'].map((t, i) => {
            const now = user.myBets.length > 0 ? 3 : !selectedHorse ? 0 : amountTouched ? 2 : 1
            return (
              <li key={t} className={`rounded-lg border-2 px-1 py-1.5 ${i === now
                ? 'border-[#4a3524] bg-[#ffd277] text-[#4a3524]'
                : i < now ? 'border-[#2f7a3c] bg-[#dcf0d6] text-[#246330]' : 'border-[#e2c893] text-[#6f563c]'}`}>
                <span className="block">{i < now ? <Icon name="check" size={12} className="mx-auto" /> : i + 1}</span>{t}
              </li>
            )
          })}
        </ol>
      )}
      {guide && (
        <p className="text-[#4a3524] text-sm font-bold text-center leading-snug text-balance">
          {user.myBets.length > 0 ? '買えました！ レースが始まるのを待ちましょう'
            : !selectedHorse ? '下の8頭から、勝ちそうな馬を1頭押してください'
            : !amountTouched ? `${selectedHorse}番を選びました。金額は、このままでも買えます`
            : '「馬券を買う」を押してください'}
        </p>
      )}

      {/* bet type */}
      <div className="flex gap-2">
        {(['win', 'show'] as const).map(bt => (
          <button
            key={bt}
            onClick={() => setBetType(bt)}
            className={`flex-1 py-2 rounded font-bold text-sm transition
              ${betType === bt
                ? 'bg-[#ffd277] text-[#4a3524]'
                : 'bg-[#fdeec9] text-[#5c4733] hover:bg-[#f3dfb0]'
              }`}
          >
            {bt === 'win' ? '単勝' : '複勝'}
          </button>
        ))}
      </div>

      {/* horse grid */}
      <div className="grid grid-cols-4 gap-1.5">
        {horses.map(h => (
          <button
            key={h.number}
            onClick={() => setSelectedHorse(h.number)}
            disabled={disabled}
            style={{
              borderColor: visibleBorderColor(h.color),
              ...(selectedHorse === h.number && {
                boxShadow: `0 0 0 3px ${visibleBorderColor(h.color)}, 3px 3px 0 #4a3524`,
                backgroundColor: visibleBorderColor(h.color) + '22',
              }),
            }}
            className={`relative py-2 rounded text-xs font-bold transition-all border-2
              ${selectedHorse === h.number
                ? 'scale-110'
                : 'opacity-75 hover:opacity-100'
              }
              ${disabled ? 'cursor-not-allowed' : ''}`}
          >
            {selectedHorse === h.number && (
              <Icon name="check" size={10} className="absolute top-0.5 right-0.5"
                style={{ color: visibleBorderColor(h.color) }} />
            )}
            <span
              className="block rounded-sm px-1 mb-0.5 text-center"
              style={{ background: badgeBg(h.color), color: textOn(badgeBg(h.color)) }}
            >
              {h.number}
            </span>
            <span className="text-[#5c4733] block text-center leading-tight">
              {h.name.slice(0, 4)}
            </span>
            <span className="text-[#2f7a3c] block text-center leading-tight" style={{ fontSize: '0.6rem' }}>
              {betType === 'win'
                ? (winOdds[String(h.number)] ? `${winOdds[String(h.number)].toFixed(1)}倍` : '-')
                : (() => { const r = showOdds[String(h.number)]; return r ? (r[0] !== r[1] ? `${r[0].toFixed(1)}〜${r[1].toFixed(1)}倍` : `${r[0].toFixed(1)}倍`) : '-' })()
              }
            </span>
          </button>
        ))}
      </div>

      {/* amount */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1">
          {PRESETS.map(p => (
            <button
              key={p}
              onClick={() => { setAmount(p); setAmountTouched(true) }}
              className={`px-2 py-1 rounded text-xs font-bold transition
                ${amount === p ? 'bg-[#ffd277] text-[#4a3524]' : 'bg-[#fdeec9] text-[#5c4733] hover:bg-[#f3dfb0]'}`}
            >
              {p >= 1000 ? `${p / 1000}k` : p}
            </button>
          ))}
          <button
            onClick={() => { setAmount(user.balance); setAmountTouched(true) }}
            className="px-2 py-1 rounded text-xs font-bold bg-[#a82622] text-white hover:bg-[#c22f2a]"
          >
            ALL IN
          </button>
        </div>
        <div className="flex gap-2 items-center">
          <input
            type="number"
            min={100}
            step={100}
            value={amount}
            onChange={e => { setAmount(Math.max(0, parseInt(e.target.value) || 0)); setAmountTouched(true) }}
            className="flex-1 bg-[#fffaf0] text-[#4a3524] rounded px-3 py-1.5 text-sm font-mono border border-[#d6b87f] focus:border-[#d8a01a] outline-none"
          />
          <span className="text-[#7d6446] text-sm">円</span>
        </div>
      </div>

      {/* expected payout */}
      {selectedHorse && (selectedWinOdds != null || selectedShowRange != null) && (
        <div className="bg-[#fffaf0] border border-[#e2c893] rounded px-3 py-2 text-sm flex justify-between items-center">
          <span className="text-[#6f563c]">予想払戻</span>
          {selectedWinOdds != null ? (
            <span className="text-[#2f7a3c] font-bold">
              ¥{(Math.floor(amount * selectedWinOdds / 10) * 10).toLocaleString()}
            </span>
          ) : selectedShowRange != null ? (
            <span className="text-[#2f7a3c] font-bold text-xs">
              ¥{(Math.floor(amount * selectedShowRange[0] / 10) * 10).toLocaleString()}
              {selectedShowRange[0] !== selectedShowRange[1] && <>〜¥{(Math.floor(amount * selectedShowRange[1] / 10) * 10).toLocaleString()}</>}
            </span>
          ) : null}
        </div>
      )}

      {/* submit */}
      <button
        onClick={handleBet}
        disabled={disabled || !selectedHorse}
        className={`w-full py-3 rounded-lg font-bold text-base transition
          ${disabled || !selectedHorse
            ? 'bg-[#f3dfb0] text-[#6f563c] cursor-not-allowed'
            : 'bg-[#ffd277] text-[#4a3524] hover:bg-[#ffdf9c] active:scale-95'
          }`}
      >
        {disabled ? 'レース中は買えません' : '馬券を買う'}
      </button>

      {flash && (
        <div className="bg-[#dcf0d6] text-[#246330] text-sm text-center rounded px-2 py-1 animate-pulse">
          {flash}
        </div>
      )}

      {/* current bets */}
      {user.myBets.length > 0 && (
        <div className="border-t border-[#e2c893] pt-3">
          <p className="text-[#6f563c] text-xs mb-2">購入済み馬券</p>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {user.myBets.map((b, i) => (
              <div key={i} className="flex justify-between text-xs bg-[#fffaf0] border border-[#f0dcb0] rounded px-2 py-1">
                <span className="text-[#5c4733]">
                  {b.bet_type === 'win' ? '単勝' : '複勝'} {b.horse}番
                </span>
                <span className="text-[#8f6305] font-mono">¥{b.amount.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}


function visibleBorderColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const brightness = (r * 299 + g * 587 + b * 114) / 1000
  if (brightness < 60)  return '#8a7050'
  if (brightness > 200) return '#6f563c'
  return hex
}

// レース中は位置情報が毎秒5回届き、そのたびに画面全体が作り直されていた。
// ここは位置に関係しないので、受け取る値が変わらない限り作り直さない。
export default memo(BettingPanel)
