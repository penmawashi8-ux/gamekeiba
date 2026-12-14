'use client'

import { useRef, useEffect } from 'react'
import { badgeBg, textOn } from '@/lib/contrast'
import type { HorseInfo, HorsePosition, Phase } from '@/types/game'

interface Props {
  phase: Phase
  horses: HorseInfo[]
  positions: Record<string, HorsePosition>
  /** positions がレース開始から何秒時点のものか。古いサーバーでは null */
  posTime: number | null
  raceRanking: number[]
  countdown: number
}

const LANE_H    = 38
const PAD_LEFT  = 46
const PAD_RIGHT = 42

// ── 馬の作り置き（スプライト）──
//
// 馬1頭は、しっぽ・脚4本・胴・首・たてがみ・頭・耳・目・騎手で40個ほどの
// 図形でできている。これを毎フレーム全頭ぶん描き直すと、実機相当の速さ
// （CPU 1/6）で 41fps まで落ちて、12秒に85回つっかえていた。
//
// 脚の動きは sin(animT * 14) なので、animT が 2π/14 進むと同じ形に戻る。
// つまり馬の見た目は「色 × このひと回りのどこか」だけで決まる。
// そこで1周ぶんを PHASES 枚に割って最初に描いておき、毎フレームは
// 貼るだけにする。1頭あたり40回の作図が1回の貼り付けになる。
const PHASES = 12
const CYCLE  = (Math.PI * 2) / 14   // 脚がひと回りするのにかかる animT
// 貼り付け位置の基準。しっぽの先（cx-36）から鼻先（cx+49）、
// 耳の先（cy-36）から蹄（cy+26）までが収まる大きさにしてある。
const SP_W = 100, SP_H = 80, SP_OX = 44, SP_OY = 44
// 作り置きも画面も、端末の実ピクセルで持つ。CSSピクセルのまま持つと、
// 馬の位置が1CSSピクセル刻みになってカクつく（下の blitHorse のコメント）。
const DPR_CAP = 3

