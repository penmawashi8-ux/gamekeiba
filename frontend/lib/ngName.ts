// プレイヤー名に使えない言葉を弾く。
//
// 公開された部屋では、名前が他の人の画面にそのまま出る。下ネタの名前が
// 置かれると、遊びに来ただけの人がそれを見ることになるので、入力の時点で
// 止める。すでに保存されている名前も safeName() を通して表示する。
//
// このファイルは6つのアプリに同じ内容で置いてある（共有パッケージが無いため）。
// 直すときは全部に反映すること。言葉そのものは下の BAD に集めてあるので、
// 足し引きはそこだけを見ればよい。
//
// 判定の考え方:
//   1. 書き方の違いを消す（全角→半角、カタカナ→ひらがな、記号と空白を除く、
//      1→i 0→o のような置き換え、同じ字の連続を1つに、っ と ー を除く）
//   2. 消したあとの文字列に、使えない言葉が含まれていたら弾く
//   3. ふつうの語に紛れ込む言葉は、単語として切り出したときだけ弾く。
//      ass は class に、anal は analysis に、anus は Uranus に、cock は
//      cocktail に入ってしまうため
//
// 載せなかった言葉（ふつうの名前や語を巻き添えにするため）:
//   えっち  … 「えっちゃん」（恵子・悦子の愛称）を弾いてしまう
//   ちつ    … 「秩序」/ だいべん … 「代弁」/ げり … 「ゲリラ」
//   ふぐり  … 「ふぐ料理」/ しゃせい … 「写生」/ ちんすこ …「ちんすこう」
//   いずれも漢字のほう（膣・大便・射精）は載せてある

/** どこに現れても弾く言葉。 */
const BAD = [
  // 日本語（かな）
  'ちんこ', 'ちんちん', 'ちんぽ', 'ちんぽこ', 'ちんげ', 'おちんちん',
  'まんこ', 'おまんこ', 'おめこ', 'まんげ',
  'きんたま', 'たまきん',
  'おっぱい', 'ぱいおつ', 'ぱいずり', 'ちくび', 'にゅうりん',
  'せっくす', 'せくろす', 'すけべ', 'すけべえ', 'へんたい',
  'おなにー', 'おなほ', 'せんずり', 'しこしこ', 'ふぇら', 'くんに',
  'なかだし', 'ぶっかけ', 'ぜつりん', 'いんらん', 'ぺにす',
  'ゔぁぎな', 'ばぎな', 'くりとりす', 'ぼっき', 'せいえき',
  'どうてい', 'あへがお', 'けつあな',
  'でぃるど', 'ばいぶれーた', 'でりへる', 'そーぷらんど', 'ふうぞく',
  'うんこ', 'うんち', 'うんぴ', 'しょうべん', 'おしっこ',
  // 日本語（漢字・記号まじり）
  '陰茎', '陰部', '陰毛', '射精', '精液', '勃起', '自慰', '性交', '性器',
  '睾丸', '乳首', '乳輪', '童貞', '変態', '痴漢', '痴女', '売春', '援交',
  '大便', '小便', '脱糞', '糞', '尿', '膣', '肛門',
  // ローマ字・英語（4文字以上）
  'chinko', 'chinchin', 'chinpo', 'manko', 'omanko', 'omeko', 'kintama',
  'oppai', 'paizuri', 'ecchi', 'etchi', 'hentai', 'sukebe', 'onani',
  'onanie', 'senzuri', 'shikoshiko', 'fera', 'nakadashi', 'bukkake',
  'unko', 'unchi', 'shikko',
  'fuck', 'fuk', 'fck', 'shit', 'bitch', 'bastard', 'dick',
  'pussy', 'cunt', 'penis', 'vagina', 'boob', 'tits', 'titty', 'nipple',
  'rectum', 'dildo', 'vibrator', 'orgasm', 'ejaculat',
  'masturbat', 'blowjob', 'handjob', 'creampie', 'cumshot', 'jizz',
  'porn', 'xvideos', 'hardcore', 'erotic', 'lewd', 'horny', 'whore',
  'slut', 'prostitut', 'semen', 'scrotum', 'testicle', 'genital',
  'poop', 'turd', 'feces', 'urine', 'wank', 'milf',
];

/**
 * 名前がそれ「だけ」のときに弾く言葉。
 * 「えっち」は弾きたいが「えっちゃん」（恵子・悦子の愛称）は通したい、
 * といったものをここに置く。
 */
