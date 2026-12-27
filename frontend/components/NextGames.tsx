'use client'

// 結果の画面の下に出す「つぎに遊ぶなら」。
// ボドゲ広場のほかのゲームと同じ見た目にしてある。押すと、そのゲームのページへ移る。
import { useEffect, useRef } from 'react'

const NEXT = [
  { id: 'chinchiro', name: 'チンチロリン', why: '3つのサイコロの目で勝負' },
  { id: 'sugoroku', name: 'すごろく', why: '運まかせで、みんなで盛り上がる' },
]

export default function NextGames() {
  // 出てすぐの0.5秒は押しても移らない（盤を続けて押していた指が当たるため）
  const shownAt = useRef(0)
  useEffect(() => { shownAt.current = Date.now() }, [])

  return (
    <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(74,53,36,.25)' }}>
      <p style={{ fontSize: 11, fontWeight: 700, color: '#5c4733', margin: '0 0 7px', textAlign: 'center' }}>つぎに遊ぶなら</p>
      <div style={{ display: 'flex', gap: 8 }}>
        {NEXT.map(g => (
          <a
            key={g.id}
            href={`https://boardgamecat.com/games/${g.id}`}
            target="_top"
            data-next={g.id}
            onClick={e => { if (Date.now() - shownAt.current < 500) e.preventDefault() }}
            style={{ flex: '1 1 0', minWidth: 0, display: 'block', padding: '8px 9px', border: '1.5px solid #4a3524', borderRadius: 12, background: '#fffaf0', color: '#4a3524', textDecoration: 'none', textAlign: 'left' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, lineHeight: 1.3 }}>
              <img src={`https://boardgamecat.com/icons/${g.id}.svg`} alt="" width={26} height={26} style={{ width: 26, height: 26, borderRadius: '50%', flexShrink: 0 }} onError={e => { e.currentTarget.style.display = 'none' }} />
              {g.name}
            </span>
            <span style={{ display: 'block', fontSize: 10, lineHeight: 1.5, color: '#5c4733', marginTop: 4 }}>{g.why}</span>
          </a>
        ))}
      </div>
    </div>
  )
}
