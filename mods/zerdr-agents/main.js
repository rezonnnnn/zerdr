// Working agents of every thread: each main agent titled by its thread (as the sidebar names
// it), then its sub-agents (hc run children via `parent`) indented. A group shows only while
// something in it is working. Everything comes from herdr; this mod does no file I/O. Footer: one
// line of working / needs-you totals over every thread, then settings. The sidebar's search
// (shared "threads.q") filters this list too. With no part it sizes its own block to its rows.
// props().part: "list" or "footer" draws only that part; absent draws both.

import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { agents, terminals, panes, focused, spaces, shared, setShared, run, theme, props, layout, notify } from "herdr";
import { Press } from "./press.js";

// A machine's display name and colour, the same in every window: ~/.claude/setup/machines.json maps
// hostnames to { name, color } ({ "my-host": { "name": "Work Laptop", "color": "#0F4C5C" } }; a bare
// string is just the name). zerdr-sidebar resolves it and shares "zerdr.machineNames" ({ local,
// localColor, remote: { hc label: name }, colors: { hc label: color } }). Without the file: "This
// computer" here, the hc label for a remote, and a grey tile. zerdr-sidebar, zerdr-agents, zerdr-header
// and zerdr-new-thread keep identical copies of machineName; the first two also of machineColor.
const machineName = (m) => {
  const n = shared("zerdr.machineNames");
  return m ? n?.remote?.[m] ?? m : n?.local ?? "This computer";
};
const machineColor = (m) => {
  const n = shared("zerdr.machineNames");
  return (m ? n?.colors?.[m] : n?.localColor) ?? null;
};

