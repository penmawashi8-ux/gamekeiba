"""FastAPI WebSocket サーバー"""

import asyncio
import datetime
import hmac
import json
import logging
import os
import time
import uuid
from typing import Dict, List, Tuple

from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from game_engine import GameEngine
from user_manager import public_id
from ng_name import safe_name

logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="競馬ゲーム API")

ALLOWED_ORIGINS = os.environ.get("ALLOWED_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Connection manager ────────────────────────────────────────────────

class ConnManager:
    """同じ人が2つの画面を開いたり、電波が切れて入り直した直後に古い接続が
    残っていたりするので、1人につき複数の接続を持つ。

    以前は1人1本で、古い接続が後から閉じたときに新しい接続まで名簿から消え、
    画面は「接続中」のままレースが届かなくなっていた。
    """
    MAX_PER_USER = 4

    def __init__(self):
        self._conns: Dict[str, List[WebSocket]] = {}

    async def _send_all(self, targets: List[Tuple[str, WebSocket]], data: str):
        for uid, ws in targets:
            try:
                await ws.send_text(data)
            except Exception:
                self.remove(uid, ws)

    async def send(self, user_id: str, msg: dict):
        await self._send_all([(user_id, ws) for ws in self._conns.get(user_id, [])],
                             json.dumps(msg, ensure_ascii=False))

    async def broadcast(self, msg: dict):
        await self._send_all([(uid, ws) for uid, l in self._conns.items() for ws in l],
                             json.dumps(msg, ensure_ascii=False))

    async def close_all(self, msg: dict | None = None):
        for uid, l in list(self._conns.items()):
            for ws in list(l):
                try:
                    if msg:
                        await ws.send_text(json.dumps(msg, ensure_ascii=False))
                    await ws.close(code=1001)
                except Exception:
                    pass
                self.remove(uid, ws)

    def add(self, user_id: str, ws: WebSocket):
        l = self._conns.setdefault(user_id, [])
        l.append(ws)
        # 開きすぎたときは古いものから配信を止める（無料枠の転送量を守る）
        del l[:-self.MAX_PER_USER]

    def remove(self, user_id: str, ws: WebSocket):
        l = self._conns.get(user_id)
        if not l:
            return
        if ws in l:
            l.remove(ws)
        if not l:
            self._conns.pop(user_id, None)

    @property
    def user_ids(self) -> list:
        return list(self._conns)

    @property
    def count(self) -> int:
        return len(self._conns)


manager = ConnManager()
engine: GameEngine = None   # type: ignore[assignment]

MAX_RUNTIME_HOURS     = float(os.environ.get("MAX_RUNTIME_HOURS",     "0"))
IDLE_SHUTDOWN_MINUTES = float(os.environ.get("IDLE_SHUTDOWN_MINUTES", "0"))

# 休止のしかた。
#   0 (既定, Render): プロセスは生かしたままレースだけ止める「休止モード」。
#   1 (Railway など): 従来どおり os._exit(0) でプロセスごと終了する。
# Render はプロセスが終了すると "Application exited early" の障害アラートを送り、
# インスタンスを自動再起動する。起動直後にまた終了すると再起動ループになるため、
# Render では終了させないのが正しい。無課金プランは無通信15分で自動スリープする
# ので、休止モードでもインスタンス時間は消費しない。
EXIT_ON_SHUTDOWN = os.environ.get("EXIT_ON_SHUTDOWN", "0") == "1"

# JST夜間停止（例: 1〜8時）。0にすると無効。
# 既定は無効。Railway では停止＝課金停止だったが、Render の無課金プランは
# 無通信15分で自動スリープするため、夜間に止めても何も節約できない。
# 一方で「おやすみ中」画面の時間帯 (01:00-08:00 JST) は米国太平洋時間の
# 09:00-16:00 にあたり、AdSense の審査担当者にゲームが動かない状態を
# 見せることになるので、24時間動かしておく。
_JST = datetime.timezone(datetime.timedelta(hours=9))
NIGHT_START_JST = int(os.environ.get("NIGHT_START_JST", "0"))
NIGHT_END_JST   = int(os.environ.get("NIGHT_END_JST",   "8"))


def _is_night_jst() -> bool:
    hour = datetime.datetime.now(_JST).hour
    return NIGHT_START_JST > 0 and NIGHT_START_JST <= hour < NIGHT_END_JST


_idle_since: float | None = None
_had_users  = False
# 休止中はその理由が入る（"night" / "idle" / "max_runtime"）。None なら稼働中
_dormant_reason: str | None = None


def _set_dormant(reason: str):
    """レースを止めて休止する。EXIT_ON_SHUTDOWN=1 のときだけプロセスを終了する。"""
    global _dormant_reason
    if EXIT_ON_SHUTDOWN:
        logger.info("シャットダウンします (%s)", reason)
        os._exit(0)
    if _dormant_reason:
        return
    _dormant_reason = reason
    if engine:
        engine.set_paused(True)
    logger.info("休止モードに入りました (%s)", reason)


def _wake():
    global _dormant_reason
    if not _dormant_reason:
        return
    logger.info("休止モードを解除しました (%s から復帰)", _dormant_reason)
    _dormant_reason = None
    if engine:
        engine.set_paused(False)


def _on_user_connect():
    global _idle_since, _had_users
    _had_users = True
    _idle_since = None
    # 誰もいない間レースは止まっている。最初の1人が来たらすぐ始める。
    if engine:
        engine.notify_user_joined()


def _on_user_disconnect():
    global _idle_since
    if manager.count == 0 and _had_users:
        _idle_since = time.monotonic()


async def _auto_shutdown():
    if MAX_RUNTIME_HOURS <= 0:
        return
    await asyncio.sleep(MAX_RUNTIME_HOURS * 3600)
    _set_dormant("max_runtime")


async def _night_watcher():
    if NIGHT_START_JST <= 0:
        return
    while True:
        await asyncio.sleep(60)
        if _is_night_jst():
            if _dormant_reason != "night":
                _set_dormant("night")
                # 接続中のクライアントを切る（フロントは未接続なら「おやすみ中」を出す）
                await manager.close_all({"type": "night"})
        elif _dormant_reason == "night":
            _wake()


async def _idle_shutdown_watcher():
    if IDLE_SHUTDOWN_MINUTES <= 0:
        return
    while True:
        await asyncio.sleep(30)
        if _idle_since is not None and _dormant_reason is None:
            elapsed_min = (time.monotonic() - _idle_since) / 60
            if elapsed_min >= IDLE_SHUTDOWN_MINUTES:
                _set_dormant("idle")


@app.on_event("startup")
async def startup():
    global engine
    # 接続者がいない間はレースを回さない。起動直後も誰もいないので待機から始まる。
    engine = GameEngine(manager.broadcast, manager.send, has_users=lambda: manager.count > 0,
                        online_user_ids=lambda: manager.user_ids)
    if _is_night_jst():
        # 夜間に起動した場合は休止状態で待機する（従来はここでプロセスを終了していた）
        _set_dormant("night")
    asyncio.create_task(engine.run())
    asyncio.create_task(_auto_shutdown())
    asyncio.create_task(_idle_shutdown_watcher())
    asyncio.create_task(_night_watcher())
    logger.info("Game engine started")


@app.on_event("shutdown")
async def shutdown():
    # Render は再デプロイ時に旧プロセスへ SIGTERM を送る。レース途中なら
    # 買った馬券が払い戻されないまま消えるので、止まる前に返金しておく。
    if engine:
        engine.refund_unsettled_bets()
        # 残高の変更はメモリに溜めてまとめて書いているので、
        # 止まる前に必ず書き出す。これを忘れると最後の数十分が消える。
        try:
            written = engine.users.flush()
            logger.info("終了前に %d 件を書き出しました", written)
        except Exception:
            logger.exception("終了前の書き出しに失敗しました")


@app.get("/health")
def health():
    # db は Neon のコンピュートがスリープできているかの確認用。
    # 誰も遊んでいないのに open が true のままなら、接続が居座っていて
    # 無料枠のCU時間を無駄に使っていることになる。
    # online / phase は、誰も遊んでいないのにレースが回り続けていないかの確認用。
    # db は Neon のコンピュートがスリープできているかの確認用。
    # 誰も遊んでいないのに open が true のままなら、接続が居座っていて
    # 無料枠のCU時間を無駄に使っていることになる。
    return {"status": "ok", "dormant": _dormant_reason,
            "online": manager.count,
            "phase": engine.phase if engine else None,
            "maintenance": engine.maintenance_msg() if engine else None,
            "db": engine.users.connection_state() if engine else None}


# ── メンテナンス（管理用） ─────────────────────────────────────────────
#
# デプロイ前に呼ぶと、指定時刻以降の最初のレースの切れ目で止まる（賭けたまま
# 中断される人が出ない）。止まったらデプロイすれば、新しいプロセスは通常どおり始まる。
#
#   curl -X POST -H "X-Admin-Token: $ADMIN_TOKEN" "https://<backend>/admin/maintenance?minutes=5"
#   curl -X DELETE -H "X-Admin-Token: $ADMIN_TOKEN" "https://<backend>/admin/maintenance"   # 取り消し
#
# ADMIN_TOKEN が未設定なら使えない。
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "")


