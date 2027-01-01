// el("button.big", {onclick: f}, "text", child): text is always added as text, never as HTML.
export function el(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split("."), node = document.createElement(name);
  if (classes.length) node.className = classes.join(" ");
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== "list") node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
export async function api(path, body, wait = 15000) {
  let r; try { r = await fetch(`/api/${path}`, { method: body ? "POST" : "GET", headers: body && { "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(wait) }); } catch { throw Object.assign(new Error("No connection"), { status: 0 }); }
  const d = await r.json().catch(() => null); if (!r.ok || !d) throw Object.assign(new Error(d?.detail ?? "Something went wrong. Please try again."), { status: r.ok ? 502 : r.status }); return d;
}
export const clock = (at, zone) => new Date(at * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone });
export const date = (day, o = { weekday: "long", day: "numeric", month: "long" }) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
