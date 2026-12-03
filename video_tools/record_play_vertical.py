#!/usr/bin/env python3
"""競馬ゲームを自動プレイし、Playwrightで録画 + イベントログを記録する"""
import asyncio
import datetime
import json
import re
import os
import shutil
import time

import websockets
from playwright.async_api import async_playwright

WS_URL = "ws://localhost:8000/ws"
APP_URL = "http://localhost:3000"
CHROME = os.environ.get("CHROME_PATH") or None  # 未指定ならPlaywright標準のChromium
OUT = os.environ.get("VIDEO_OUT", "/home/user/video_work")
PLAYER_NAME = "クロードAI"

events = []
state = {"phase": None, "countdown": None, "horses": [], "win_odds": {}, "show_odds": {}}


def log(kind, payload=None):
    events.append({"t": time.time(), "kind": kind, "data": payload})
    print(f"[{time.strftime('%H:%M:%S')}] {kind}")


def parse_positions(msg):
    """race_update を {馬番: {progress, finished, rank}} にする。

    今のバックエンドは転送量削減のため p[i] = [進捗, 着順(未確定は0)] の配列（並びは horses と同じ）
    で送ってくる。古い positions 形式にも対応しておく。
    """
    if "p" not in msg:
        return msg["positions"]
    return {str(h["number"]): {"progress": prog, "finished": rank > 0, "rank": rank or None}
            for h, (prog, rank) in zip(state["horses"], msg["p"])}


async def spy_task():
    ws = None
    for attempt in range(15):  # バックエンド起動直後でも接続できるようリトライ
        try:
            ws = await websockets.connect(WS_URL)
            break
        except OSError:
            await asyncio.sleep(1)
    if ws is None:
        raise RuntimeError("バックエンド(ws://localhost:8000)に接続できません")
    async with ws:
        await ws.send(json.dumps({"type": "join", "name": "ギャラリー", "session_id": "spy-00000000"}))
        async for raw in ws:
            msg = json.loads(raw)
            mt = msg.get("type")
            if mt == "game_state":
                # 投票受付中の毎秒更新は phase/countdown だけの軽いメッセージ。
                # 無いフィールドは前回値のまま残す（フロントと同じ扱い）
                state.update({k: msg[k] for k in ("phase", "countdown", "horses", "win_odds", "show_odds")
                              if k in msg})
                if msg.get("horses") and not any(e["kind"] == "horses" for e in events):
                    log("horses", msg["horses"])
                events.append({"t": time.time(), "kind": "tick",
                               "data": {"phase": state["phase"], "countdown": state["countdown"]}})
            elif mt == "odds_update":
                state.update(win_odds=msg["win_odds"], show_odds=msg["show_odds"])
                log("odds", {"win": msg["win_odds"], "show": msg["show_odds"]})
            elif mt == "race_update":
                if state["phase"] != "racing":
                    log("race_start")
                state["phase"] = "racing"
                events.append({"t": time.time(), "kind": "race_update", "data": parse_positions(msg)})
            elif mt == "results":
                state["phase"] = "results"
                log("results", {
                    "ranking": msg["ranking"], "horses": msg["horses"],
                    "win_odds": msg["win_odds"], "show_odds": msg["show_odds"],
                    # バックエンドは payouts に user_id（セッションIDそのもの）を
                    # 載せなくなり、public_id に変わった。ボットはサーバー側で
                    # 除外済みなので、ここで絞り込む必要はもう無い。
                    # 以前は user_id を読んでいて KeyError になり、この記録役が
                    # 黙って死んで results が1件も残らなかった。
                    "payouts": msg["payouts"],
                    "leaderboard": msg["leaderboard"],
                })
            elif mt == "results_countdown":
                state.update(phase="results", countdown=msg["countdown"])
                events.append({"t": time.time(), "kind": "tick",
                               "data": {"phase": "results", "countdown": msg["countdown"]}})


async def wait_for(cond, timeout=180):
    t0 = time.time()
    while not cond():
        if time.time() - t0 > timeout:
            raise TimeoutError
        await asyncio.sleep(0.1)


def favorites():
    """単勝オッズの低い順に馬番リストを返す"""
    pairs = [(int(k), v) for k, v in state["win_odds"].items() if v and v > 0]
    pairs.sort(key=lambda kv: kv[1])
    return [k for k, _ in pairs]


