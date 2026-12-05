'use client'

import { useState, useEffect } from 'react'
import {
  adoptFromUrl, answerParent, forgetPlayerName,
  getPlayerName, getSessionId, savePlayerName, tellParent,
} from '@/lib/handoff'
import { useGameSocket } from '@/hooks/useGameSocket'
import { useVersionCheck } from '@/hooks/useVersionCheck'
import GameCanvas from '@/components/GameCanvas'
import BettingPanel from '@/components/BettingPanel'
import OddsTable from '@/components/OddsTable'
import Leaderboard from '@/components/Leaderboard'
import ResultsPanel from '@/components/ResultsPanel'

function LoginScreen({ onJoin }: { onJoin: (name: string) => void }) {
  const [name, setName] = useState('')
  const submit = () => { const n = name.trim(); if (n) onJoin(n) }
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-300 px-4">
      <div className="bg-white border border-gray-200 rounded-2xl p-8 w-full max-w-sm shadow-xl">
        <div className="text-center mb-6">
          <div className="text-5xl mb-3">🏇</div>
          <h1 className="text-gray-900 text-2xl font-bold tracking-tight">競馬ゲーム</h1>
          <p className="text-gray-500 text-sm mt-1">リアルタイム馬券ゲーム</p>
        </div>
        <div className="space-y-3">
          <input
            type="text" placeholder="プレイヤー名" value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && submit()}
            maxLength={20}
            className="w-full bg-gray-50 text-gray-900 rounded-xl px-4 py-3 border border-gray-300
              focus:border-yellow-500 focus:ring-1 focus:ring-yellow-400/30 outline-none
              text-center text-base placeholder:text-gray-400"
            autoFocus
          />
          <button onClick={submit} disabled={!name.trim()}
            className="w-full py-3 bg-yellow-400 text-black font-bold rounded-xl text-base
              hover:bg-yellow-300 active:scale-95 transition-all
              disabled:opacity-30 disabled:cursor-not-allowed">
            参加する
          </button>
        </div>
        <p className="text-center text-gray-400 text-xs mt-5">
          初回参加で ¥10,000 付与 · 単勝・複勝で勝負！
        </p>
      </div>
    </div>
  )
}

function PhaseBar({ phase, countdown, raceNumber }: { phase: string; countdown: number; raceNumber: number }) {
  const mm = String(Math.floor(countdown / 60)).padStart(2, '0')
  const ss = String(countdown % 60).padStart(2, '0')
  const phaseLabel: Record<string, { label: string; color: string }> = {
    waiting: { label: '待機中',     color: 'text-gray-500' },
    betting: { label: '馬券受付中', color: 'text-emerald-600' },
    racing:  { label: 'レース中',   color: 'text-red-600' },
    results: { label: '結果発表',   color: 'text-blue-600' },
  }
  const b = phaseLabel[phase] ?? phaseLabel.waiting
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {raceNumber > 0 && (
        <span className="text-xs font-semibold text-gray-500">第{raceNumber}R</span>
      )}
      <span className={`text-xs font-bold ${b.color}`}>{b.label}</span>
      {phase === 'betting' && countdown > 0 && (
        <span className="text-yellow-600 font-mono text-sm font-bold tabular-nums">{mm}:{ss}</span>
      )}
      {phase === 'results' && countdown > 0 && (
        <span className="text-gray-500 text-xs">次まで {ss}秒</span>
      )}
    </div>
  )
}

/** メンテナンスの予告と停止中の表示。サーバーが再起動して繋がり直すと消える */
function MaintenanceBanner({ at, active }: { at: number | null; active: boolean }) {
  if (active) {
    return (
      <div className="bg-indigo-50 border-b border-indigo-200 text-indigo-800 text-center py-2 text-sm px-4">
        🔧 メンテナンス中です。数分で自動的に再開します（所持金はそのまま残ります）
      </div>
    )
  }
  if (!at) return null
  const t = new Date(at)
  const hhmm = `${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`
  return (
    <div className="bg-indigo-50 border-b border-indigo-200 text-indigo-800 text-center py-2 text-sm px-4">
      🔧 {hhmm} 以降、そのとき進行中のレースが終わったらメンテナンスに入ります（数分で再開）
    </div>
  )
}