def _check_admin(token: str | None):
    if not ADMIN_TOKEN or not token or not hmac.compare_digest(token, ADMIN_TOKEN):
        raise HTTPException(status_code=403, detail="forbidden")


@app.post("/admin/maintenance")
async def start_maintenance(minutes: float = 5, x_admin_token: str | None = Header(default=None)):
    _check_admin(x_admin_token)
    if not 0 <= minutes <= 24 * 60:
        raise HTTPException(status_code=400, detail="minutes は 0〜1440")
    await engine.schedule_maintenance(time.time() + minutes * 60)
    logger.info("メンテナンスを予約しました（%s分後）", minutes)
    return engine.maintenance_msg()


@app.delete("/admin/maintenance")
async def stop_maintenance(x_admin_token: str | None = Header(default=None)):
    _check_admin(x_admin_token)
    await engine.cancel_maintenance()
    logger.info("メンテナンスを取り消しました")
    return engine.maintenance_msg()


# ── WebSocket endpoint ────────────────────────────────────────────────

@app.websocket("/ws")
async def ws_endpoint(websocket: WebSocket):
    await websocket.accept()
    user_id: str = ""

    if _is_night_jst():
        # 夜間は接続を受けない。フロントは未接続なら「おやすみ中」画面を出す
        await websocket.send_text(json.dumps({"type": "night"}, ensure_ascii=False))
        await websocket.close(code=1001)
        return

    # アイドル休止中に誰か来たら再開する
    if _dormant_reason in ("idle", "max_runtime"):
        _wake()

    try:
        raw = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
        msg = json.loads(raw)

        if msg.get("type") != "join":
            await websocket.close(code=1003)
            return

        # 下ネタの名前は順位表にも出るので、受け取った時点で差し替える。
        # WebSocket に直接つながれると画面側の検査は効かない
        name       = safe_name(str(msg.get("name", "名無し"))[:20].strip(), "名無し")
        session_id = str(msg.get("session_id", ""))[:36]
        user_id    = session_id if session_id else str(uuid.uuid4())

        manager.add(user_id, websocket)
        _on_user_connect()
        user = engine.users.get_or_create_user(user_id, name)

        await websocket.send_text(json.dumps({
            "type":         "joined",
            "user_id":      user_id,
            "display_name": name,
            "public_id":    public_id(user_id),
            "balance":      user["balance"],
            "online":       manager.count,
        }, ensure_ascii=False))

        await websocket.send_text(json.dumps(engine.get_snapshot(), ensure_ascii=False))
        if engine.maintenance_at:
            await websocket.send_text(json.dumps(engine.maintenance_msg(), ensure_ascii=False))
        await _broadcast_online()

        while True:
            raw = await websocket.receive_text()
            await _handle_msg(websocket, user_id, name, json.loads(raw))

    except WebSocketDisconnect:
        pass
    except asyncio.TimeoutError:
        await websocket.close(code=1000)
    except Exception:
        logger.exception("WebSocket error (user_id=%s)", user_id)
    finally:
        if user_id:
            manager.remove(user_id, websocket)
            _on_user_disconnect()
            await _broadcast_online()


