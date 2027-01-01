import { createServer } from "node:http"; import { readFile } from "node:fs/promises"; import { Problem } from "./chat.js";
const FILES = { "/": "index.html", "/staff": "staff.html", ...Object.fromEntries(["chat.js", "staff.js", "dom.js", "style.css", "icon.svg"].map((f) => [`/${f}`, f])) }, TYPES = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" };
const no = (t = "Please check your input") => { throw new Problem(422, t); }, text = (v, most, what = "The message") => { if (typeof v !== "string") no(); v = v.replace(/\r\n?/g, "\n").replace(/[\x00-\x09\x0b-\x1f\x7f]/g, " ").trim(); if (!v) no(`${what} is empty`); if (v.length > most) no(`${what} is too long`); return v; };
export function serve(x, { https = false } = {}) {
  const name = (n) => (https ? `__Host-${n}` : n), cookie = (n, v, age) => ({ "Set-Cookie": `${name(n)}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${https ? "; Secure" : ""}` }), head = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" };
  return createServer(async (q, s) => {
    const json = (code, body, more) => { s.writeHead(code, { ...head, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...more }); s.end(JSON.stringify(body)); };
    try {
      const url = new URL(q.url, "http://x"), path = url.pathname, c = Object.fromEntries((q.headers.cookie ?? "").split("; ").map((k) => [k.slice(0, k.indexOf("=")), k.slice(k.indexOf("=") + 1)])), mine = c[name("chat")], after = /^\d{1,12}$/.test(url.searchParams.get("after") ?? "") ? +url.searchParams.get("after") : 0;
      if (q.method === "GET") {
        if (FILES[path]) { const f = FILES[path], b = await readFile(new URL(`../web/${f}`, import.meta.url)); s.writeHead(200, { ...head, "Content-Type": `${TYPES[f.split(".").at(-1)]}; charset=utf-8`, "Cache-Control": "no-cache" }); return s.end(b); }
        if (path === "/api/chat") { const k = x.chat(mine); return json(200, k ? x.since(k.id, after) : { mode: "none", messages: [] }); }
        x.staff(c[name("staff")]); if (path === "/api/staff/board") { const d = url.searchParams.get("day"); if (d && (!/^20\d\d-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d)))) no(); return json(200, x.board(d ?? undefined)); }
        const m = /^\/api\/staff\/chats\/(\d{1,9})$/.exec(path); if (m) { x.known(+m[1]); return json(200, x.since(+m[1], after)); } throw new Problem(404, "Not found");
      }
      if (q.method !== "POST") throw new Problem(405, "Not possible"); if (q.headers.origin && q.headers.origin.split("//")[1] !== q.headers.host) throw new Problem(403, "This came from another website"); if (!q.headers["content-type"]?.startsWith("application/json")) throw new Problem(415, "Please send JSON");
      const parts = []; let size = 0; for await (const p of q) { if ((size += p.length) > 20000) throw new Problem(413, "This is too much at once"); parts.push(p); } let b; try { b = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { b = null; } if (!b || typeof b !== "object") no();
      if (path === "/api/say") { const t = text(b.text, 1000); if (typeof b.key !== "string" || !/^[0-9a-f-]{36}$/.test(b.key)) no(); const known = x.chat(mine), key = known ? mine : x.begin(); x.say(key, t, b.key); return json(200, x.since(x.chat(key).id, known && Number.isSafeInteger(b.after) ? b.after : 0), known ? {} : cookie("chat", key, 60 * 86400)); }
      if (path === "/api/forget") { x.forget(mine); return json(200, {}, cookie("chat", "", 0)); }
      if (path === "/api/staff/sign-in") return json(200, {}, cookie("staff", x.signIn(text(b.password, 200, "The password")), 14 * 3600)); x.staff(c[name("staff")]); if (path === "/api/staff/sign-out") { x.signOut(c[name("staff")]); return json(200, {}, cookie("staff", "", 0)); }
      let m = /^\/api\/staff\/chats\/(\d{1,9})\/(say|back)$/.exec(path); if (m) { m[2] === "say" ? x.answer(+m[1], text(b.text, 1000)) : x.giveBack(+m[1]); return json(200, {}); }
      m = /^\/api\/staff\/orders\/(\d{1,9})\/(delivered|cancelled)$/.exec(path); if (m) { x.change(+m[1], m[2], m[2] === "cancelled" ? text(b.why, 200, "The reason") : ""); return json(200, {}); } throw new Problem(404, "Not found");
    } catch (e) { if (s.headersSent) return s.destroy(); if (!(e instanceof Problem)) console.error(e); json(e instanceof Problem ? e.status : 500, { detail: e instanceof Problem ? e.message : "Something went wrong. Please try again." }, e.status === 413 ? { Connection: "close" } : {}); }
  });
}
