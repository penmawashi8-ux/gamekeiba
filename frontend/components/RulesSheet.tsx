'use client'

import { useEffect } from 'react'

/**
 * あそびかた。
 *
 * これまでルールの説明がどこにも無く、入った人はいきなり
 * 「単勝」「複勝」の選択を迫られていた。オッズの意味も書いていない。
 * ヘッダーの「？」からいつでも読めるようにする。
 *
 * 数字はバックエンドの実装に合わせること:
 *   馬は8頭（game_engine.generate_race_horses(8)）
 *   受付は60秒（BETTING_SECONDS）
 *   払い戻しはパリミュチュエル式、返還率80%（WIN_TAKEOUT / SHOW_TAKEOUT）
 *   最低100円（BettingPanel）、はじめの所持金 ¥10,000
 */

type Section = { title: string; lines: string[] }

const SECTIONS: Section[] = [
  {
    title: 'ひとことで言うと',
    lines: [
      '8頭の中から勝つ馬を選んで馬券を買い、当たれば所持金が増えます。' +
        'レースは自動で何度も開催されるので、好きなときに入って好きなだけ買えます。',
      '遊ぶお金はこのゲームの中だけのものです。現金は一切関わりません。',
    ],
  },
  {
    title: '1レースの流れ',
    lines: [
      '馬券受付中（60秒）… 馬と買い方と金額を選んで買います。何枚でも買えます。',
      'レース中 … 8頭が走ります。買ったあとはできることはありません。',
      '結果発表 … 当たっていれば払い戻しが所持金に入ります。しばらくすると次のレースが始まります。',
    ],
  },
  {
    title: '買い方は2つ',
    lines: [
      '単勝 … 選んだ馬が1着になれば当たり。当てにくいぶん、払い戻しは大きくなります。',
      '複勝 … 選んだ馬が3着までに入れば当たり。当たりやすいぶん、払い戻しは小さめです。',
      '最低100円から、所持金の範囲で好きな額を買えます。',
    ],
  },
  {
    title: 'オッズの読み方',
    lines: [
      'オッズは「100円が何円になって返ってくるか」の倍率です。3.5倍の馬を1000円買って当たれば、3500円が戻ります（買った1000円は戻ってきません）。',
      'この倍率は固定ではありません。みんなが買った金額を山分けするしくみなので、' +
        '人気が集まった馬ほど倍率は下がり、買われていない馬ほど上がります。',
      '表示されているのは受付中の見込みです。最終的な倍率は締め切り後に決まります。',
    ],
  },
  {
    title: '所持金',
    lines: [
      'はじめて入ると ¥10,000 から始まります。',
      '所持金が尽きたら、結果発表のときに ¥10,000 へ戻すかどうかを聞かれます。何度でも戻せます。',
    ],
  },
  {
    title: 'こつ',
    lines: [
      '1番人気の単勝ばかり買っていると、当たっても少しずつ減っていきます。' +
        '人気の馬は複勝で買うほうが、ほとんど減りません。',
      'オッズに出にくいのが脚質です。このゲームでは「追い込み」がいちばんよく勝ちます。',
      '締め切り直前は倍率が動きます。大きく買うときは、ほかの人の買い方が出そろってからのほうが読みやすくなります。',
    ],
  },
]

export default function RulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#4a3524]/70 px-4 py-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="あそびかた"
        className="bg-[#fffaf0] border-2 border-[#4a3524] rounded-2xl w-full max-w-md
          max-h-[86vh] overflow-y-auto p-5 shadow-2xl text-[#4a3524]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">あそびかた</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="あそびかたを閉じる"
            className="text-sm font-semibold px-3 py-1.5 rounded-xl bg-[#fff3d6] text-[#5c4733]
              hover:bg-[#f3dfb0] active:scale-95 transition-all"
          >
            閉じる
          </button>
        </div>

        <div className="space-y-4">
          {SECTIONS.map(sec => (
            <div key={sec.title}>
              <p className="font-bold text-sm mb-1 border-l-[5px] border-[#4a3524] pl-2">{sec.title}</p>
              {sec.lines.map((line, i) => (
                <p key={i} className="text-sm leading-relaxed text-[#5c4733] mb-1">{line}</p>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
