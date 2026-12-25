"""手元のサーバーに何人もつないで、いじわるをする。python test_ws.py [ws://127.0.0.1:8000/ws]"""
import asyncio, json, sys, websockets
U = sys.argv[1] if len(sys.argv) > 1 else "ws://127.0.0.1:8000/ws"

async def join(name, sid):
    ws = await websockets.connect(U); await ws.send(json.dumps({"type": "join", "name": name, "session_id": sid})); m = json.loads(await ws.recv()); assert m["type"] == "joined", m; return ws, m

async def drain(ws, sec):
    out = []; end = asyncio.get_event_loop().time() + sec
    while (left := end - asyncio.get_event_loop().time()) > 0:
        try: out.append(json.loads(await asyncio.wait_for(ws.recv(), left)))
        except asyncio.TimeoutError: break
        except websockets.ConnectionClosed: out.append({"type": "CLOSED"}); break
    return out

async def ask(ws, msg, want="bet_result", sec=3):
    await ws.send(msg if isinstance(msg, str) else json.dumps(msg))
    return next((m for m in await drain(ws, sec if want is None else 1.2) if m["type"] in (want, "CLOSED")), None)

async def main():
    ok = lambda c, t, x="": print("○" if c else "×", t, x)
    a1, m = await join("古い接続", "nasty-A"); a2, _ = await join("新しい接続", "nasty-A"); b, mb = await join("相手", "nasty-B")
    ok(m["public_id"] != "nasty-A", "ほかの人に見える番号は合言葉と別")
    await drain(a2, 1.5); await a1.close(); await asyncio.sleep(.5); got = await drain(a2, 5); ok(any(x["type"] != "online_update" for x in got), "古い接続が閉じても、新しいほうに届き続ける", len(got))
    phase = None
    for _ in range(140):
        await b.send('{"type":"ping"}'); ms = await drain(b, 1)
        import urllib.request; phase = json.load(urllib.request.urlopen(U.replace("ws", "http", 1).replace("/ws", "/health")))["phase"]
        if phase == "betting": break
    print("段階", phase); bal = mb["balance"]
    for t, bad in [("マイナス", -500), ("0円", 0), ("持ち金より多い", bal + 1), ("数字でない", "あ"), ("null", None), ("とても大きい", 10**30), ("小数", 150.9), ("100円未満", 99)]:
        r = await ask(b, {"type": "bet", "bet_type": "win", "horse": 1, "amount": bad}); ok(r and not r.get("ok") or t == "小数", "賭け金 " + t, r and (r.get("error") or r.get("balance")))
        if r and r.get("ok"): bal = r["balance"]
    for h in (0, -1, 99, "x"):
        r = await ask(b, {"type": "bet", "bet_type": "win", "horse": h, "amount": 100}); ok(r and not r.get("ok"), f"馬番 {h}", r and r.get("error"))
    r = await ask(b, {"type": "bet", "bet_type": "xx", "horse": 1, "amount": 100}); ok(r and not r["ok"], "無い馬券")
    many = bal // 1000 + 5
    for _ in range(many): await b.send(json.dumps({"type": "bet", "bet_type": "show", "horse": 2, "amount": 1000}))
    rs = [m for m in await drain(b, 3) if m["type"] == "bet_result"]; good = [m for m in rs if m["ok"]]
    ok(len(rs) == many and min([m["balance"] for m in good] or [0]) >= 0 and len(good) == bal // 1000, "連打で持ち金がマイナスにならない", f"{len(good)}/{many} 残り{good[-1]['balance'] if good else '-'}")
    r = await ask(b, {"type": "restore_request"}, "restore_denied"); ok(r, "賭けている間のやり直しは断る")
    for t, raw in [("こわれた文字", "{{{"), ("配列", "[1]"), ("数字", "5")]:
        c, _ = await join("壊す人", "nasty-C"); await c.send(raw); await asyncio.sleep(.3); r = await ask(b, {"type": "get_bets"}, "my_bets"); ok(r and len(r["bets"]) >= len(good), t + "を送られても、ほかの人は無事"); await c.close()
    await b.close(); await asyncio.sleep(1); b, mb = await join("相手", "nasty-B"); r = await ask(b, {"type": "get_bets"}, "my_bets"); ok(r and len(r["bets"]) >= len(good), "切れて入り直しても、買った馬券は残る", len(r["bets"]))
    end = await drain(b, 110); kinds = {}
    for m in end: kinds[m["type"]] = kinds.get(m["type"], 0) + 1
    ok(any("result" in k and k != "bet_result" for k in kinds) , "レースの結果まで届く", kinds)
asyncio.run(main())
