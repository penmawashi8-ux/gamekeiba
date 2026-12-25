import type { Metadata, Viewport } from 'next'
import { Zen_Kaku_Gothic_New, Zen_Maru_Gothic } from 'next/font/google'
import './globals.css'

// サイト共通の書体。next/font は取得したファイルを自前で配信するので、
// 表示のときに Google へ取りに行かず、文字の入れ替わり（ちらつき）も出ない。
// 日本語フォントは文字の範囲ごとに百個以上に分かれていて、先読みすると開くたびに
// 全部（2書体で359個）を取りに行き、画面が出るまで数秒かかる。使う文字のぶんだけにする。
// 本文は角ゴシック、見出しは丸ゴシック。駄菓子屋の値札の字に寄せている。
const body = Zen_Kaku_Gothic_New({
  weight: ['400', '500', '700'],
  subsets: ['latin'],
  preload: false,
  variable: '--font-body',
  display: 'swap',
})
const head = Zen_Maru_Gothic({
  weight: ['700', '900'],
  subsets: ['latin'],
  preload: false,
  variable: '--font-head',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://gamekeiba.boardgamecat.com'),
  title: '競馬ゲーム',
  description: 'ブラウザで遊べるリアルタイム競馬ゲーム',
  // このサブドメインはゲーム本体で、クローラーが読める本文がほとんどない
  // （最初に出るのは名前の入力欄だけ）。審査対象ドメイン boardgamecat.com に
  // 本文のないページを並べることになり、AdSense の
  // 「screens without publisher-content」に当たるため検索インデックスから外す。
  // 説明文を持つ正規のページは https://boardgamecat.com/games/keiba 側。
  robots: {
    index: false,
    follow: true,
  },
}

// themeColor は metadata では非推奨（Next.js 14 以降）。viewport に移す。
export const viewport: Viewport = {
  themeColor: '#fff3d6',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={`${body.variable} ${head.variable}`}>
      <body className="min-h-screen">
        {/*
          ボドゲ広場の /games/keiba は、このアプリを iframe で埋め込んだうえで
          親ページ側に「バーチャル競馬」の見出しを出している。枠の中でも同じ見出しを
          出すと二重になるので、枠の中にいるときだけ目印を付けて隠す。
          本文より先に実行させて、一瞬見えてから消えるのを防いでいる。
          （別ドメインからの埋め込みでは window.top を読むと例外になるので、
            その場合も「枠の中」として扱う）
        */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(window.self!==window.top)document.documentElement.setAttribute('data-embed','1')}catch(e){document.documentElement.setAttribute('data-embed','1')}",
          }}
        />
        {children}
      </body>
    </html>
  )
}
