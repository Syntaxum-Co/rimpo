"""A pretend homeserver with one account and a few rooms, to photograph the apps on systems where
Synapse does not install. It checks nothing and listens on this machine only."""
import json, re, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit, parse_qs

ME, S = "@ana:127.0.0.1", "127.0.0.1"
NOW = int(time.time() * 1000)
NAMES = {ME: "Ana Souza", f"@bruno:{S}": "Bruno Lima", f"@clara:{S}": "Clara Nunes", f"@davi:{S}": "Davi Rocha"}
B, C, D = [u for u in NAMES if u != ME]
serial = 0

def event(room, sender, kind, content, minutes=0, key=None):
    global serial
    serial += 1
    e = {"event_id": f"${serial:043d}", "room_id": room, "sender": sender, "type": kind, "content": content,
         "origin_server_ts": NOW - minutes * 60000, "unsigned": {"age": minutes * 60000}}
    if key is not None: e["state_key"] = key
    return e

def room(n, name, people, messages, direct=False, unread=0, highlight=0):
    r = f"!{n}:{S}"
    state = [event(r, ME, "m.room.create", {"creator": ME, "room_version": "10"}, 3000, ""),
             event(r, ME, "m.room.power_levels", {"users": {ME: 100}, "events_default": 0}, 2999, ""),
             event(r, ME, "m.room.join_rules", {"join_rule": "invite"}, 2999, ""),
             event(r, ME, "m.room.history_visibility", {"history_visibility": "shared"}, 2999, "")]
    if not direct: state.append(event(r, ME, "m.room.name", {"name": name}, 2998, ""))
    state += [event(r, p, "m.room.member", {"membership": "join", "displayname": NAMES[p]}, 2990, p) for p in [ME, *people]]
    line = [event(r, who, "m.room.message", {"msgtype": "m.text", "body": text}, ago) for who, text, ago in messages]
    return r, {"state": {"events": state}, "timeline": {"events": line, "limited": False, "prev_batch": "start"},
               "ephemeral": {"events": []}, "account_data": {"events": []},
               "summary": {"m.joined_member_count": len(people) + 1, "m.invited_member_count": 0,
                           **({"m.heroes": people} if direct else {})},
               "unread_notifications": {"notification_count": unread, "highlight_count": highlight}}

ROOMS = dict([
    room("produto", "Produto", [B, C, D], [
        (B, "Bom dia! O relatório de dezembro está pronto.", 42), (B, "Deixei os números em https://example.org/relatorio", 41),
        (C, "Ficou ótimo. Só senti falta da comparação com novembro.", 30), (ME, "Coloco hoje à tarde.", 24),
        (D, "A reunião com o cliente mudou para as 15h.", 12), (C, "Consigo participar.", 9), (ME, "Eu também. Levo o roteiro.", 5)]),
    room("design", "Design", [C, D], [(C, "Novas telas da agenda no ar.", 70)], unread=2),
    room("financeiro", "Financeiro", [B], [(B, "Ana, você aprova o orçamento?", 55)], unread=1, highlight=1),
    room("atendimento", "Atendimento", [D], [(D, "Fila zerada.", 200)]),
    room("bruno", None, [B], [(B, "Almoço às 12h30?", 15)], direct=True),
])

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *_): pass
    def answer(self, body, code=200):
        data = json.dumps(body).encode()
        self.send_response(code)
        for k, v in {"Content-Type": "application/json", "Content-Length": len(data), "Access-Control-Allow-Origin": "*",
                     "Access-Control-Allow-Headers": "*, Authorization, Content-Type", "Access-Control-Allow-Methods": "*, GET, PUT, POST, DELETE",
                     "Access-Control-Allow-Private-Network": "true"}.items(): self.send_header(k, str(v))
        self.end_headers(); self.wfile.write(data)
    def do_OPTIONS(self): self.answer({})
    def go(self):
        n = int(self.headers.get("Content-Length") or 0); raw = self.rfile.read(n)
        try: body = json.loads(raw or b"{}")
        except ValueError: body = {}
        url = urlsplit(self.path); q = parse_qs(url.query); p = re.sub(r"^/_matrix/client/(v3|r0|v1|unstable)?/?", "", unquote(url.path))
        if p.endswith("versions"): return self.answer({"versions": ["r0.6.1", "v1.1", "v1.5", "v1.11", "v1.12"], "unstable_features": {}})
        if p == "login": return self.answer({"flows": [{"type": "m.login.password"}]} if self.command == "GET" else
            {"user_id": ME, "access_token": "photo", "device_id": "PHOTO", "home_server": S})
        if p == "account/whoami": return self.answer({"user_id": ME, "device_id": "PHOTO"})
        if p == "sync":
            if "since" in q:
                time.sleep(min(int(q.get("timeout", ["0"])[0]), 20000) / 1000)
                return self.answer({"next_batch": "s2", "device_one_time_keys_count": {"signed_curve25519": 50}})
            return self.answer({"next_batch": "s1", "rooms": {"join": ROOMS, "invite": {}, "leave": {}}, "presence": {"events": []},
                "to_device": {"events": []}, "device_one_time_keys_count": {"signed_curve25519": 50},
                "account_data": {"events": [{"type": "m.direct", "content": {B: [f"!bruno:{S}"]}},
                    {"type": "m.push_rules", "content": {"global": {k: [] for k in ("override", "content", "room", "sender", "underride")}}}]}})
        if p.startswith("user/") and "/filter" in p: return self.answer({"filter_id": "1"})
        if p == "keys/upload": return self.answer({"one_time_key_counts": {"signed_curve25519": 50}})
        if p == "keys/query": return self.answer({"device_keys": {}, "failures": {}})
        if p.startswith("pushrules"): return self.answer({"global": {k: [] for k in ("override", "content", "room", "sender", "underride")}})
        if p.startswith("profile/"):
            who = p.split("/")[1]; return self.answer({"displayname": NAMES.get(who, who)})
        if p == "devices": return self.answer({"devices": [{"device_id": "PHOTO", "display_name": "Rimpo"}]})
        if p == "capabilities": return self.answer({"capabilities": {}})
        if m := re.fullmatch(r"rooms/([^/]+)/messages", p): return self.answer({"chunk": [], "start": "start"})
        if m := re.fullmatch(r"rooms/([^/]+)/(members|state)", p):
            events = ROOMS[m[1]]["state"]["events"]
            return self.answer({"chunk": [e for e in events if e["type"] == "m.room.member"]} if m[2] == "members" else events)
        if self.command in ("PUT", "POST") and not p.startswith(("room_keys", "search")): return self.answer({"event_id": "$sent"} if "/send/" in p else {})
        return self.answer({"errcode": "M_NOT_FOUND", "error": "Nothing here"}, 404)
    do_GET = do_POST = do_PUT = do_DELETE = go

ThreadingHTTPServer(("127.0.0.1", 8008), Handler).serve_forever()
