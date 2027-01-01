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
    const d = e.data as { type?: unknown; line?: unknown; got?: unknown } | null
    if (d?.type === 'bodoge:ready') frame.contentWindow?.postMessage({ type: 'bodoge:add', ...told }, SITE)
    if (d?.type !== 'bodoge:added') return
    close()
    if (typeof d.line === 'string' && d.line) showLine(d.line, typeof d.got === 'string' ? d.got : '')
  }
  window.addEventListener('message', onMessage)
  frame.src = SITE + '/play/record/add.html'
  frame.title = '記録'
  frame.tabIndex = -1
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
  document.body.appendChild(frame)
}

// 数えたことを、画面の上に数秒だけ出す。下のボタンはそのまま押せる
function showLine(line: string, got: string): void {
  const p = document.createElement('p')
  p.setAttribute('role', 'status')
  p.dataset.recorded = ''
  p.textContent = `${got ? got + '\n' : ''}記録しました：${line}`
  p.style.cssText =
    'position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9999;box-sizing:border-box;' +
    'width:max-content;max-width:calc(100vw - 24px);margin:0;padding:8px 14px;border:2px solid #4a3524;border-radius:12px;white-space:pre-line;' +
    `text-align:center;background:${got ? '#ffd23f' : '#fffaf0'};color:#4a3524;font-size:13px;font-weight:700;line-height:1.6;pointer-events:none`
  document.body.appendChild(p)
  setTimeout(() => p.remove(), 7000)
}