// 届いた位置ひとつぶん。t はレース開始からの秒数（サーバーの時計）
interface Sample { t: number; p: number; rank: number | null; finished: boolean }
// どれだけ遅れた時刻を描くか。届く間隔のばらつき（実測で最長298ms、平均207ms）を
// 吸収できるだけ取る。短くすると、便が1つ遅れただけで補間相手がいなくなって止まる
const DELAY = 0.32
// 1頭ぶんに覚えておく数。DELAY の倍以上あれば足りる
const KEEP = 8
export default function GameCanvas({ phase, horses, positions, posTime, raceRanking, countdown }: Props) {
  const canvasRef  = useRef<HTMLCanvasElement>(null)
  const animRef    = useRef<number>(0)
  const localAnimT = useRef<Record<string, number>>({})
  // ── 位置更新のため方 ──
  //
  // サーバーからの位置は5Hz（0.2秒に1回）しか来ない。以前は直近2回から速さを
  // 出して「この先ここまで進むはず」と先読みしていたが、届く間隔は実測で
  // 110〜298ms（平均207ms）とばらつくため、速さの読みが毎回外れ、行き過ぎては
  // 戻るを繰り返していた。画面上の速さは平均6.4px/sに対してぶれ±9.4px/s、
  // 瞬間では -21.9〜+43.4px/s と、前後に跳ねていた。
  //
  // 先読みはやめて、少し遅れた時刻を描くようにした。届いた位置を時刻つきで
  // 覚えておき、「いま - DELAY」の前後2つを拾って間を割るだけにする。
  // 2点とも確定値なので、間隔がばらついても速さは正しい。
  // 代わりに DELAY だけ遅れて見えるが、これは着順の表示も同じだけ遅らせるので、
  // 「まだ線に届いていないのに1着が出る」も同時に直る。
  const buf = useRef<Record<string, Sample[]>>({})
  // サーバーの時刻と手元の時計のずれ。いちばん速く届いた便を基準にする
  const clock = useRef<{ off: number | null; last: number }>({ off: null, last: -1 })

  // 馬の作り置き。出走馬（と端末の密度）が変わったときだけ作り直す
  const sprites = useRef<{ key: string; map: Map<number, HTMLCanvasElement[]> }>({ key: '', map: new Map() })
  // 実ピクセル密度と、CSSピクセルで見たキャンバスの大きさ
  const dprRef = useRef(1)
  const sizeRef = useRef({ w: 0, h: 0 })
  // カメラ（見ている位置）。先頭の進捗をそのまま使うと、補間のぶれが
  // そのまま画面全体の揺れになるので、ここでもう一段ならす
  const camRef = useRef<number | null>(null)
  // 走っていない間は中身が動かない。前回と同じなら描き直さない
  const lastSig = useRef('')

  const stateRef = useRef({ phase, horses, positions, raceRanking, countdown })
  useEffect(() => {
    stateRef.current = { phase, horses, positions, raceRanking, countdown }
  })

  useEffect(() => {
    const now = performance.now() / 1000
    // サーバーが時刻を入れてこない（デプロイが前後したときの古いサーバー）
    // ときは、届いた時刻をその位置の時刻として扱う。届く間隔のぶれが
    // そのまま速さのぶれになるが、先読みして行き過ぎては戻る、はなくなる
    const prevT = clock.current.last
    const t = posTime ?? now
    // レースが変わると時刻が0に戻る。間が大きく空いたときは、裏タブから
    // 戻って繋ぎ直した場合など。どちらも古い位置との間を割ってはいけない
    if (t < prevT || (prevT >= 0 && t - prevT > 1)) {
      buf.current = {}
      clock.current = { off: null, last: -1 }
    }
    clock.current.last = t
    // 手元の時計とのずれ。いちばん速く届いた便＝ずれがいちばん小さい便を基準にし、
    // そこからゆっくりだけ戻す（端末の時計のずれに追いつくため）
    const off = now - t
    clock.current.off = clock.current.off === null ? off
      : Math.min(clock.current.off + 0.0005, off)

    for (const [key, pos] of Object.entries(positions)) {
      const arr = buf.current[key] ?? (buf.current[key] = [])
      // 同じ時刻の便が重なったら上書き（着順だけ後から来ることがある）
      if (arr.length && arr[arr.length - 1].t >= t) arr.pop()
      arr.push({ t, p: pos.progress, rank: pos.rank, finished: pos.finished })
      if (arr.length > KEEP) arr.splice(0, arr.length - KEEP)
    }
  }, [positions, posTime])

  useEffect(() => {
    const canvas = canvasRef.current as HTMLCanvasElement
    if (!canvas) return
    const ctx = canvas.getContext('2d')!

    // キャンバスは端末の実ピクセルで持つ。CSSピクセルのまま持つと、
    // 3倍密度の画面では1CSSピクセル＝実3ピクセルの刻みでしか馬を置けず、
    // ゆっくり走る終盤は「5〜6フレーム止まって、3ピクセル飛ぶ」動きになる。
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP)
      const w = canvas.offsetWidth, h = canvas.offsetHeight
      dprRef.current = dpr
      sizeRef.current = { w, h }
      canvas.width  = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      // 以降は今までどおりCSSピクセルで描ける
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // 大きさを変えるとキャンバスの中身は消える。走っていない間は
      // 「前と同じなら描き直さない」ので、ここで忘れさせないと白いままになる
      lastSig.current = ''
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    let lastTime = performance.now()

    function draw(now: number) {
      const dt = Math.min((now - lastTime) / 1000, 0.1)
      lastTime = now

      const { phase, horses, positions, raceRanking } = stateRef.current
      const dpr    = dprRef.current
      const W      = sizeRef.current.w
      const H      = sizeRef.current.h
      const trackW = W - PAD_LEFT - PAD_RIGHT

      // 出走馬か画面の密度が変わったら作り置きを作り直す
      const spKey = `${dpr}|` + horses.map(h => `${h.number}:${h.color}`).join(',')
      if (spKey !== sprites.current.key) {
        sprites.current = { key: spKey, map: buildSprites(horses, dpr) }
      }

      // 走っていない間、画面の中身は動かない。毎フレーム塗り直す意味がないので、
      // 変わったときだけ描く（投票受付はレース本体より長く、ここが効く）
      if (phase !== 'racing') {
        const sig = [phase, spKey, W, H, dpr, raceRanking.join('-')].join('|')
        if (sig === lastSig.current) {
          animRef.current = requestAnimationFrame(draw)
          return
        }
        lastSig.current = sig
      } else {
        lastSig.current = ''
      }

      ctx.fillStyle = '#1e5c33'
      ctx.fillRect(0, 0, W, H)

      if (horses.length === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)'
        ctx.font = '14px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('サーバーに接続中...', W / 2, H / 2)
        animRef.current = requestAnimationFrame(draw)
        return
      }

      horses.forEach((h, i) => {
        const y = 10 + i * LANE_H
        ctx.fillStyle = i % 2 === 0 ? '#2a6b3b' : '#327a44'
        ctx.fillRect(PAD_LEFT, y, trackW, LANE_H - 1)
        const badge = badgeBg(h.color)
        ctx.fillStyle = badge
        ctx.beginPath()
        ctx.arc(23, y + LANE_H / 2, 13, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = textOn(badge)
        ctx.font = 'bold 11px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(String(h.number), 23, y + LANE_H / 2 + 4)
      })

      if (phase !== 'racing') {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'
        ctx.setLineDash([6, 4])
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(PAD_LEFT + trackW, 10)
        ctx.lineTo(PAD_LEFT + trackW, 10 + horses.length * LANE_H)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = 'rgba(255,255,255,0.7)'
        ctx.font = '10px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('GOAL', PAD_LEFT + trackW, 9)
      }

      if (phase === 'betting' || phase === 'waiting') {
        horses.forEach((h, i) => {
          const y = 10 + i * LANE_H + LANE_H / 2
          ctx.fillStyle = 'rgba(255,255,255,0.92)'
          ctx.font = 'bold 11px sans-serif'
          ctx.textAlign = 'left'
          ctx.fillText(h.name, PAD_LEFT + 6, y - 3)
          ctx.fillStyle = 'rgba(255,243,214,0.8)'
          ctx.font = '9px sans-serif'
          ctx.fillText(`${h.running_style}  ${h.stars}`, PAD_LEFT + 6, y + 9)
        })
      } else if (phase === 'racing') {
        // 「いま - DELAY」の位置を、届いた2点の間を割って出す。
        // 着順も同じ時刻で読むので、線に届く前に「1着」が出ることはない。
        const at = clock.current.off === null ? null : now / 1000 - clock.current.off - DELAY
        const shown: Record<string, number> = {}
        const state: Record<string, { rank: number | null; finished: boolean }> = {}
        horses.forEach(h => {
          const key = String(h.number)
          const arr = buf.current[key]
          const live = positions[key]
          if (!arr || arr.length === 0 || at === null) {
            shown[key] = live?.progress ?? 0
            state[key] = { rank: live?.rank ?? null, finished: !!live?.finished }
            return
          }
          shown[key] = sampleAt(arr, at, state, key)
        })
        const progOf = (num: number) => shown[String(num)] ?? 0
        const stateOf = (num: number) => state[String(num)] ?? { rank: null, finished: false }

        // Camera follows the pack — zooms in to 60% of track width
        //
        // 先頭の進捗をそのままカメラにすると、補間の揺らぎ（±12%ほど）が
        // 1/VIEW 倍に拡大されて画面全体に乗り、他の馬もゴール線も小刻みに
        // 揺れて見える。先頭が入れ替わった瞬間にも値が飛ぶ。
        // そこでカメラだけ別にならし、後ろへは戻さない（レースは進む一方）。
        const allProg = horses.map(h => progOf(h.number))
        const leadProg = Math.max(...allProg, 0.02)
        const VIEW = 0.6
        const rawCam = Math.max(0, Math.min(leadProg - VIEW * 0.75, 1 - VIEW))
        const camK = 1 - Math.exp(-4 * dt)
        const prevCam = camRef.current
        const camStart = prevCam === null || rawCam < prevCam - 0.05
          ? rawCam
          : Math.max(prevCam, prevCam + (rawCam - prevCam) * camK)
        camRef.current = camStart
        const camScale = 1 / VIEW

        // Scrolling ground lines for motion feel
        const dashOff = -(now / 35) % 48
        horses.forEach((_, i) => {
          const ly = 10 + i * LANE_H + LANE_H / 2
          ctx.strokeStyle = 'rgba(255,255,255,0.07)'
          ctx.setLineDash([24, 24])
          ctx.lineDashOffset = dashOff
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(PAD_LEFT, ly)
          ctx.lineTo(PAD_LEFT + trackW, ly)
          ctx.stroke()
        })
        ctx.setLineDash([])

        // Finish line at camera-adjusted position
        const finX = PAD_LEFT + (1.0 - camStart) * camScale * trackW
        if (finX >= PAD_LEFT && finX <= W - PAD_RIGHT + 20) {
          const fx = Math.min(finX, W - PAD_RIGHT)
          ctx.strokeStyle = 'rgba(255,255,255,0.85)'
          ctx.setLineDash([6, 4])
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(fx, 10)
          ctx.lineTo(fx, 10 + horses.length * LANE_H)
          ctx.stroke()
          ctx.setLineDash([])
          ctx.fillStyle = 'rgba(255,255,255,0.85)'
          ctx.font = 'bold 10px sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText('GOAL', fx, 9)
        }

        // Find current leader horse number
        const leaderNum = horses.reduce((best, h) => {
          const p = stateOf(h.number)
          const bp = stateOf(best)
          if (p.finished && !bp.finished) return best
          if (!p.finished && bp.finished) return h.number
          if (p.rank && bp.rank) return p.rank < bp.rank ? h.number : best
          return progOf(h.number) > progOf(best) ? h.number : best
        }, horses[0]?.number ?? 0)

        // Clip drawing to track area
        ctx.save()
        ctx.beginPath()
        ctx.rect(PAD_LEFT, 0, trackW, H)
        ctx.clip()

        horses.forEach((h, i) => {
          if (!positions[String(h.number)]) return
          const pos = stateOf(h.number)
          const y = 10 + i * LANE_H + LANE_H / 2
          const prog = progOf(h.number)
          const screenX = PAD_LEFT + (prog - camStart) * camScale * trackW
          if (screenX < PAD_LEFT - 80 || screenX > W + 20) return

          if (!localAnimT.current[h.number]) localAnimT.current[h.number] = 0
          if (!pos.finished) localAnimT.current[h.number] += dt * (3 + prog * 2)

          // Leader lane glow
          if (h.number === leaderNum && !pos.finished) {
            ctx.fillStyle = 'rgba(255,210,0,0.08)'
            ctx.fillRect(PAD_LEFT, 10 + i * LANE_H, trackW, LANE_H - 1)
          }

          // 鼻先が screenX になるよう中心をオフセット
          const NOSE_OFFSET = 46
          const horseX = screenX - NOSE_OFFSET

          // Speed lines behind horse
          if (!pos.finished) {
            const t = localAnimT.current[h.number]
            ctx.lineWidth = 1.2
            for (let si = 0; si < 5; si++) {
              const phase = ((t * 2.5 + si * 0.55) % 1)
              const ly = y - 9 + si * 4.5
              const len = 18 + si * 7
              ctx.globalAlpha = (1 - phase) * 0.35 * Math.min(1, prog * 4)
              ctx.strokeStyle = '#fff'
              ctx.beginPath()
              ctx.moveTo(horseX - len - phase * 35, ly)
              ctx.lineTo(horseX - phase * 35, ly)
              ctx.stroke()
            }
            ctx.globalAlpha = 1
          }

          blitHorse(ctx, sprites.current.map, h, horseX, y, localAnimT.current[h.number], dpr)
        })

        ctx.restore()

        // Rank badges (outside clip)
        horses.forEach((h, i) => {
          const pos = stateOf(h.number)
          if (!pos.rank) return
          const y = 10 + i * LANE_H + LANE_H / 2
          const rc = ['#ffd277','#ded2bd','#c9833a']
          ctx.fillStyle = rc[pos.rank - 1] ?? '#a08e74'
          roundRect(ctx, W - PAD_RIGHT + 2, y - 9, 36, 18, 3); ctx.fill()
          ctx.fillStyle = '#000'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'
          ctx.fillText(`${pos.rank}着`, W - PAD_RIGHT + 20, y + 4)
        })

        // Finished horses overlay
        const fin = horses
          .filter(h => stateOf(h.number).finished)
          .sort((a, b) => (stateOf(a.number).rank ?? 99) - (stateOf(b.number).rank ?? 99))
        if (fin.length > 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.55)'
          roundRect(ctx, PAD_LEFT + 4, 12, 116, fin.slice(0,3).length * 17 + 8, 6); ctx.fill()
          fin.slice(0, 3).forEach((h, i) => {
            ctx.fillStyle = h.color; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'
            ctx.fillText(`${i+1}着 [${h.number}] ${h.name}`, PAD_LEFT + 10, 25 + i * 17)
          })
        }
      } else if (phase === 'results') {
        horses.forEach((h, i) => {
          const rank = raceRanking.indexOf(h.number) + 1
          const y = 10 + i * LANE_H + LANE_H / 2
          const progress = rank === 1 ? 1.0 : Math.max(0.55, 1.0 - (rank - 1) * 0.05)
          blitHorse(ctx, sprites.current.map, h, PAD_LEFT + progress * trackW - 46, y, 0, dpr)
          if (rank >= 1 && rank <= 3) {
            const rc = ['#ffd277','#ded2bd','#c9833a']
            ctx.fillStyle = rc[rank - 1]
            roundRect(ctx, W - PAD_RIGHT + 2, y - 9, 36, 18, 3); ctx.fill()
            ctx.fillStyle = '#000'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'
            ctx.fillText(`${rank}着`, W - PAD_RIGHT + 20, y + 4)
          }
        })
      }

      animRef.current = requestAnimationFrame(draw)
    }

    animRef.current = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(animRef.current); ro.disconnect() }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="w-full block"
      style={{ height: Math.max(horses.length * LANE_H + 20, 180), display: 'block' }}
    />
  )
}

