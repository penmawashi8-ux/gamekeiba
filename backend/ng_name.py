"""プレイヤー名に使えない言葉を弾く。

画面側（frontend/lib/ngName.ts）と同じ判定をサーバでも行う。
WebSocket に直接つなげば画面の検査は素通りするため、名前を保存する前に
ここでも必ず見る。言葉の一覧は ngName.ts と同じ内容を保つこと。
"""
import re
import unicodedata

# どこに現れても弾く言葉
BAD = [
    "ちんこ",
    "ちんちん",
    "ちんぽ",
    "ちんぽこ",
    "ちんげ",
    "おちんちん",
    "まんこ",
    "おまんこ",
    "おめこ",
    "まんげ",
    "きんたま",
    "たまきん",
    "おっぱい",
    "ぱいおつ",
    "ぱいずり",
    "ちくび",
    "にゅうりん",
    "せっくす",
    "せくろす",
    "すけべ",
    "すけべえ",
    "へんたい",
    "おなにー",
    "おなほ",
    "せんずり",
    "しこしこ",
    "ふぇら",
    "くんに",
    "なかだし",
    "ぶっかけ",
    "ぜつりん",
    "いんらん",
    "ぺにす",
    "ゔぁぎな",
    "ばぎな",
    "くりとりす",
    "ぼっき",
    "せいえき",
    "どうてい",
    "あへがお",
    "けつあな",
    "でぃるど",
    "ばいぶれーた",
    "でりへる",
    "そーぷらんど",
    "ふうぞく",
    "うんこ",
    "うんち",
    "うんぴ",
    "しょうべん",
    "おしっこ",
    "陰茎",
    "陰部",
    "陰毛",
    "射精",
    "精液",
    "勃起",
    "自慰",
    "性交",
    "性器",
    "睾丸",
    "乳首",
    "乳輪",
    "童貞",
    "変態",
    "痴漢",
    "痴女",
    "売春",
    "援交",
    "大便",
    "小便",
    "脱糞",
    "糞",
    "尿",
    "膣",
    "肛門",
    "chinko",
    "chinchin",
    "chinpo",
    "manko",
    "omanko",
    "omeko",
    "kintama",
    "oppai",
    "paizuri",
    "ecchi",
    "etchi",
    "hentai",
    "sukebe",
    "onani",
    "onanie",
    "senzuri",
    "shikoshiko",
    "fera",
    "nakadashi",
    "bukkake",
    "unko",
    "unchi",
    "shikko",
    "fuck",
    "fuk",
    "fck",
    "shit",
    "bitch",
    "bastard",
    "dick",
    "pussy",
    "cunt",
    "penis",
    "vagina",
    "boob",
    "tits",
    "titty",
    "nipple",
    "rectum",
    "dildo",
    "vibrator",
    "orgasm",
    "ejaculat",
    "masturbat",
    "blowjob",
    "handjob",
    "creampie",
    "cumshot",
    "jizz",
    "porn",
    "xvideos",
    "hardcore",
    "erotic",
    "lewd",
    "horny",
    "whore",
    "slut",
    "prostitut",
    "semen",
    "scrotum",
    "testicle",
    "genital",
    "poop",
    "turd",
    "feces",
    "urine",
    "wank",
    "milf",
]

# 言い換えて通り抜けていたもの
BAD += [
    "あなる",
    "えろい",
    "えろがき",
    "やりちん",
    "やりまん",
    "ちんかす",
    "まんかす",
    "ぱいぱん",
    "ぱいぱい",
    "ぽこちん",
    "んちんち",
    "おちちん",
    "ちんまん",
    "まんちん",
    "きつまん",
    "くそびっち",
    "くそびち",
    "ちゅこちゅこ",
    "金玉",
    "ちん毛",
    "まん毛",
    "ちん子",
    "ちんp",
    "まoこ",
    "ちoこ",
]

# 人を傷つける言葉
BAD += [
    "死ね",
    "氏ね",
    "しねしね",
    "しねよ",
    "しねや",
    "しねかす",
    "しねくそ",
    "殺すぞ",
    "殺すば",
    "殺してやる",
    "ころすぞ",
    "ころしてやる",
    "ぶっころ",
    "ぶころ",
    "ぶっ殺",
    "ぶ殺",
    "くたばれ",
    "自殺しろ",
    "死んでくれ",
    "きちがい",
    "がいじ",
    "nigger",
    "nigga",
]

# 使えない言葉がたまたま入っている、ふつうの言葉。見る前に取りのぞく
FINE = [
    "なるほど",
    "まんげつ",
    "まんげきょう",
    "ちんげんさい",
    "うんちく",
    "死ねない",
    "いきちがい",
    "行きちがい",
    "がいじん",
]

# 名前がそれ「だけ」のときに弾く言葉（「えっちゃん」のような愛称を通すため）
BAD_WHOLE = [
    "しね",
    "aね",
    "ころす",
    "殺す",
    "きえろ",
    "消えろ",
    "kys",
    "ちん",
    "まん",
    "おちん",
    "まんまん",
    "しこ",
    "えろ",
    "えろす",
    "びっち",
    "れいぷ",
    "えっち",
    "えっちい",
    "ちつ",
    "だいべん",
    "しゃせい",
    "げり",
    "ふぐり",
    "おなに",
]

# 単語として切り出したときだけ弾く、ふつうの語に紛れやすい言葉
BAD_WORD = [
    "ass",
    "sex",
    "cum",
    "tit",
    "tits",
    "fap",
    "ero",
    "pee",
    "cock",
    "cocks",
    "anal",
    "anus",
    "wiener",
    "willy",
]

_LEET = {"0": "o", "1": "i", "3": "e", "4": "a", "5": "s",
         "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "i", "+": "t"}


def _squash(raw: str):
    """書き方の違いを消す。"""
    s = unicodedata.normalize("NFKC", raw or "").lower()
    # カタカナをひらがなに
    s = "".join(chr(ord(c) - 0x60) if "\u30a1" <= c <= "\u30f6" else c for c in s)
    s = "".join(_LEET.get(c, c) for c in s)
    plain = "".join(c for c in s if c.isalnum())
    tight = re.sub(r"(.)\1+", r"\1", plain.replace("っ", "").replace("ー", "").replace("〜", ""))
    return [plain] if plain == tight else [plain, tight]


def is_bad_name(raw: str) -> bool:
    if not raw:
        return False
    forms = _squash(raw)
    for w in FINE:
        forms = [f.replace(w, " ") for f in forms]
    for f in forms:
        for b in BAD:
            if b and b in f:
                return True
        if f in BAD_WHOLE:
            return True
    low = unicodedata.normalize("NFKC", raw).lower()
    for w in re.split(r"[^a-z]+", low):
        if w and w in BAD_WORD:
            return True
    return False


def safe_name(raw: str, fallback: str = "プレイヤー") -> str:
    """表示・保存の前に通す。使えない名前なら差し替える。"""
    name = (raw or "").strip()
    if not name:
        return fallback
    return fallback if is_bad_name(name) else name