const ICONS = "mods/workspace-chrome";
const CARD_PX = 66; // a Working card: project / title / machine (three lines)
// As zerdr-sidebar (keep in step): titles start at the project name's edge; neutral hover and
// selection fills, the selection with a 1 px inner ring; hairlines instead of full-bleed dividers.
const INDENT = 35;
// A name's tile: a 16 px rounded square, solid. A project's is a dark hue fixed by the name (same
// project, same colour, in every list), near black, with its first letter in white, like an avatar.
// A machine's is its own colour from machines.json (dark grey without one) with a light icon
// (monitor for this computer, server for a remote). The hues stay clear of the state colours (teal working, amber needs you, green done).
// zerdr-sidebar and zerdr-agents keep identical copies.
const HUES = ["#0B2A6B", "#5A0F1E", "#3A0E4F", "#0E3B2E", "#4A2600", "#1D1D5C"];
const TILE_INK = "#FFFFFF"; // the letter and icon, white on the dark tile
function tile(name, icon, color) {
  const s = String(name ?? "");
  let h = 0;
  for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const box = div().size(16).flex_none().rounded(5).flex().items_center().justify_center();
  if (icon) return box.bg(color ?? "#2E3036").child(svg(`mods/workspace-chrome/${icon}.svg`).size(11).text_color("#C9CCD2"));
  const ch = (s.match(/[A-Za-z0-9]/)?.[0] ?? s.trim()[0] ?? "?").toUpperCase();
  return box.bg(HUES[h % HUES.length]).text_size(10).font_bold().text_color(TILE_INK).child(ch);
}
// A card's project line, { left, mid, right, branch }: the project, its git branch after a branch icon (none
// outside a repo), then where the thread's folder sits, as the last two folder levels ("Hub ⎇ main /
// web / docs"). A repo inside the project comes before its own branch ("Hub / web ⎇ main / docs"):
// `inside` is the folder's path within its repo (shared "threads.inside"); until it is known the branch
// is left out, since it could be either's. No folders at the project's root or outside it (a worktree).
// right takes what left and mid leave, cut in its middle, so both ends of a branch show.
// zerdr-sidebar and zerdr-agents keep copies.
// Caps for the project and the repo's folder: a minimum each, more when the rest is short. The text has
// 186 px at the 272 px sidebar, less the corner's own width; count 7 px a character.
const nameCap = (l, corner) => Math.max(l.mid ? 40 : 56, 186 - corner - 7 * (l.mid + l.right).length);
const midCap = (l, corner) => Math.max(60, 146 - corner - 7 * l.right.length);
function crumbs(name, root, cwd, branch, inside) {
  const parts = (p) => String(p ?? "").split(/[\\/]/).filter(Boolean);
  const join = (l) => (l.length > 2 ? ["…", ...l.slice(-2)] : l).map((x) => ` / ${x}`).join("");
  const r = parts(root), c = parts(cwd);
  const under = r.length && c.length > r.length && r.every((x, i) => x.toLowerCase() === c[i].toLowerCase());
  const rest = under ? c.slice(r.length) : [];
  if (!branch || (rest.length && inside == null)) return { left: name, mid: "", right: join(rest), branch: false };
  const at = Math.max(0, rest.length - parts(inside).length); // folders above the repo's root
  return { left: name, mid: at ? ` / ${rest[at - 1]}` : "", right: branch + join(rest.slice(at)), branch: true };
}
const ICON_GUTTER = 21; // a card's left edge sits this far left of INDENT: title flush with the tiles, their names at INDENT
const HOVER = "#FFFFFF08", SEL = "#FFFFFF0F", RING = "#FFFFFF0A", HAIR = "#FFFFFF0F";
const SLIDE_MS = 340; // Slide's row transition
const SUB_PX = 53; // a sub-agent row: py 6 + two lines
// The light braille "dots" spinner (2-4 of 6 dots lit): it reads as motion. The 8-dot set with 7 lit
// read as a drag grip, and any frame with a full column (⠇ ⠸ ⠧ ⠏) reads as a kebab menu at 15 px.
// This set never fills a column: 3 or 4 dots, always spread over both.
const BRAILLE = ["⠋", "⠙", "⠚", "⠞", "⠖", "⠦", "⠴", "⠲", "⠳", "⠓"];
// The agents block sits on the footer and grows upward to fit its rows. It may always take SHARE of
// the room between header and footer, and more only where the threads list has height to spare
// (its rows' height, shared as "threads.px"); past that its list scrolls. The layout does not hold
// the threads block's min against a large px sibling, so the cap lives here.
const MIN_PX = 90;
const VIZ_PX = 60;
const SHARE = 0.45;
function capPx() {
  let h = 0;
  try { h = globalThis.window?.viewport_size?.()?.height ?? 0; } catch { h = 0; }
  if (!(h > 0)) return 320;
  const room = h - VIZ_PX - (find(layout(), "sidebar-foot")?.size?.px ?? 0);
  return Math.floor(Math.max(MIN_PX, room * SHARE, room - (shared("threads.px") ?? room)));
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;
// Sidebar fold: as zerdr-sidebar (keep the two in step). zerdr-viz resizes once per toggle;
// "sidebar.phase" leaving slides the content out (180 ms), idle slides it back (200 ms); ease-out, no fade.
const settle = (el) => {
  const p = shared("sidebar.phase") ?? "idle";
  const spec = p === "idle" ? { duration: 200, easing: "ease-out" } : p === "leaving" ? { duration: 180, easing: "ease-out" } : 1;
  const off = -(shared("sidebar.width") ?? 272);
  // The offset must sit on a child: Herdr places a mod's root element itself and ignores its left.
  return div().id("settle").size_full().overflow_hidden().child(el.relative().left(p === "idle" ? 0 : off)
    .transition("left", spec));
};

// A sub-agent's raw word; error counts as needing you, done reports to its parent.
const word = (s) => (s === "error" ? "blocked" : s === "done" ? "idle" : s ?? null);

// A thread's title exactly as zerdr-sidebar shows it, so a row maps to its thread at a glance:
// its F2 name, else the lead agent's own title (Claude Code's session topic), else program, else "Thread N".
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
const SHELL = /^(pwsh|powershell|cmd|bash|zsh|sh|fish)(\.exe)?$/i;
const tail = (p) => (p ?? "").split(/[\\/]/).filter(Boolean).slice(-2).join("\\") || p || "";
const telling = (s, prog) => {
  const own = clean(s);
  return own && own !== prog?.name && own.toLowerCase() !== prog?.key && !/^\d+$/.test(own)
    && !/^[~/]|^[A-Za-z]:\\/.test(own) && !own.includes("@") && !SHELL.test(own) ? own : null;
};
function threadTitle(tab, allPanes) {
  const mine = allPanes.filter((p) => p.tab === tab.id && p.terminal);
  const lead = mine.find((p) => p.program?.agent) ?? mine.find((p) => p.focused) ?? mine[0];
  const live = telling(lead?.title, lead?.program);
  return tab.named ? tab.name : live ?? (lead?.program && !lead.program.shell ? lead.program.name : null) ?? `Thread ${tab.index}`;
}

// A thread's phase, exactly as zerdr-sidebar computes it (keep the two in step).
const BUSY = new Set(["blocked", "working", "agents"]);

// What a thread is doing, for its marker, from herdr alone: its tab status says needs-you /
// working / done; agents = the lead agent is done but an `hc run` child it started still works.
function phase(tab, allPanes, all) {
  if (tab.status === "blocked") return "blocked";
  if (tab.status === "working") return "working";
  const own = new Set(allPanes.filter((p) => p.tab === tab.id && p.terminal).map((p) => p.terminal));
  for (let grew = true; grew;) {
    grew = false;
    for (const k of all) if (k.parent && own.has(k.parent) && !own.has(k.address) && k.state === "live") { own.add(k.address); grew = true; }
  }
  // Paneless hc children (hc run --bg agents) report their own status.
  if (all.some((k) => k.parent && own.has(k.address) && !allPanes.some((p) => p.terminal === k.address) && k.status === "working")) return "agents";
  // Background work inside the agent (Claude Code's background shells and agents) outlives its
  // turn, so Herdr says done while the thread still waits on it; zerdr-sidebar reads it from the
  // agent's footer and shares it as "threads.bg" ({ terminal: { shells } }).
  const bg = shared("threads.bg") ?? {};
  if ([...own].some((a) => bg[a])) return "agents";
  return tab.status === "done" || tab.status === "idle" ? "done" : null;
}

// Sliding rows (FLIP), an identical copy of zerdr-sidebar's Slide (keep the two in step).
// Here new rows drop in from above: a thread that started working came down from the list above.
class Slide {
  constructor(enterDy) { this.enterDy = enterDy; this.pos = null; this.h = new Map(); this.off = new Map(); this.fresh = new Set(); }
  reset() { this.pos = null; }
  // shift: how far the list's top moved up since the last plan (Working is anchored at its bottom);
  // rows, and whatever is applied with the key "head", start from where they were on screen.
  plan(keys, gap, cx, shift = 0) {
    const pos = new Map();
    let y = 0;
    for (const k of keys) { pos.set(k, y); y += (this.h.get(k) ?? 56) + gap; }
    if (this.pos) for (const k of keys) {
      const was = this.pos.get(k);
      if (was === undefined) { this.off.set(k, Math.sign(this.enterDy) * ((this.h.get(k) ?? Math.abs(this.enterDy)) + gap)); this.fresh.add(k); }
      else if (was - pos.get(k) + shift) this.off.set(k, was - pos.get(k) + shift);
    }
    if (this.pos && shift) this.off.set("head", shift);
    this.pos = pos;
    if (this.off.size && !this.pending) {
      this.pending = true;
      cx.timer.after(30, (cx) => { this.off.clear(); this.fresh.clear(); this.pending = false; cx.notify(); });
    }
  }
  // Moves `el` with an existing row, so the highlight stays on its card.
  ride(el, key) {
    const d = this.fresh.has(key) ? 0 : this.off.get(key) ?? 0;
    return el.top(d).transition("top", d ? 1 : { duration: SLIDE_MS, easing: "ease-out" });
  }
  apply(el, key) {
    const d = this.off.get(key) ?? 0;
    const fresh = this.fresh.has(key);
    return el.on_size_change((s) => { this.h.set(key, s.height); })
      .top(d).opacity(fresh ? 0 : 1)
      .transition("top", d ? 1 : { duration: SLIDE_MS, easing: "ease-out" })
      .transition("opacity", fresh ? 1 : { duration: 260, easing: "ease-out" });
  }
}

// Keeps the shown thread's card in view: when it changes (a key, a click, the needs-you pill, or the
// thread arriving in this list) the list scrolls just enough to show it. scroll_to_item only takes a
// direct child of the scroll area, so an invisible marker is laid over the card, as its second child.
// It runs after 50 ms, once new rows are measured. zerdr-agents and zerdr-sidebar keep identical copies.
class Reveal {
  constructor() { this.scroll = ScrollHandle.new(); this.key = null; }
  marker(slide, key, top, cx) {
    const y = key != null ? slide.pos?.get(key) : undefined;
    const now = y === undefined ? null : key;
    if (now !== this.key) {
      this.key = now;
      if (now) cx.timer.after(50, (cx) => { this.scroll.scroll_to_item(1); cx.notify(); });
    }
    return div().absolute().left(0).w(1).top(top + (y ?? 0)).h(now ? (slide.h.get(key) ?? 0) + FADE_PX : 0);
  }
}
// A list's bottom edge fades into `chrome` instead of cutting a card, which shows there is more. The
// list ends in FADE_PX of padding, so its last card scrolls clear of the fade.
const FADE_PX = 20;
const edge = (color) => div().absolute().bottom(0).left(0).right(0).h(FADE_PX).child(globalThis.window.paint_path(
  PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build(),
  Background.linear_gradient(180, Background.stop(color + "00", 0), Background.stop(color, 1))).size_full());

function elapsed(ms) {
  if (!ms) return "";
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The shown thread's highlight. Every switch of thread (Ctrl+Tab, click, or into the other list,
// zerdr-sidebar <-> zerdr-agents) settles instead of travelling: the old highlight fades where
// it is (140 ms; across lists the other mod fades its own), the new one resolves at its row with a
// 4 px drift from the side the old one was on (200 ms), and a 2 px accent stamp on its left edge
// fades in (160 ms), holds, then fades out (600 ms). When the shown thread's own row moves (the list
// reorders) the highlight is placed at once and rides its card there (Slide.ride). dir = +1 if the other list is
// below, -1 if above. Positions come from Slide.pos.
// Herdr animates from the last painted value, so: stage 1 is held 32 ms (long enough to paint),
// each stage keeps its policies until the next (a re-render can't snap a fade), and the stamp and
// ghost get a fresh id per switch (a reused element would animate from its old, invisible state).
// Stages: 1 frame one, 2 settle + stamp in, 3 stamp out, 4 rest.
class Glide {
  constructor(dir) { this.dir = dir; this.top = 0; this.h = 32; this.was = false; this.drawn = false; this.stage = 0; this.key = null; this.ghost = null; this.arrival = 0; }
  el(slide, key, margin, color, cx) {
    const t = theme();
    const y = key != null ? slide.pos?.get(key) : undefined;
    const on = y !== undefined;
    let spec = 1; // the shown row moved within its list: Slide.ride carries the highlight
    if (on) {
      const top = y + margin, h = slide.h.get(key) ?? this.h;
      if (this.drawn && (!this.was || key !== this.key)) { // a switch: arrive here
        this.from = this.was ? Math.sign(this.top - top) : this.dir;
        this.ghost = this.was ? { top: this.top, h: this.h } : null;
        const n = ++this.arrival;
        const at = (stage, ms, then) => cx.timer.after(ms, (cx) => { if (this.arrival !== n) return; this.stage = stage; cx.notify(); then?.(cx); });
        this.stage = 1;
        at(2, 32, (cx) => cx.timer.after(700, (cx) => { if (this.arrival !== n) return; this.stage = 3; cx.notify();
          cx.timer.after(700, (cx) => { if (this.arrival !== n) return; this.stage = 4; this.ghost = null; cx.notify(); }); }));
      }
      this.top = top; this.h = h;
    }
    this.was = on; this.drawn = true; this.key = on ? key : null;
    const s = this.stage;
    let fade = on ? 1 : { duration: 140, easing: "ease-out" }; // leaving to the other list: fade in place
    if (s === 2 && on) { spec = { duration: 200, easing: "ease-out" }; fade = { duration: 180, easing: "ease-out" }; }
    const stamp = (s === 1 || s === 2 || s === 3) && div().id(`glide-stamp-${this.arrival}`).absolute().left(0).top(8).w(2).h(Math.max(0, this.h - 16)).rounded(1).bg(t.accent)
      .opacity(s === 2 ? 1 : 0)
      .transition("opacity", s === 2 ? { duration: 160, easing: "ease-out" } : s === 3 ? { duration: 600, easing: "ease-in-out" } : 1);
    const hl = div().id("glide-hl").absolute().left(0).w_full().top(s === 1 ? this.top + 4 * this.from : this.top).h(this.h).rounded(8).bg(color)
      .border(1).border_color(RING)
      .opacity(on && s !== 1 ? 1 : 0)
      .transition("top", spec).transition("height", spec).transition("opacity", fade)
      .when(Boolean(stamp), (el) => el.child(stamp));
    const g = this.ghost;
    const ghost = g && div().id(`glide-ghost-${this.arrival}`).absolute().left(0).w_full().top(g.top).h(g.h).rounded(8).bg(color).border(1).border_color(RING)
      .opacity(s === 1 ? 1 : 0).transition("opacity", s === 1 ? 1 : { duration: 140, easing: "ease-out" });
    return div().absolute().top(0).left(0).size_full().when(Boolean(ghost), (el) => el.child(ghost)).child(hl);
  }
}

export default class ThreadsAgents extends View {
  init(_props, cx) {
    // Elapsed shows minutes, and a done sub-agent leaves 30 s after it ends: refresh every 15 s.
    cx.timer.every(15000, (cx) => cx.notify());
    this.slide = new Slide(-53); // new rows drop one row (53 px) from above
    this.glide = new Glide(-1); // the threads list is above
    this.reveal = new Reveal();
  }

  // The sidebar's markers (keep the two in step). A main row shows its thread's phase; a working sub-agent row shows
  // the same spinner (one working marker everywhere).
  marker(t, status, key) {
    const box = (el) => div().size(16).flex_none().flex().items_center().justify_center().child(el);
    // Working, or waiting on sub-agents or background shells: one braille spinner (native frames).
    if (status === "working" || status === "agents") return box(div().id(`mk-wk-${key}`).text_size(15).text_color(t.working).frames(BRAILLE, 80));
    if (status === "blocked") return box(div().size(13).rounded_full().bg(t.blocked + "38").flex().items_center().justify_center()
      .child(div().size(7).rounded_full().bg(t.blocked)));
    if (status === "done") return box(svg(`${ICONS}/circle-check.svg`).size(14).text_color(t.done));
    return box(div().size(9).rounded_full().border(2).border_color(t.idle));
  }

  rows(t) {
    const listed = new Map(agents().map((a) => [a.address, a]));
    const all = terminals();
    const allPanes = panes();
    const tabs = new Map(spaces().flatMap((s) => s.tabs.filter((x) => !x.settled).map((x) => [x.id, { tab: x, space: s }]))); // archived threads are the sidebar's
    const mine = allPanes.filter((p) => tabs.has(p.tab) && p.terminal);
    const agentsHere = mine.filter((p) => listed.has(p.terminal) || p.program?.agent);
    // A child with its own pane stays indented under its parent, not listed as a main.
    const parentOf = new Map(all.map((k) => [k.address, k.parent]));
    const here = new Set(agentsHere.map((p) => p.terminal));
    const underAnother = (address) => {
      for (let up = parentOf.get(address), n = 0; up && n < 32; up = parentOf.get(up), n++) if (here.has(up)) return true;
      return false;
    };
    // Same order as the threads list: this computer first, remote machines by name, projects in space order.
    const at = new Map(spaces().map((s, n) => [s.id, n]));
    const q = shared("threads.q") ?? "";
    const matches = (p) => {
      if (!q) return true;
      const { tab, space } = tabs.get(p.tab);
      // The sidebar's match rule (zerdr-sidebar describe(), keep in step): title, preview (the lead
      // agent's live title, else its folder's tail), project and branch.
      const lead = allPanes.find((x) => x.tab === tab.id && x.terminal && x.program?.agent);
      const title = threadTitle(tab, allPanes);
      const live = telling(lead?.title, lead?.program);
      const preview = live && live !== title ? live : tail(lead?.cwd ?? space.folder);
      return `${title} ${preview} ${space.name} ${lead?.branch ?? ""}`.toLowerCase().includes(q);
    };
    const mains = agentsHere.filter((p) => !underAnother(p.terminal) && matches(p)).sort((a, b) => {
      const A = tabs.get(a.tab).space, B = tabs.get(b.tab).space;
      return (A.machine ? 1 : 0) - (B.machine ? 1 : 0) || (A.machine ?? "").localeCompare(B.machine ?? "") || at.get(A.id) - at.get(B.id);
    });
    const out = [];
    const seen = new Set();
    const kids = (address, depth) => {
      for (const k of all.filter((k) => k.parent === address && k.state === "live")) {
        if (seen.has(k.address)) continue;
        seen.add(k.address);
        out.push({ key: k.address, depth, status: word(listed.get(k.address)?.status ?? k.status),
          name: k.name || k.template || k.program?.name || k.address,
          fallback: listed.get(k.address)?.title, click: () => run("terminal.peek", { terminal: k.address }) });
        kids(k.address, depth + 1);
      }
    };
    // One group per main agent; a group shows only while something in it is working.
    let working = 0;
    for (const p of mains) {
      if (seen.has(p.terminal)) continue;
      seen.add(p.terminal);
      const a = listed.get(p.terminal);
      const { tab: tabInfo, space } = tabs.get(p.tab);
      const program = a?.program ?? p.program;
      const start = out.length;
      out.push({ key: p.terminal, depth: 0, phase: phase(tabInfo, allPanes, all), status: a?.status ?? p.status, name: threadTitle(tabInfo, allPanes),
        program, since: tabInfo?.working_since, fallback: a?.title ?? p.title,
        run: tabInfo?.working_since, changed: tabInfo?.changed_at,
        branch: p.branch ?? null,
        where: [program?.name, space.name].filter(Boolean).join(" · "), tabId: p.tab, space, cwd: p.cwd,
        click: () => run("agent.focus", { terminal: p.terminal }) });
      kids(p.terminal, 1);
      // Keep the main row as the group's heading; sub-agents only while working (or just done).
      const group = out.splice(start);
      const n = group.filter((r) => r.status === "working").length;
      // Same rule as the sidebar's Working section: a thread waiting on hc sub-agents
      // stays listed even when its lead agent's turn is over. Needs-you threads list in Done.
      const busy = group[0].phase !== "blocked" && BUSY.has(group[0].phase);
      // A just-finished sub-agent (done, inside its 30 s) keeps its group up so "Done" shows.
      if (n > 0 || busy || group.some((r) => r.depth > 0 && r.status === "done")) {
        out.push(...group.filter((r) => r.depth === 0 || r.status === "working" || r.status === "done"));
        working += n || (busy ? 1 : 0);
      }
    }
    return { out, working };
  }

  // A Working card, the same three rows as zerdr-sidebar's thread card (title flush with the
  // tiles; their names start at INDENT): the project and branch (its tile), with how long this run has taken and the
  // spinner in the corner; the title alone; where it runs (its tile; machineName()) and the harness logo.
  // The thread's total time worked (kept by zerdr-sidebar, shared as "threads.worked") is in the tooltip.
  // Working has no machine or project headers, so the card names them. A long
  // project line truncates; the tooltip has the full branch.
  threadRow(t, r) {
    const w = shared("threads.worked")?.[r.tabId];
    const ms = w ? w.acc + (w.since ? Date.now() - w.since : 0) : 0;
    const fmt = (ms) => { const m = Math.floor(ms / 60000); return m < 1 ? "<1m" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
    // The shown thread is highlighted here as in the threads list, so switching moves it between them.
    const on = r.tabId === focused()?.tab;
    // A working thread recedes (muted title) unless it is the one shown.
    const busy = ["working", "agents"].includes(r.phase ?? r.status);
    const prog = r.program?.agent ? r.program : null;
    const machine = machineName(r.space.machine); // the same name in every window
    const glyph = prog?.icon ? (prog.tint ? svg(prog.icon).size(14).text_color(t.idle) : image(prog.icon).size(14)) : null;
    // A meta line: its tile at the card's edge, text from INDENT. The tile takes its letter and
    // hue from `text` alone, so a project's colour holds on every branch.
    const meta = (text, icon, color, line, corner = 0) => h_flex().h(16).items_center()
      .child(div().w(ICON_GUTTER).flex_none().flex().items_center().child(tile(text, icon, color)))
      .child(h_flex().flex_1().min_w(0).text_size(12).text_color(t.dim)
        .when(!line?.right, (el) => el.child(div().flex_1().min_w(0).truncate().child(line?.left ?? text)))
        .when(Boolean(line?.right), (el) => el.child(div().flex_none().max_w(nameCap(line, corner)).truncate().child(line.left))
          .when(Boolean(line.mid), (x) => x.child(div().flex_none().max_w(midCap(line, corner)).truncate().child(line.mid)))
          .when(line.branch, (x) => x.child(svg("mods/zerdr-header/icons/branch.svg").size(11).mx(4).flex_none().text_color(t.dim)))
          .child(div().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().text_ellipsis_middle().child(line.right))));
    const inside = shared("threads.inside")?.[`${r.space.machine ?? ""}|${r.cwd}`];
    const state = busy ? null : { blocked: "Needs you", done: "Done" }[r.phase ?? r.status]; // listed for a sub-agent only
    // This run's start; for background work, the start of the run that left it. None when nobody saw it start.
    const runAt = w?.since ?? r.run ?? (r.phase === "agents" ? w?.from ?? r.changed : null);
    const hover = this.hovered === r.key;
    const word = state ?? (busy && runAt ? fmt(Date.now() - runAt) : "");
    const corner = Math.max(66, word.length * 8 + 21); // px, never under the hover actions' width
    return this.slide.apply(div().id(`ag-${r.key}`), r.key).relative().flex_none().my(2).pl(INDENT - ICON_GUTTER).pr(8).h(CARD_PX).rounded(8).cursor_pointer()
      .flex().flex_col().justify_center().gap(3)
      .when(!on, (el) => el.hover((s) => s.bg(HOVER)))
      .tooltip([r.name, `${machine} / ${r.space.name}`, r.branch ? `Branch ${r.branch}` : null, r.cwd ? `Folder ${r.cwd}` : null, r.phase === "agents" ? "Background work running" : null, busy && runAt ? `This run ${fmt(Date.now() - runAt)}` : null, ms > 0 ? `Worked ${fmt(ms)} in all` : null, "Focus"].filter(Boolean).join("\n"))
      .on_hover((h, cx) => { if (h) this.hovered = r.key; else if (this.hovered === r.key) this.hovered = null; cx.notify(); })
      .on_click(() => r.click())
      .child(h_flex().h(16).items_center().gap(8)
        .child(meta(r.space.name, null, null, crumbs(r.space.name, r.space.folder, r.cwd, r.branch, inside), corner).flex_1().min_w(0))
        .child(h_flex().flex_none().items_center().gap(5)
          // Hover trades the time for Rename and Archive; the spinner stays.
          .when(hover, (el) => el.child(h_flex().items_center().gap(1).child(this.ibtn(`ren-${r.key}`, "square-pen", "Rename (F2)", (_e, cx) => { cx.stop_propagation(); run("tab.rename", { id: r.tabId }); }, 22))
            // Archive hides the thread; its agent keeps running. The same undo toast as zerdr-sidebar's.
            .child(this.ibtn(`arc-${r.key}`, "archive", "Archive (keeps running)", (_e, cx) => {
              cx.stop_propagation();
              run("tab.settle", { id: r.tabId });
              notify({ title: "Archived · click to undo", body: r.name, level: "info", timeout: 10000, action: { name: "tab.unsettle", args: { id: r.tabId } } });
            }, 22))))
          .when(!hover && busy && Boolean(runAt), (el) => el.child(div().text_size(12).text_color(t.dim).child(word)))
          .when(!hover && Boolean(state), (el) => el.child(div().text_size(12).font_medium().text_color(state === "Done" ? t.done : t.blocked).child(state)))
          .child(this.marker(t, r.phase ?? r.status, r.key))))
      .child(div().min_w(0).truncate().text_size(13).font_medium().text_color(busy && !on ? t.muted : t.foreground).child(r.name))
      .child(h_flex().h(16).items_center().gap(8)
        .child(meta(machine, r.space.machine ? "server" : "monitor", machineColor(r.space.machine)).flex_1().min_w(0))
        .when(Boolean(prog), (el) => el.child(div().id(`harness-${r.key}`).flex_none().min_w(16).h(16).flex().items_center().justify_center()
          .max_w(110).truncate().text_size(12).text_color(t.idle).tooltip(prog.name)
          .child(glyph ?? prog.name))));
  }

  row(t, r) {
    if (r.depth === 0) return this.threadRow(t, r);
    // Two lines: title = agent name; subtitle = its terminal title, else program and space.
    const fb = r.fallback && clean(r.fallback) !== r.name ? clean(r.fallback) : "";
    const task = fb || r.where || "";
    const sub = r.status === "done" && r.depth ? (task ? `Done · ${task}` : "Done") : task;
    const tip = [r.depth ? null : r.name, r.where && r.where !== task ? r.where : null, task, r.depth ? "Peek" : "Focus"].filter(Boolean).join("\n");
    // Sub-agents hang off the parent's status column with an elbow connector.
    return this.slide.apply(div().id(`ag-${r.key}`), r.key).relative().flex_none().my(2).px(8).py(6).rounded(8).cursor_pointer()
      .ml(INDENT - 8 + (r.depth - 1) * 22) // its marker sits in line with the card's tile names (INDENT)
      .hover((s) => s.bg(HOVER))
      .tooltip(tip)
      .on_click(() => r.click())
      .when(r.depth > 0, (el) => el.child(div().absolute().left(-12).top(-10).w(9).h(33)
        .border_l(1).border_b(1).border_color(t.input).rounded_bl(6)))
      .child(v_flex().gap(1)
        .child(h_flex().gap(8).items_center()
          .child(this.marker(t, r.depth === 0 ? r.phase ?? r.status : r.status === "working" ? "agents" : r.status, r.key))
          .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().text_color(t.foreground).child(r.name))
          .child(div().flex_none().text_size(12).text_color(t.dim).child(elapsed(r.since))))
        .child(div().pl(24).min_w(0).truncate().text_size(12).text_color(sub ? t.muted : t.dim).child(sub || "No task")));
  }

  // Ghost button, as zerdr-sidebar's: 28 px, bare icon, a fill on hover.
  ibtn(id, icon, tip, onClick, size = 28) {
    const t = theme();
    this.press ??= new Press();
    return this.press.wire(div().id(id).size(size).flex_none().flex().items_center().justify_center().rounded(size > 24 ? 7 : 5)
      .text_color(t.dim).cursor_pointer()
      .hover((s) => s.bg("#FFFFFF12").text_color(t.foreground))
      .tooltip(tip)
      .on_click(onClick)
      .child(this.press.icon(id, svg(`${ICONS}/${icon}.svg`), size > 24 ? 14 : 13)), id);
  }

  footer(t) {
    const all = spaces().flatMap((s) => s.tabs.filter((x) => !x.settled).map((tab) => ({ space: s, tab })));
    const allPanes = panes();
    const terms = terminals();
    const working = all.filter((x) => x.tab.status !== "blocked" && BUSY.has(phase(x.tab, allPanes, terms))).length;
    const needs = all.filter((x) => x.tab.status === "blocked");
    // Status dot with a soft halo of its own colour.
    const dot = (color) => div().size(13).flex_none().rounded_full().bg(color + "26").flex().items_center().justify_center()
      .child(div().size(7).rounded_full().bg(color));
    const settings = this.ibtn("threads-settings", "settings", "Settings (Ctrl+,)", () => run("app.settings"));
    const hair = div().absolute().top(0).left(16).right(16).h(1).bg(HAIR);
    if (narrow()) return h_flex().relative().flex_none().h(48).justify_center().items_center().bg(t.chrome).child(hair).child(settings);
    // Status as quiet pills (a fill on hover), short so both fit a 272 px sidebar with settings; the
    // needs-you pill shows only when there is one, and it jumps to that thread.
    const pill = (el) => el.flex_none().h(28).px(8).gap(7).items_center().rounded(7).font_medium();
    return h_flex().relative().flex_none().px(8).py(12).gap(2).items_center().bg(t.chrome).child(hair)
      .text_size(12).text_color(t.dim)
      .child(pill(h_flex().id("working-count")).hover((s) => s.bg(HOVER).text_color(t.foreground))
        .tooltip(`${working} ${working === 1 ? "thread" : "threads"} working`).child(dot(t.working)).child(`${working} working`))
      .when(needs.length > 0, (el) => el.child(pill(h_flex().id("needs-jump")).text_color(t.blocked).cursor_pointer()
        .hover((s) => s.bg(t.blocked + "14"))
        .tooltip("Go to the thread that needs you")
        .on_click(() => {
          const { space, tab } = needs[0];
          if (focused()?.space !== space.id) run("space.select", { id: space.id });
          run("tab.select", { id: tab.id });
        })
        .child(dot(t.blocked)).child(`${needs.length} need${needs.length === 1 ? "s" : ""} you →`)))
      .child(div().flex_1())
      .child(settings);
  }

  list(t, out, working, cx) {
    const body = out.length
      ? out.map((r) => this.row(t, r))
      : [div().px(8).py(4).text_size(12).text_color(t.dim).child(shared("threads.q") ? "No working threads match." : "No agents working.")];
    // A hairline inset from the edges, then the section header in the threads list's style.
    const key = out.find((r) => r.depth === 0 && r.tabId === focused()?.tab)?.key;
    const rows = v_flex().relative().flex_none().w_full()
      .child(this.slide.ride(div().id("glide-shift"), key).absolute().left(0).size_full().child(this.glide.el(this.slide, key, 2, SEL, cx)))
      .children(body);
    // Scrolls (and clips) only when capped: rows sliding down as the list shrinks start above its top.
    const area = this.capped
      ? v_flex().relative().flex_1().min_h(0)
        .child(v_flex().id("agents-list").size_full().overflow_y_scrollbar().track_scroll(this.reveal.scroll)
          .child(rows.pb(FADE_PX)).child(this.reveal.marker(this.slide, key, 2, cx)))
        .child(edge(t.chrome))
      : v_flex().flex_1().min_h(0).child(rows);
    if (!this.capped) this.reveal.key = null; // capped again, it must reveal the shown card afresh
    return v_flex().relative().flex_1().min_h(0).px(8).pt(4).pb(6)
      .child(this.slide.apply(div().id("agents-hair"), "head").absolute().left(16).right(16).h(1).bg(HAIR))
      .child(this.slide.apply(h_flex().id("agents-head"), "head").relative().flex_none().h(26).mt(6).mb(2).px(8).gap(4).items_center().text_size(12).font_medium().text_color(t.dim)
        .child(div().min_w(0).truncate().child("Working"))
        .child(div().flex_none().child(String(working))))
      .child(area);
  }

  // Size the block to its rows, clamped to capPx(); the list scrolls past that.
  // Returns how far the block's top moved. It grows at once but shrinks only after the rows have slid
  // (Slide, 340 ms), so rows on their way down are not cut off by the new top edge.
  fit(out, listOnly, cx) {
    const rows = out.length ? out.reduce((n, r) => n + (r.depth === 0 ? CARD_PX : SUB_PX) + 4, 0) : SUB_PX; // each row carries my(2)
    const natural = Math.max(listOnly ? 60 : MIN_PX, 38 + rows + 10 + (listOnly ? 0 : 53));
    const px = Math.min(capPx(), natural);
    this.capped = natural > px;
    const was = this.px ?? px;
    this.px = px;
    const n = px === was ? this.fits : (this.fits = (this.fits ?? 0) + 1); // a later change restarts the wait
    if (px < was) cx.timer.after(SLIDE_MS + 50, (cx) => { if (this.fits === n) { this.resize(px); cx.notify(); } });
    else if (px > was || this.sized === undefined) this.resize(px);
    return px - was;
  }

  // Resize only when the size changes, so a resize never re-triggers itself.
  resize(px) {
    const now = find(layout(), "agents")?.size?.px;
    if (px === this.sized) return;
    this.sized = px;
    if (now !== px) run("layout.resize", { id: "agents", px });
  }

  render(cx) { return settle(this.body(cx)); }

  body(cx) {
    const t = theme();
    const part = props()?.part;
    // Footer block (the dock layout): the status line, pinned to the sidebar's bottom.
    if (part === "footer") return v_flex().id("root").size_full().bg(t.chrome).justify_end().child(this.footer(t));
    // The rail shows every thread in the threads block, so this one gives its height back.
    if (narrow()) {
      this.hovered = null;
      if (part === "list") { this.resize(60); this.px = this.sized = undefined; this.fits = (this.fits ?? 0) + 1; }
      return v_flex().id("root").size_full().bg(t.chrome).justify_end().when(part !== "list", (el) => el.child(this.footer(t)));
    }
    const { out, working } = this.rows(t);
    // Publish the drawn thread order so zerdr-sidebar.next/prev walk this panel as shown.
    const order = [...new Set(out.filter((r) => r.depth === 0).map((r) => r.tabId))];
    if (JSON.stringify(order) !== JSON.stringify(shared("agents.order") ?? [])) setShared("agents.order", order);
    for (const r of out) this.slide.h.set(r.key, r.depth === 0 ? CARD_PX : SUB_PX); // fixed heights: a new row needs no measuring
    if (this.hovered && !out.some((r) => r.key === this.hovered)) this.hovered = null; // it left from under the pointer
    const wasCapped = this.capped, shift = this.fit(out, part === "list", cx);
    // The block's own move is animated only while every row fits. When the list starts or stops
    // scrolling, rows go straight to their places: sliding, hidden ones would cross the header.
    if (wasCapped !== this.capped) this.slide.reset();
    this.slide.plan(out.map((r) => r.key), 4, cx, this.capped ? 0 : shift);
    // Anchored to the footer at its target height, whatever height the block has while it catches up.
    if (part === "list") return v_flex().id("root").relative().size_full().bg(t.chrome)
      .child(v_flex().absolute().left(0).right(0).bottom(0).h(this.px).child(this.list(t, out, working, cx)));
    return v_flex().id("root").size_full().min_h(0).bg(t.chrome).child(this.list(t, out, working, cx)).child(this.footer(t));
  }
}