/** 覚えてある位置から、時刻 at のぶんを割り出す。
 *
 *  at を挟む2点が揃っていれば、その間を時間で割る（2点とも確定値なので、
 *  便の届く間隔がばらついても速さは正しく出る）。
 *  at がいちばん新しい便より先なら、便が遅れている。先読みはせず、
 *  いちばん新しい位置で止めて待つ（進めてしまうと、便が届いたとき戻る）。
 *  at がいちばん古い便より前なら、まだ貯まっていないので古い方を使う。
 *
 *  着順も同じ時刻で読む。画面の馬が線に届く前に「1着」が出ないようにするため。 */
function sampleAt(
  arr: Sample[],
  at: number,
  state: Record<string, { rank: number | null; finished: boolean }>,
  key: string,
): number {
  const last = arr[arr.length - 1]
  if (at >= last.t) {
    state[key] = { rank: last.rank, finished: last.finished }
    return last.p
  }
  if (at <= arr[0].t) {
    state[key] = { rank: arr[0].rank, finished: arr[0].finished }
    return arr[0].p
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const b = arr[i], a = arr[i - 1]
    if (at >= a.t && at <= b.t) {
      const span = b.t - a.t
      const k = span > 0 ? (at - a.t) / span : 1
      // 着順は手前の便のもの（線に届いた便の時刻になって初めて着順が出る）
      state[key] = { rank: a.rank, finished: a.finished }
      return a.p + (b.p - a.p) * k
    }
  }
  state[key] = { rank: last.rank, finished: last.finished }
  return last.p
}