// 夜間休止。0 で無効（既定）。バックエンドの NIGHT_START_JST と揃えること。
// Render の無課金プランは無通信15分で自動スリープするため夜間に止める意味がなく、
// 「おやすみ中」を出している時間帯のほうが機会損失になるので24時間営業にした。
const NIGHT_START_JST = 0
const NIGHT_END_JST   = 8

function isNightJST(): boolean {
  if (NIGHT_START_JST <= 0) return false
  const jstHour = new Date(Date.now() + 9 * 3600 * 1000).getUTCHours()
  return jstHour >= NIGHT_START_JST && jstHour < NIGHT_END_JST
}

function NightScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-300 px-4">
      <div className="text-center">
        <div className="text-7xl mb-6">🌙</div>
        <h1 className="text-gray-900 text-2xl font-bold mb-2">おやすみ中</h1>
        <p className="text-gray-500 text-sm mb-1">現在サーバーはお休みしています</p>
        <p className="text-gray-400 text-xs">
          毎日 {NIGHT_END_JST}:00 〜 翌 {NIGHT_START_JST}:00（JST）に営業しています
        </p>
      </div>
    </div>
  )
}

// 一時休止のお知らせ。日時を入れると、その時刻まではサーバーに繋がらないとき
// 休止中の画面を出す。null で無効（既定）。
// Render 無料枠の転送量を使い切って止まったときに使った。
// 裏では接続を試し続けるので、早めに復旧すればそのままゲームに入れる。
//
// 復旧したら必ず null に戻すこと。期限を過ぎれば画面自体は出なくなるが、
// 残したままだと別の用途で日時を入れ直したときに古い文面が出る。
// 実際、期限切れのまま残っていたせいで録画用ツールが
// 「ただいま休止中です」の画面を踏んで止まっていた。
const PAUSED_UNTIL: string | null = null

function isPaused(): boolean {
  return PAUSED_UNTIL !== null && Date.now() < Date.parse(PAUSED_UNTIL)
}

/** 「◯月◯日ごろ」。PAUSED_UNTIL が無ければ日付を出さない言い回しにする。 */
function resumeLabel(): string {
  if (!PAUSED_UNTIL) return 'まもなく'
  const d = new Date(Date.parse(PAUSED_UNTIL))
  return `${d.getMonth() + 1}月${d.getDate()}日ごろ`
}

function PausedScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-300 px-4">
      <div className="text-center max-w-sm">
        <div className="text-7xl mb-6">🐴💤</div>
        <h1 className="text-gray-900 text-2xl font-bold mb-3">ただいま休止中です</h1>
        <p className="text-gray-600 text-sm mb-1">
          一時的にお休みしています。
        </p>
        <p className="text-gray-600 text-sm mb-4">
          {/* 再開予定は PAUSED_UNTIL から出す。ここに日付を直接書くと、
              設定だけ変えたときに食い違った案内が出る。 */}
          <span className="font-bold">{resumeLabel()}</span>に再開予定です。
        </p>
        <p className="text-gray-400 text-xs">再開したらこの画面のまま自動でつながります</p>
      </div>
    </div>
  )
}

