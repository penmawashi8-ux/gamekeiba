// 1局終わったことを、ボドゲ広場の「あなたの記録」に数えてもらう。渡すのは勝ち負けだけ。
//   ・広場のページの枠の中で遊んでいるとき … 外側のページへ知らせる
//   ・別タブで開いて遊んでいるとき … 広場と共通の Cookie に置いておく。広場のページが次に開いたときに、
//     記録へ移して Cookie を消す（/play/lib/record.js の take）。
//     見えない枠で広場のページを開いて足す方法は、iPhone の Safari で別の場所に入ってしまったのでやめた
//   r: 'w' 勝ち・クリア / 'l' 負け / '' どちらでもない（1台で何人かで遊んだときなど）
//   level: 勝った相手の強さ 1〜3（CPU戦だけ）
const KEY = 'bgc:told'
const COOKIE = 'bgc_wait'
// Cookie は1つ約4KBまで。古いものから捨てる（1件は40字ほど）
const MAX = 60

export function tellResult(key: string, r: 'w' | 'l' | '', mode: 'cpu' | 'online' | 'pvp' | '', level = 0): void {
  try {
    // 結果の画面を読み込み直しても、同じ対局を2回数えない
    if (key && sessionStorage.getItem(KEY) === key) return
    if (key) sessionStorage.setItem(KEY, key)
  } catch {
    // 保存できないだけ。知らせるほうは続ける
  }
  try {
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'bodoge:result', r, mode, level, key }, '*')
      return
    }
    const at = /^([a-z]+)\.boardgamecat\.com$/.exec(location.hostname)
    if (!at) return
    const old = new RegExp(`(?:^|; )${COOKIE}=([^;]*)`).exec(document.cookie)
    const list = old && old[1] ? old[1].split('~') : []
    list.push([at[1], r || '-', mode || '-', level, Date.now().toString(36), key ? hash(key) : '-'].join('.'))
    document.cookie = `${COOKIE}=${list.slice(-MAX).join('~')}; domain=boardgamecat.com; path=/; max-age=31536000; secure; samesite=lax`
  } catch {
    // 届かなくても遊ぶぶんには支障がない
  }
}

// 同じ対局かを見分けるための短い印。record.js の hash と同じ計算
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36)
}