def _spy_died(task):
    """記録役が落ちたら知らせる。

    この中の例外は誰も受け取らないので、黙って止まると
    「録画はできたのに results が1件も無い」という形でしか表に出ない。
    実際、バックエンドの項目名が変わったときにそれで1回分を無駄にした。
    """
    if task.cancelled():
        return
    exc = task.exception()
    if exc is not None:
        print(f"!!! 記録役が落ちました: {type(exc).__name__}: {exc}", flush=True)


async def main():
    os.makedirs(OUT, exist_ok=True)
    spy = asyncio.create_task(spy_task())
    spy.add_done_callback(_spy_died)

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        ctx = await browser.new_context(
            viewport={"width": 540, "height": 960},
            record_video_dir=OUT, record_video_size={"width": 540, "height": 960},
            locale="ja-JP", timezone_id="Asia/Tokyo",
        )
        page = await ctx.new_page()
        # 深夜帯(JST 1〜8時)はおやすみ画面になるため、ページの時計をJST正午に固定する
        # (タイマーは動き続けるので、ゲームの進行・アニメーションには影響しない)
        #
        # 日付は「今日」にする。固定日を書いておくと、アプリ側に期限つきの
        # お知らせ(PAUSED_UNTIL の休止中画面など)があるとき、その期限内の日付に
        # なってしまい、ログイン画面の代わりにお知らせが出て録画できなくなる。
        # 実際、1月1日に固定していたため「ただいま休止中です」の画面で止まっていた。
        today = datetime.datetime.now(datetime.timezone.utc).date()
        noon_jst = datetime.datetime(today.year, today.month, today.day, 3, 0, 0)  # UTC 3時 = JST 12時
        await page.clock.set_fixed_time(noon_jst)
        log("video_open")
        await page.goto(APP_URL)
        await page.wait_for_timeout(1500)

        # ログイン
        log("typing_name")
        await page.get_by_placeholder("プレイヤー名").type(PLAYER_NAME, delay=120)
        await page.wait_for_timeout(600)
        await page.get_by_role("button", name="参加する").click()
        log("joined")

        # 馬券受付フェーズ、ボットのオッズ反映を待つ
        await wait_for(lambda: state["phase"] == "betting" and state["horses"])
        await wait_for(lambda: state["countdown"] is not None and state["countdown"] <= 27 and favorites())

        favs = favorites()
        fav1, fav2 = favs[0], favs[1]
        grid = page.locator("div.grid.grid-cols-4 > button")

        # 単勝: 2番人気に5000円
        await grid.nth(fav2 - 1).click()
        await page.wait_for_timeout(800)
        await page.get_by_role("button", name="5k", exact=True).click()
        await page.wait_for_timeout(800)
        await page.get_by_role("button", name="馬券を買う").click()
        log("bet_win", {"horse": fav2, "amount": 5000, "odds": state["win_odds"].get(str(fav2))})
        await page.wait_for_timeout(2500)

        # 複勝: 1番人気に5000円
        await page.get_by_role("button", name="複勝", exact=True).click()
        await page.wait_for_timeout(800)
        await grid.nth(fav1 - 1).click()
        await page.wait_for_timeout(800)
        await page.get_by_role("button", name="馬券を買う").click()
        log("bet_show", {"horse": fav1, "amount": 5000, "odds": state["show_odds"].get(str(fav1))})

        my_session = await page.evaluate("localStorage.getItem('keiba_session_id')")
        log("my_session", my_session)

        # クリックの自動スクロールで下がった画面をトップに戻し、レースが見えるようにする
        await page.wait_for_timeout(1500)
        await page.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})")

        # レース終了 → 結果表示を待つ
        await wait_for(lambda: state["phase"] == "racing", timeout=120)
        await page.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})")
        await wait_for(lambda: state["phase"] == "results", timeout=120)
        await page.wait_for_timeout(2500)
        # 当たれば「払い戻し ¥…」、外れれば「ハズレ...」が出る（CPUの払い戻しは一覧に載らない）
        await page.get_by_text(re.compile("払い戻し|ハズレ")).first.scroll_into_view_if_needed()
        log("scrolled_results")

        # 結果フェーズの終わり際まで映して終了
        await wait_for(lambda: state["phase"] == "results" and state["countdown"] is not None
                       and state["countdown"] <= 3, timeout=60)
        await page.wait_for_timeout(1200)
        log("video_close")
        video = page.video
        await ctx.close()
        path = await video.path()
        shutil.move(path, f"{OUT}/raw_v.webm")
        await browser.close()

    spy.cancel()
    with open(f"{OUT}/events_v.json", "w") as f:
        json.dump(events, f, ensure_ascii=False)
    print("saved", f"{OUT}/raw_v.webm", len(events), "events")


asyncio.run(main())