/** 出走馬ぶんの作り置きを作る。1頭につき、脚のひと回りを PHASES 枚に割ったもの。
 *  画面と同じ密度で持つ（貼るときに拡大するとぼけるため）。 */
function buildSprites(horses: HorseInfo[], dpr: number): Map<number, HTMLCanvasElement[]> {
  const map = new Map<number, HTMLCanvasElement[]>()
  for (const h of horses) {
    const frames: HTMLCanvasElement[] = []
    for (let i = 0; i < PHASES; i++) {
      const c = document.createElement('canvas')
      c.width = Math.round(SP_W * dpr)
      c.height = Math.round(SP_H * dpr)
      const cx = c.getContext('2d')
      if (cx) {
        cx.setTransform(dpr, 0, 0, dpr, 0, 0)
        drawHorse(cx, SP_OX, SP_OY, h, (i / PHASES) * CYCLE)
      }
      frames.push(c)
    }
    map.set(h.number, frames)
  }
  return map
}

/** 作り置きから、いまの脚の位置に合う1枚を貼る。無ければその場で描く。 */
function blitHorse(
  ctx: CanvasRenderingContext2D,
  map: Map<number, HTMLCanvasElement[]>,
  horse: HorseInfo,
  cx: number,
  cy: number,
  animT: number,
  dpr: number,
) {
  const frames = map.get(horse.number)
  if (!frames || frames.length === 0) {
    drawHorse(ctx, cx, cy, horse, animT)
    return
  }
  // animT を1周ぶんに畳んでから、何枚目かを出す
  const i = Math.floor(((animT % CYCLE) / CYCLE) * PHASES + PHASES) % PHASES
  // 実ピクセルの格子に合わせる。整数CSSピクセルに丸めると、終盤の遅い馬は
  // 5〜6フレームに1回しか動かず、はっきりカクつく。ここを実ピクセル刻みに
  // するだけで、画面に出せるいちばん細かい刻みで動く
  const q = (v: number) => Math.round(v * dpr) / dpr
  ctx.drawImage(frames[i], q(cx - SP_OX), q(cy - SP_OY), SP_W, SP_H)
}

