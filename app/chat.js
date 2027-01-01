// Chats, orders and staff. One process, one SQLite file.
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto"; import { DatabaseSync } from "node:sqlite"; import { SHOP } from "./shop.js"; import { reply, slotName } from "./talk.js";
export class Problem extends Error { constructor(status, t) { super(t); this.status = status; } } const digest = (t) => createHash("sha256").update(String(t ?? "")).digest("hex"), token = () => randomBytes(32).toString("base64url"), scramble = (t, salt = randomBytes(16)) => `${salt.toString("hex")}$${scryptSync(t, salt, 32).toString("hex")}`, same = (t, kept) => { const [salt, v] = kept.split("$"); return timingSafeEqual(scryptSync(t, Buffer.from(salt, "hex"), 32), Buffer.from(v, "hex")); };
export class Chat {
  constructor(path = ":memory:", { now = () => Math.floor(Date.now() / 1000), keepDays = 60 } = {}) {
    this.now = now; this.keepDays = keepDays; this.wrong = {}; this.fresh = []; this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, ends INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, state TEXT NOT NULL DEFAULT 'null', mode TEXT NOT NULL DEFAULT 'bot', misses INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, moved INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER NOT NULL REFERENCES chats ON DELETE CASCADE, who TEXT NOT NULL, text TEXT NOT NULL, choices TEXT NOT NULL DEFAULT '[]', key TEXT, at INTEGER NOT NULL, UNIQUE (chat, key));
      CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, chat INTEGER REFERENCES chats ON DELETE SET NULL, items TEXT NOT NULL, area TEXT NOT NULL, address TEXT NOT NULL, day TEXT NOT NULL, part TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'placed', made INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS by_slot ON orders (day, part, status);`);
  }
  run(q, ...v) { return this.db.prepare(q).run(...v); } get(q, ...v) { return this.db.prepare(q).get(...v); } all(q, ...v) { return this.db.prepare(q).all(...v); }
  whole(f) { this.db.exec("BEGIN IMMEDIATE"); try { const r = f(); this.db.exec("COMMIT"); return r; } catch (e) { this.db.exec("ROLLBACK"); throw e; } }
  // --- time and places
  local() { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: SHOP.zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" }).formatToParts(this.now() * 1000).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour }; }
  slots() { const { day, hour } = this.local(), out = []; for (let n = 0; n <= SHOP.ahead; n++) { const d = new Date(Date.parse(day) + n * 864e5), t = d.toISOString().slice(0, 10); if (!SHOP.days.includes(d.getUTCDay())) continue; for (const [part, v] of Object.entries(SHOP.parts)) if (n > 0 || hour < v.close) out.push({ day: t, part, free: Math.max(0, SHOP.places - this.get("SELECT COUNT(*) n FROM orders WHERE day = ? AND part = ? AND status <> 'cancelled'", t, part).n) }); } return out; }
  open() { const { day, hour } = this.local(); return SHOP.days.includes(new Date(`${day}T12:00Z`).getUTCDay()) && hour >= SHOP.office[0] && hour < SHOP.office[1]; }
  order(r) { return r && { ...r, items: JSON.parse(r.items) }; }
  world(chat) {
    const { day } = this.local(), mine = () => this.all("SELECT * FROM orders WHERE chat = ? ORDER BY id DESC LIMIT 10", chat.id).map((o) => this.order(o));
    return { today: day, officeOpen: this.open(), slots: () => this.slots(), mine, place: (d) => { if (!this.slots().some((s) => s.day === d.day && s.part === d.part && s.free > 0)) return null; const total = Object.entries(d.items).reduce((s, [k, n]) => s + SHOP.products[k].price * n, 0) + SHOP.areas[d.area].fee; let code; do { const L = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", c = () => L[randomInt(L.length)]; code = `${c()}${c()}${c()}-${c()}${c()}${c()}`; } while (this.get("SELECT 1 FROM orders WHERE code = ?", code)); this.run("INSERT INTO orders (code, chat, items, area, address, day, part, name, phone, total, made) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", code, chat.id, JSON.stringify(d.items), d.area, d.address, d.day, d.part, d.name, d.phone, total, this.now()); return { code, total }; },
      cancel: (code) => { const o = this.get("SELECT * FROM orders WHERE code = ? AND chat = ? AND status = 'placed'", code, chat.id); if (!o || !this.before(o)) return false; this.run("UPDATE orders SET status = 'cancelled' WHERE id = ?", o.id); return true; },
      find: (code, phone) => { const c = this.get("SELECT misses FROM chats WHERE id = ?", chat.id).misses; if (c >= 8) return null; const o = this.get("SELECT code, day, part, status FROM orders WHERE code = ? AND phone = ?", code, phone); if (!o) this.run("UPDATE chats SET misses = misses + 1 WHERE id = ?", chat.id); return o ?? null; } };
  }
  before(o) { const { day, hour } = this.local(); return o.day > day || (o.day === day && hour < SHOP.parts[o.part].close); }
  // --- the customer
  chat(t) { return t ? this.get("SELECT * FROM chats WHERE token = ?", digest(t)) : undefined; }
  begin() { const now = this.now(); this.fresh = this.fresh.filter((t) => t > now - 60); if (this.fresh.length >= 120) throw new Problem(429, "Many people are writing now. Please try again in a minute"); this.fresh.push(now); const t = token(); this.run("INSERT INTO chats (token, made, moved) VALUES (?, ?, ?)", digest(t), now, now); return t; }
  add(chat, who, text, choices = [], key = null) { this.run("INSERT INTO messages (chat, who, text, choices, key, at) VALUES (?, ?, ?, ?, ?, ?)", chat, who, text, JSON.stringify(choices), key, this.now()); }
  since(chat, after = 0) { return { mode: this.get("SELECT mode FROM chats WHERE id = ?", chat).mode, messages: this.all("SELECT id, who, text, choices, at FROM messages WHERE chat = ? AND id > ? ORDER BY id LIMIT 500", chat, after).map((m) => ({ ...m, choices: JSON.parse(m.choices) })) }; }
  say(t, text, key) {
    return this.whole(() => {
      const c = this.chat(t); if (!c) throw new Problem(401, "This chat is gone. Please begin again"); if (this.get("SELECT 1 FROM messages WHERE chat = ? AND key = ?", c.id, key)) return; // the same message, sent again after a lost answer
      if (this.get("SELECT COUNT(*) n FROM messages WHERE chat = ? AND who = 'customer' AND at > ?", c.id, this.now() - 60).n >= 30) throw new Problem(429, "That was fast. Please wait a minute"); this.add(c.id, "customer", text, [], key); this.run("UPDATE chats SET moved = ? WHERE id = ?", this.now(), c.id);
      if (c.mode !== "bot") { if (/^back to the assistant$/i.test(text.trim())) { this.run("UPDATE chats SET mode = 'bot' WHERE id = ?", c.id); const r = reply(JSON.parse(c.state), "help", this.world(c)); this.add(c.id, "bot", "The assistant is back.", []); this.keep(c.id, r); } return; }
      this.keep(c.id, reply(JSON.parse(c.state), text, this.world(c)));
    });
  }
  keep(id, r) { r.say.forEach((t, i) => this.add(id, "bot", t, i === r.say.length - 1 ? r.choices : [])); this.run("UPDATE chats SET state = ?, mode = COALESCE(?, mode) WHERE id = ?", JSON.stringify(r.state), r.mode ?? null, id); }
  forget(t) { this.run("DELETE FROM chats WHERE token = ?", digest(t)); }
  tidy() { this.run("DELETE FROM chats WHERE moved < ?", this.now() - this.keepDays * 86400); this.run("DELETE FROM sessions WHERE ends < ?", this.now()); }
  // --- the staff
  setPassword(p) { if (p.length < 10) throw new Error("Use a password of 10 characters or more"); this.run("INSERT INTO settings VALUES ('password', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value", scramble(p)); this.run("DELETE FROM sessions"); }
  signIn(p) { const now = this.now(), w = this.wrong; if (w.count >= 8 && w.until > now) throw new Problem(429, "Too many wrong tries. Wait 5 minutes"); const kept = this.get("SELECT value FROM settings WHERE name = 'password'")?.value; if (!kept || !same(p, kept)) { this.wrong = { count: (w.until > now ? w.count : 0) + 1, until: now + 300 }; throw new Problem(401, "The password is wrong"); } this.wrong = {}; const t = token(); this.run("INSERT INTO sessions VALUES (?, ?)", digest(t), now + 14 * 3600); return t; }
  staff(t) { if (!this.get("SELECT 1 FROM sessions WHERE token = ? AND ends > ?", digest(t), this.now())) throw new Problem(401, "Please sign in"); } signOut(t) { this.run("DELETE FROM sessions WHERE token = ?", digest(t)); }
  board(day) { const today = this.local().day; day ??= today; return { today, day, places: SHOP.places, chats: this.all("SELECT c.id, c.mode, c.moved, (SELECT name FROM orders WHERE chat = c.id ORDER BY id DESC LIMIT 1) name, (SELECT text FROM messages WHERE chat = c.id AND who <> 'bot' ORDER BY id DESC LIMIT 1) last, (SELECT who FROM messages WHERE chat = c.id ORDER BY id DESC LIMIT 1) who FROM chats c WHERE EXISTS (SELECT 1 FROM messages WHERE chat = c.id) ORDER BY mode = 'waiting' DESC, moved DESC LIMIT 60"), orders: this.all("SELECT * FROM orders WHERE day = ? ORDER BY part DESC, area, id", day).map((o) => this.order(o)) }; }
  known(id) { const c = this.get("SELECT * FROM chats WHERE id = ?", id); if (!c) throw new Problem(404, "This chat was deleted"); return c; }
  answer(id, text) { this.whole(() => { this.known(id); this.add(id, "staff", text); this.run("UPDATE chats SET mode = 'person', moved = ? WHERE id = ?", this.now(), id); }); }
  giveBack(id) { this.whole(() => { if (this.known(id).mode === "bot") return; this.add(id, "bot", "The assistant is back. How can I help?", ["Make an order", "Prices", "Where is my order?", "Talk to a person"]); this.run("UPDATE chats SET mode = 'bot', state = 'null' WHERE id = ?", id); }); }
  change(id, status, why = "") { this.whole(() => { const o = this.get("SELECT * FROM orders WHERE id = ?", id); if (!o) throw new Problem(404, "There is no such order"); if (o.status !== "placed") throw new Problem(409, "This order changed in the meantime"); this.run("UPDATE orders SET status = ? WHERE id = ?", status, id); if (o.chat) this.add(o.chat, "staff", status === "delivered" ? `Order ${o.code} was delivered. Thank you.` : `We had to cancel order ${o.code} for ${slotName(o, this.local().day).replace(/^To/, "to")}: ${why}`); }); }
}
