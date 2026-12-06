/**
 * 枠色（馬ごとの色）の上に馬番を置くときの文字色を決める。
 *
 * もとは「明るさ(r*299+g*587+b*114)/1000 が 150 より上なら黒」で切っていた。
 * この明るさは読みやすさとは別の尺度なので、中くらいの濃さの緑や青で
 * 白が選ばれ、白地に白のような見えかたになる馬がいた。
 *
 * WCAG の相対輝度で両方のコントラストを出し、大きいほうを使う。
 * どの色が来ても「読めるほう」が選ばれる。
 */
export const INK = '#4a3524'
export const PAPER = '#fffaf0'

function luminance(hex: string): number {
  const h = hex.replace('#', '')
  const v = [0, 2, 4].map(i => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
}

function ratio(a: string, b: string): number {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** 下地 bg の上に置く文字色。こげ茶か生成りのどちらか。 */
export function textOn(bg: string): string {
  return ratio(INK, bg) >= ratio(PAPER, bg) ? INK : PAPER
}

/**
 * 馬番の下地。
 *
 * 枠色はサーバーから来るので、どんな色が来るか分からない。中くらいの濃さの
 * 緑や青は、こげ茶を載せても生成りを載せても基準（4.5）に届かない。
 * そういう色だけ、色みはそのままに少し沈めて、生成りの数字が読める濃さにする。
 * 馬体の色と見分けがつかなくなるほどは動かさない。
 */
export function badgeBg(color: string): string {
  if (Math.max(ratio(INK, color), ratio(PAPER, color)) >= 4.5) return color
  const h = color.replace('#', '')
  const rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
  for (let k = 0.95; k >= 0.3; k -= 0.05) {
    const c = '#' + rgb.map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('')
    if (ratio(PAPER, c) >= 4.5) return c
  }
  return INK
}