function drawHorse(ctx: CanvasRenderingContext2D, cx: number, cy: number, horse: HorseInfo, animT: number) {
  const col = horse.color
  const dk = darken(col)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Tail (behind body)
  const tailSway = Math.sin(animT * 14) * 5
  ctx.strokeStyle = dk
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(cx - 19, cy - 2)
  ctx.bezierCurveTo(cx - 27, cy + 3, cx - 33, cy + 10 + tailSway, cx - 36, cy + 16 + tailSway * 1.3)
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx - 19, cy - 2)
  ctx.bezierCurveTo(cx - 25, cy + 5, cx - 29, cy + 8 + tailSway * 0.5, cx - 31, cy + 13 + tailSway)
  ctx.stroke()

  // Legs helper (draws upper + lower segment + hoof)
  const drawLeg = (lx: number, phaseOff: number) => {
    const sw = Math.sin(animT * 14 + phaseOff) * 9
    const kx = lx + sw; const ky = cy + 15
    const hx = lx + sw * 0.5; const hy = cy + 24
    ctx.strokeStyle = dk; ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.moveTo(lx, cy + 8); ctx.lineTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke()
    ctx.fillStyle = '#1a0f05'
    ctx.beginPath(); ctx.ellipse(hx, hy + 2, 3, 1.5, 0, 0, Math.PI * 2); ctx.fill()
  }

  // Back legs (drawn before body so body covers the top)
  drawLeg(cx - 9, Math.PI / 2)
  drawLeg(cx - 5, 3 * Math.PI / 2)

  // Body — three overlapping ellipses for a rounder silhouette
  ctx.fillStyle = col
  ctx.beginPath(); ctx.ellipse(cx - 12, cy - 1, 11, 9, 0.22, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.ellipse(cx, cy, 22, 11, 0, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.ellipse(cx + 13, cy - 1, 11, 9, -0.15, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = dk; ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.ellipse(cx, cy, 22, 11, 0, 0, Math.PI * 2); ctx.stroke()

  // Neck (bezier filled path)
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(cx + 12, cy - 9)
  ctx.bezierCurveTo(cx + 18, cy - 17, cx + 22, cy - 24, cx + 24, cy - 27)
  ctx.lineTo(cx + 30, cy - 24)
  ctx.bezierCurveTo(cx + 27, cy - 16, cx + 22, cy - 9, cx + 18, cy - 4)
  ctx.closePath(); ctx.fill()

  // Mane
  ctx.strokeStyle = dk; ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(cx + 26, cy - 28)
  ctx.bezierCurveTo(cx + 21, cy - 22, cx + 17, cy - 15, cx + 15, cy - 7)
  ctx.stroke()
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx + 24, cy - 26)
  ctx.bezierCurveTo(cx + 19, cy - 20, cx + 15, cy - 14, cx + 13, cy - 7)
  ctx.stroke()

  // Head (rotated ellipse)
  ctx.fillStyle = col
  ctx.save()
  ctx.translate(cx + 34, cy - 21); ctx.rotate(0.25)
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = dk; ctx.lineWidth = 1; ctx.stroke()
  ctx.restore()

  // Muzzle / snout
  ctx.fillStyle = col
  ctx.beginPath(); ctx.ellipse(cx + 43, cy - 15, 5.5, 4, 0.3, 0, Math.PI * 2); ctx.fill()

  // Nostril
  ctx.fillStyle = dk
  ctx.beginPath(); ctx.ellipse(cx + 46, cy - 13, 1.5, 1, 0.3, 0, Math.PI * 2); ctx.fill()

  // Ear
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(cx + 28, cy - 28); ctx.lineTo(cx + 31, cy - 36); ctx.lineTo(cx + 35, cy - 28)
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = dk; ctx.lineWidth = 0.8; ctx.stroke()

  // Eye
  ctx.fillStyle = '#fff'
  ctx.beginPath(); ctx.arc(cx + 36, cy - 22, 2.2, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#2a1d12'
  ctx.beginPath(); ctx.arc(cx + 36.5, cy - 22, 1.3, 0, Math.PI * 2); ctx.fill()

  // Front legs (on top of body)
  drawLeg(cx + 10, 0)
  drawLeg(cx + 6, Math.PI)

  // Jockey
  const jBob = Math.sin(animT * 14) * 1.2
  ctx.fillStyle = '#fffaf0'
  ctx.strokeStyle = col; ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.ellipse(cx + 9, cy - 15 + jBob, 8, 5, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  // Jersey stripe
  ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.75
  ctx.beginPath(); ctx.moveTo(cx + 3, cy - 17 + jBob); ctx.lineTo(cx + 14, cy - 13 + jBob); ctx.stroke()
  ctx.globalAlpha = 1
  // Head
  ctx.fillStyle = '#f5c39a'
  ctx.beginPath(); ctx.arc(cx + 17, cy - 21 + jBob, 3.8, 0, Math.PI * 2); ctx.fill()
  // Helmet
  ctx.fillStyle = col
  ctx.beginPath(); ctx.arc(cx + 17, cy - 23 + jBob, 4.3, Math.PI, 0); ctx.fill()
  ctx.fillStyle = dk
  ctx.beginPath(); ctx.rect(cx + 12.5, cy - 23.5 + jBob, 9, 1.5); ctx.fill()

  // Horse number
  ctx.fillStyle = textOn(col) === '#4a3524' ? 'rgba(74,53,36,0.9)' : 'rgba(255,250,240,0.92)'
  ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText(String(horse.number), cx - 2, cy + 5)

  ctx.restore()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r)
  ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
  ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r)
  ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y); ctx.closePath()
}
function darken(hex: string): string {
  return `rgb(${Math.max(0,parseInt(hex.slice(1,3),16)-55)},${Math.max(0,parseInt(hex.slice(3,5),16)-55)},${Math.max(0,parseInt(hex.slice(5,7),16)-55)})`
}