/** 言い換えて通り抜けていたもの。 */
const BAD_MORE = [
  'あなる', 'えろい', 'えろがき', 'やりちん', 'やりまん', 'ちんかす', 'まんかす', 'ぱいぱん', 'ぱいぱい',
  'ぽこちん', 'んちんち', 'おちちん', 'ちんまん', 'まんちん', 'きつまん', 'くそびっち', 'くそびち', 'ちゅこちゅこ',
  '金玉', 'ちん毛', 'まん毛', 'ちん子', 'ちんp', 'まoこ', 'ちoこ',
];

/** 使えない言葉がたまたま入っている、ふつうの言葉。見る前に取りのぞく。 */
const FINE = ['なるほど', 'まんげつ', 'まんげきょう', 'ちんげんさい', 'うんちく',
  '死ねない', 'いきちがい', '行きちがい', 'がいじん'];

/** 人を傷つける言葉。 */
const BAD_ABUSE = [
  '死ね', '氏ね', 'しねしね', 'しねよ', 'しねや', 'しねかす', 'しねくそ', '殺すぞ', '殺すば',
  '殺してやる', 'ころすぞ', 'ころしてやる', 'ぶっころ', 'ぶころ', 'ぶっ殺', 'ぶ殺', 'くたばれ',
  '自殺しろ', '死んでくれ', 'きちがい', 'がいじ', 'nigger', 'nigga',
];

const BAD_WHOLE = [
  'しね', 'aね', 'ころす', '殺す', 'きえろ', '消えろ', 'kys',
  'ちん', 'まん', 'おちん', 'まんまん', 'しこ', 'えろ', 'えろす', 'びっち', 'れいぷ',
  'えっち', 'えっちい', 'ちつ', 'だいべん', 'しゃせい', 'げり', 'ふぐり',
  'おなに',
];

/** 単語として切り出したときだけ弾く、短くて紛れやすい言葉。 */
const BAD_WORD = [
  'ass', 'sex', 'cum', 'tit', 'tits', 'fap', 'ero', 'pee', 'cock', 'cocks',
  'anal', 'anus', 'wiener', 'willy',
];

/** 書き方の違いを消す。 */
function squash(raw: string): string[] {
  let s = (raw || '').normalize('NFKC').toLowerCase();
  // カタカナをひらがなに
  s = s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // 数字や記号で字をごまかす書き方を戻す
  const LEET: Record<string, string> = {
    '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b',
    '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't',
  };
  s = s.replace(/[01345678@$!|+]/g, c => LEET[c] || c);
  // 空白・記号をすべて落とす（間に点を打ってごまかす書き方を潰す）。
  // \p{..} は古い出力設定だと使えないので、残す文字を並べて書く
  const KEEP = /[0-9a-z\u3041-\u3096\u30a1-\u30fa\u30fc\u3005\u4e00-\u9fff]/;
  const plain = s.split('').filter(c => KEEP.test(c)).join('');
  // 「っ」「ー」を落とし、同じ字の繰り返しを1つにしたもの
  const tight = plain
    .replace(/[っー〜]/g, '')
    .replace(/(.)\1+/g, '$1');
  return plain === tight ? [plain] : [plain, tight];
}

/** 単語に切り出す（英字のまとまりだけを見る）。 */
function words(raw: string): string[] {
  const s = (raw || '').normalize('NFKC').toLowerCase();
  return s.split(/[^a-z]+/).filter(Boolean);
}

/** 使えない名前なら true。 */
export function isBadName(raw: string): boolean {
  if (!raw) return false;
  const forms = squash(raw).map(f => FINE.reduce((t, w) => t.split(w).join(' '), f));
  for (const f of forms) {
    for (const bad of [...BAD, ...BAD_MORE, ...BAD_ABUSE]) {
      const b = bad.replace(/\s/g, '');
      if (b && f.includes(b)) return true;
    }
  }
  for (const f of forms) {
    if (BAD_WHOLE.includes(f)) return true;
  }
  const ws = words(raw);
  for (const w of ws) if (BAD_WORD.includes(w)) return true;
  return false;
}

/** 入力を確かめる。問題なければ null、だめなら画面に出す文を返す。 */
export function nameError(raw: string): string | null {
  const name = (raw || '').trim();
  if (!name) return null;                       // 空のときは既定の名前が入る
  if (isBadName(name)) return 'その名前は使えません。別の名前にしてください。';
  return null;
}

/**
 * 表示するときに通す。すでに保存されている名前にも効かせるため、
 * 画面に名前を出すところは必ずこれを通すこと。
 */
export function safeName(raw: string, fallback = 'プレイヤー'): string {
  const name = (raw || '').trim();
  if (!name) return fallback;
  return isBadName(name) ? fallback : name;
}