function BrokeModal({ onReset, onDismiss }: { onReset: () => void; onDismiss: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="bg-white border border-gray-200 rounded-2xl p-7 w-full max-w-xs shadow-2xl text-center">
        <div className="text-4xl mb-3">💸</div>
        <h2 className="text-gray-900 text-lg font-bold mb-1">所持金が尽きました</h2>
        <p className="text-gray-500 text-sm mb-5">¥10,000 にリセットしますか？</p>
        <div className="flex gap-3">
          <button onClick={onDismiss}
            className="flex-1 py-2.5 rounded-xl bg-gray-300 text-gray-700 text-sm font-semibold
              hover:bg-gray-300 active:scale-95 transition-all">
            このまま続ける
          </button>
          <button onClick={onReset}
            className="flex-1 py-2.5 rounded-xl bg-yellow-400 text-black text-sm font-bold
              hover:bg-yellow-300 active:scale-95 transition-all">
            リセット
          </button>
        </div>
      </div>
    </div>
  )
}

const BROKE_THRESHOLD = 100

export default function Home() {
  const [playerName, setPlayerName] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; type: 'win' | 'lose' } | null>(null)
  const [brokeAcknowledged, setBrokeAcknowledged] = useState(false)
  const [isNight, setIsNight] = useState(false)
  const [paused, setPaused] = useState(false)
  // 夜間は接続しない（サーバーは休止中。無駄な再接続でインスタンスを起こさない）
  const { game, user, connected, error, restoreError, payoutSettled, phase: connPhase, retry, placeBet, requestRestore } =
    useGameSocket(isNight ? null : playerName)

  useEffect(() => {
    const check = () => {
      setIsNight(isNightJST())
      setPaused(isPaused())
    }
    check()
    const t = setInterval(check, 60_000)
    return () => clearInterval(t)
  }, [])
  const updateAvailable = useVersionCheck()

  useEffect(() => {
    // URLに引き継ぎが載っていれば、search を消す前に受け取る
    adoptFromUrl()
    if (window.location.search) history.replaceState(null, '', window.location.pathname)
    const saved = getPlayerName()
    if (saved) setPlayerName(saved)
    return answerParent()
  }, [])

  // ボドゲ広場に埋め込まれているときは、自分が誰かを親ページへ知らせる。
  // 親は「別タブで大きく開く」のリンクにこれを載せ、新しいタブが
  // 同じ人として入れるようにする。
  useEffect(() => {
    if (!playerName) return
    getSessionId()
    tellParent()
  }, [playerName])

  useEffect(() => {
    if (user.balance >= BROKE_THRESHOLD) setBrokeAcknowledged(false)
  }, [user.balance])

  // 払い戻し確定後（payoutSettled）に残高チェック → 100円未満なら表示可能にする
  // 馬券を買っていないレースは results フェーズ開始時にチェック
  useEffect(() => {
    if (game.phase === 'results') setBrokeAcknowledged(false)
  }, [payoutSettled, game.phase])

  // 結果フェーズ中のみ表示
  const showBrokeModal = user.userId !== ''
    && user.balance < BROKE_THRESHOLD
    && !brokeAcknowledged
    && game.phase === 'results'

  const handleJoin = (name: string) => {
    savePlayerName(name)
    setPlayerName(name)
  }

  const handleChangeName = () => {
    forgetPlayerName()
    setPlayerName(null)
  }

  const handleRestore = () => {
    requestRestore()
    setBrokeAcknowledged(true)
  }

  useEffect(() => {
    if (user.lastPayout == null) return
    setToast(user.lastPayout > 0
      ? { msg: `払い戻し ¥${user.lastPayout.toLocaleString()}`, type: 'win' }
      : { msg: 'ハズレ...', type: 'lose' }
    )
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [user.lastPayout])

  if (isNight && !connected) return <NightScreen />
  if (paused && !connected) return <PausedScreen />
  if (!playerName) return <LoginScreen onJoin={handleJoin} />

  const isBetting = game.phase === 'betting'
  const isRacing  = game.phase === 'racing'
  const isResults = game.phase === 'results'

  return (
    <div className="min-h-screen bg-gray-300 text-gray-900">
      {showBrokeModal && <BrokeModal onReset={handleRestore} onDismiss={() => setBrokeAcknowledged(true)} />}
      <header className="sticky top-0 z-40 bg-gray-100/95 backdrop-blur border-b border-gray-300">
        <div className="max-w-5xl mx-auto px-3 py-2 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <PhaseBar phase={game.phase} countdown={game.countdown} raceNumber={game.raceNumber} />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:flex items-center gap-1 text-xs text-gray-500">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
              {game.online}人
            </span>
            <div className="text-right">
              <button onClick={handleChangeName}
                className="text-gray-500 text-xs leading-none mb-0.5 hover:text-gray-800 transition-colors cursor-pointer">
                {user.displayName}
              </button>
              <div className="text-yellow-600 font-mono font-bold text-sm leading-none">¥{user.balance.toLocaleString()}</div>
            </div>
            <div className={`w-2 h-2 rounded-full shrink-0 ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
          </div>
        </div>
      </header>
      <MaintenanceBanner at={game.maintenance.at} active={game.maintenance.active} />
      {connPhase === 'waking' && !connected && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-800 text-center py-2 text-sm px-4">
          サーバーを起動しています…（最大1分ほどかかります）
        </div>
      )}
      {error && connPhase !== 'waking' && (
        <div className="bg-red-50 border-b border-red-200 text-red-700 py-2 text-sm px-4
          flex items-center justify-center gap-3 flex-wrap text-center">
          <span className="break-all">{error}</span>
          {(connPhase === 'unreachable' || connPhase === 'misconfigured') && (
            <button onClick={retry}
              className="shrink-0 px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-bold
                hover:bg-red-500 active:scale-95 transition-all">
              再試行
            </button>
          )}
        </div>
      )}
      {updateAvailable && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3
          bg-blue-600 text-white text-sm font-medium px-5 py-3 rounded-xl shadow-xl">
          <span>新しいバージョンがあります</span>
          <button onClick={() => { window.location.href = window.location.pathname + '?_v=' + Date.now() }}
            className="bg-white text-blue-700 px-3 py-1 rounded-lg text-xs font-bold hover:bg-blue-50 active:scale-95 transition-all">
            更新
          </button>
        </div>
      )}
      {toast && (
        <div className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl shadow-xl text-sm font-bold
          ${toast.type === 'win' ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-200'}`}>
          {toast.msg}
        </div>
      )}
      {restoreError && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl shadow-xl text-sm font-bold bg-red-700 text-white">
          {restoreError}
        </div>
      )}
      <main className="max-w-5xl mx-auto p-3 space-y-3">
        <div className="rounded-xl overflow-hidden ring-1 ring-black/5 shadow-xl">
          <GameCanvas phase={game.phase} horses={game.horses} positions={game.positions}
            raceRanking={game.raceRanking} countdown={game.countdown} />
        </div>
        {(isBetting || isRacing) && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-3">
              <OddsTable horses={game.horses} winOdds={game.winOdds} showOdds={game.showOdds} pools={game.pools} />
            </div>
            <div className="lg:col-span-2">
              <BettingPanel horses={game.horses} winOdds={game.winOdds} showOdds={game.showOdds}
                user={user} onBet={placeBet} disabled={!isBetting} />
            </div>
          </div>
        )}
        {isResults && (
          <ResultsPanel ranking={game.raceRanking} horses={game.horses} winOdds={game.winOdds}
            showOdds={game.showOdds} payouts={game.payouts} showPayoutOdds={game.showPayoutOdds} myPublicId={user.publicId} countdown={game.countdown}
            hasBet={user.myBets.length > 0} />
        )}
        {(game.leaderboard.length > 0 || game.onlineLeaderboard.length > 0) && (
          <Leaderboard leaderboard={game.leaderboard} onlineLeaderboard={game.onlineLeaderboard}
            myName={user.displayName} myPublicId={user.publicId} />
        )}
      </main>
    </div>
  )
}
