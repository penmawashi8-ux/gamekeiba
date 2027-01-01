// 1局終わったことを、ボドゲ広場のページへ知らせる（「あなたの記録」に数えるため）。
// 渡すのは勝ち負けだけ。別タブで直接開いて遊んでいるときは、知らせる相手がいないので何もしない。
//   r: 'w' 勝ち・クリア / 'l' 負け / '' どちらでもない（1台で何人かで遊んだときなど）
//   level: 勝った相手の強さ 1〜3（CPU戦だけ）
const KEY = 'bgc:told'

export function tellResult(key: string, r: 'w' | 'l' | '', mode: 'cpu' | 'online' | 'pvp' | '', level = 0): void {
  try {
    if (window.parent === window) return
    // 結果の画面を読み込み直しても、同じ対局を2回数えない
    if (key && sessionStorage.getItem(KEY) === key) return
    if (key) sessionStorage.setItem(KEY, key)
  } catch {
    // 保存できないだけ。知らせるほうは続ける
  }
  try {
    window.parent.postMessage({ type: 'bodoge:result', r, mode, level }, '*')
  } catch {
    // 届かなくても遊ぶぶんには支障がない
  }
}