async def _broadcast_online():
    """接続人数とオンラインランキングを全員に送る（入退室のたびに顔ぶれが変わるため）"""
    await manager.broadcast({
        "type":               "online_update",
        "online":             manager.count,
        "online_leaderboard": engine.online_ranking(),
    })


async def _handle_msg(ws: WebSocket, user_id: str, display_name: str, msg: dict):
    t = msg.get("type")

    if t == "bet":
        bet_type = msg.get("bet_type", "win")
        if bet_type not in ("win", "show"):
            await ws.send_text(json.dumps(
                {"type": "bet_result", "ok": False, "error": "無効な馬券種別"},
                ensure_ascii=False
            ))
            return
        try:
            horse  = int(msg["horse"])
            amount = int(msg["amount"])
        except (KeyError, ValueError, TypeError):
            await ws.send_text(json.dumps(
                {"type": "bet_result", "ok": False, "error": "無効な値"},
                ensure_ascii=False
            ))
            return
        result = await engine.handle_bet(user_id, display_name, bet_type, horse, amount)
        await ws.send_text(json.dumps({"type": "bet_result", **result}, ensure_ascii=False))

    elif t == "get_bets":
        bets = engine.betting.get_bets_by_user(user_id)
        await ws.send_text(json.dumps({
            "type": "my_bets",
            "bets": [{"bet_type": b.bet_type, "horse": b.horse, "amount": b.amount}
                     for b in bets],
        }, ensure_ascii=False))

    elif t == "restore_request":
        if engine.phase == "betting" and engine.betting.get_bets_by_user(user_id):
            await ws.send_text(json.dumps(
                {"type": "restore_denied", "error": "馬券購入中はリセットできません"},
                ensure_ascii=False
            ))
            return
        balance = engine.users.restore_user(user_id)
        if balance is not None:
            await ws.send_text(json.dumps({"type": "restored", "balance": balance}, ensure_ascii=False))

    elif t == "ping":
        await ws.send_text(json.dumps({"type": "pong"}, ensure_ascii=False))
