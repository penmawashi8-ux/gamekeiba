// 1局終わったことを、ボドゲ広場の「あなたの記録」に数えてもらう。渡すのは勝ち負けだけ。
//   ・広場のページの枠の中で遊んでいるとき … 外側のページへ知らせる
//   ・別タブで開いて遊んでいるとき … 広場の小さなページ（記録を足すだけ）を見えないように開いて渡す
//   r: 'w' 勝ち・クリア / 'l' 負け / '' どちらでもない（1台で何人かで遊んだときなど）
//   level: 勝った相手の強さ 1〜3（CPU戦だけ）
const KEY = 'bgc:told'
const SITE = 'https://boardgamecat.com'

export function tellResult(key: string, r: 'w' | 'l' | '', mode: 'cpu' | 'online' | 'pvp' | '', level = 0): void {
  try {
    // 結果の画面を読み込み直しても、同じ対局を2回数えない
    if (key && sessionStorage.getItem(KEY) === key) return
    if (key) sessionStorage.setItem(KEY, key)
  } catch {
    // 保存できないだけ。知らせるほうは続ける
  }
  try {
    const told = { r, mode, level, key }
    if (window.parent !== window) window.parent.postMessage({ type: 'bodoge:result', ...told }, '*')
    else if (/^[a-z]+\.boardgamecat\.com$/.test(location.hostname)) addFromTab(told)
  } catch {
    // 届かなくても遊ぶぶんには支障がない
  }
}

function addFromTab(told: { r: string; mode: string; level: number; key: string }): void {
  const frame = document.createElement('iframe')
  const close = () => {
    clearTimeout(limit)
    window.removeEventListener('message', onMessage)
    frame.remove()
  }
  const limit = setTimeout(close, 20000)
  const onMessage = (e: MessageEvent) => {
    if (e.origin !== SITE || e.source !== frame.contentWindow) return
    const d = e.data as { type?: unknown } | null
    if (d?.type === 'bodoge:ready') frame.contentWindow?.postMessage({ type: 'bodoge:add', ...told }, SITE)
    if (d?.type === 'bodoge:added') close()
  }
  window.addEventListener('message', onMessage)
  frame.src = SITE + '/play/record/add.html'
  frame.title = '記録'
  frame.tabIndex = -1
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
  document.body.appendChild(frame)
}
