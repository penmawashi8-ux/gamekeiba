/**
 * このゲームで使う線画アイコン。
 *
 * 以前はボタンや見出しに絵文字（🏇 🌙 🐴💤 💸 🔧 🥇）を直接置いていたが、
 * 絵文字の見た目は端末まかせで、iOS・Android・PC でまったく別の絵になる。
 * 線の太さも色も揃わず、サイト全体で同じ画面に見えない。
 *
 * 線の太さと形はボドゲ広場の共通アイコン（hub/public/play/lib/icons.js）に
 * 合わせてある。viewBox 24、塗りなし、太さ 1.9、角と端は丸。
 * 色は currentColor なので、置いた場所の文字色にそのまま従う。
 *
 * 競馬にしか出てこない絵（馬・着順の盾）だけここに置く。
 * 共通で使い回すものが出てきたら、hub 側へ移すこと。
 */
type Props = {
  name: IconName
  size?: number
  className?: string
  style?: React.CSSProperties
}

const P = {
  // あそびかた
  help:
    '<circle cx="12" cy="12" r="8.8"/>' +
    '<path d="M9.5 9.4a2.6 2.6 0 1 1 3.4 2.5c-.6.2-.9.8-.9 1.4v.6"/><circle cx="12" cy="17" r="1"/>',
  // 馬の横顔。ログイン画面の看板と「休止中」で使う
  horse:
    // 左を向いた馬の首。首の後ろ→耳→額→鼻先→あご→のど、と一周する。
    // 鼻づらを左下へ張り出させないと、将棋の駒のような四角い形に見える。
    '<path d="M17 21C17.3 16 17 11.5 16 9 15.3 6.8 14 5.2 12.3 4.3' +
    'L13.2 1.5 10.2 3.5' +
    'C8.6 4.4 6.6 6 4.6 7.9 3.2 9.2 3.3 10.6 4.9 10.9' +
    'c1.2.2 2.1.1 2.9-.2' +
    'C7.4 13 6.4 15.4 5.6 17.3 5 18.7 4.8 20 4.9 21Z"/>' +
    '<path d="M12.6 4.6c1.2 2.9 1.8 6.4 1.9 9.9"/>' +
    '<circle cx="9.3" cy="6.5" r=".95" fill="currentColor" stroke="none"/>',
  // おやすみ中
  moon: '<path d="M20 14.4A8.4 8.4 0 0 1 9.6 4 8.6 8.6 0 1 0 20 14.4Z"/>',
  // 休止中（Z の重なり）
  zzz: '<path d="M4 15.5h5l-5 5h5"/><path d="M11.5 8h5l-5 6.5h5"/><path d="M18 3.5h4l-4 5h4"/>',
  // 所持金が尽きた（羽の生えた硬貨）
  coingone:
    '<circle cx="14.5" cy="13.5" r="6.5"/><path d="M14.5 10.5v6"/><path d="M12.8 12h3.4"/>' +
    '<path d="M2.5 8h5"/><path d="M4 12h3"/><path d="M3 16h2.5"/>',
  // メンテナンス中
  tools:
    '<path d="M14.5 6.2a3.8 3.8 0 0 1 5 5l-9 9a2.1 2.1 0 0 1-3-3Z"/><path d="M13 8l3 3"/>' +
    '<path d="M8.2 4.2 10 6l-2 2-1.8-1.8a2.5 2.5 0 1 1 2-2Z"/>',
  // 選んだ馬の印
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
} as const

export type IconName = keyof typeof P

export default function Icon({ name, size = 18, className, style }: Props) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size}
      fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false" className={className} style={style}
      dangerouslySetInnerHTML={{ __html: P[name] }}
    />
  )
}

/**
 * 順位の盾。1〜3位は金・銀・銅、それ以下はただの数字。
 * 絵文字のメダルと違って端末差がなく、4位以降と同じ形で並ぶ。
 */
const PLACE = [
  { bg: '#ffd277', fg: '#4a3524' },  // 金
  { bg: '#ded2bd', fg: '#4a3524' },  // 銀
  { bg: '#c9833a', fg: '#fffaf0' },  // 銅
]

export function PlaceBadge({ place }: { place: number }) {
  const c = PLACE[place - 1]
  if (!c) {
    return <span className="w-6 text-center text-xs font-bold text-[#7d6446]">{place}</span>
  }
  return (
    <span
      className="inline-flex w-6 h-6 items-center justify-center rounded-full
        text-xs font-black border-2 border-[#4a3524]"
      style={{ background: c.bg, color: c.fg }}
    >
      {place}
    </span>
  )
}
