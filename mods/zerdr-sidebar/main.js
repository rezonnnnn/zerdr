// Threads list: needs-you threads pinned on top, then the rest under machine headers (this computer
// first, then remotes by name), grouped by project (space order), newest first. Each three-line card
// names its project, so there are no project headers. Search is shared as "threads.q" so
// zerdr-agents filters Working too. Working threads show in zerdr-agents.
// Archive = tab.settle; archived threads sit in a folded "Archived" section at the bottom.
// Opening one brings it back (Herdr unsettles a shown tab); hover offers Unarchive (tab.unsettle).

import { View, div, svg, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { spaces, panes, agents, terminals, focused, run, theme, layout, setAgentOrder, openOverlay, nextCommand, setShared, shared, hc, exec, readTextFile, home, notify, checking } from "herdr";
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
const ROW_PX = 66; // a thread card: three lines (project / title / machine + harness), as zerdr-agents' CARD_PX
// One grid: a card's title and tiles share its left edge (14 px padding, where the unread dot sits); the tiles' names
// start at INDENT. Every marker, logo and count shares the 16 px right column.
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
const ICON_GUTTER = 21; // a card's left edge sits this far left of INDENT: its title starts there, flush with
// the tiles, and the tiles' names start at INDENT (zerdr-agents keeps the same)
// Neutral fills over `chrome`: hover, and the shown thread's selection (with a 1 px inner ring).
const HOVER = "#FFFFFF08", SEL = "#FFFFFF0F", RING = "#FFFFFF0A", HAIR = "#FFFFFF0F";
// This block's fixed height around its rows: search row (mt 8 + 30 + mb 6), list padding (pt 4 + FADE_PX).
const HEAD_PX = 44, LIST_PAD = 24;
// The light braille "dots" spinner (2-4 of 6 dots lit): it reads as motion. The 8-dot set with 7 lit
// read as a drag grip, and any frame with a full column (⠇ ⠸ ⠧ ⠏) reads as a kebab menu at 15 px.
// This set never fills a column: 3 or 4 dots, always spread over both.
const BRAILLE = ["⠋", "⠙", "⠚", "⠞", "⠖", "⠦", "⠴", "⠲", "⠳", "⠓"];

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;
// Sidebar fold: zerdr-viz resizes the sidebar once per toggle, so the terminal reflows once.
// Shared "sidebar.phase" is leaving (content slides out its full width, 180 ms) -> arriving (one
// frame hidden at the new width) -> idle (slides back in, 200 ms). Ease-out both ways so it moves on
// the first frame; no fade, the panel moves as one piece.
const settle = (el) => {
  const p = shared("sidebar.phase") ?? "idle";
  const spec = p === "idle" ? { duration: 200, easing: "ease-out" } : p === "leaving" ? { duration: 180, easing: "ease-out" } : 1;
  const off = -(shared("sidebar.width") ?? 272);
  // The offset must sit on a child: Herdr places a mod's root element itself and ignores its left.
  return div().id("settle").size_full().overflow_hidden().child(el.relative().left(p === "idle" ? 0 : off)
    .transition("left", spec));
};

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();
const SHELL = /^(pwsh|powershell|cmd|bash|zsh|sh|fish)(\.exe)?$/i;
// A title says something when it isn't a path, a prompt, a number or the program's own name.
const telling = (s, prog) => {
  const own = clean(s);
  return own && own !== prog?.name && own.toLowerCase() !== prog?.key && !/^\d+$/.test(own)
    && !/^[~/]|^[A-Za-z]:\\/.test(own) && !own.includes("@") && !SHELL.test(own) ? own : null;
};
const tail = (p) => (p ?? "").split(/[\\/]/).filter(Boolean).slice(-2).join("\\") || p || "";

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

// Claude Code's footer, under its prompt line, counts background shells still running after the
// turn ("· 3 shells"). Only the lines below the last prompt are read, so a count quoted in the
// transcript never matches. Its "← N agent" hint is not used: it shows on idle sessions too.
// Other agents print no such footer and read as nothing.
function footerBg(screen) {
  const lines = screen.split(/\r?\n/);
  let at = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^\s*[❯>]/.test(lines[i])) { at = i; break; }
  if (at < 0) return null;
  const foot = lines.slice(at + 1).join(" ");
  const shells = Number(/\b(\d+) shells?\b/.exec(foot)?.[1] ?? 0);
  return shells ? { shells } : null;
}

// The branch zerdr-new-thread gives a new worktree. Only a name of this shape is ever replaced.
const TEMP_BRANCH = /^thread-\d{6}-\d{6}$/;
// A thread's title as a branch name ("Fix the login error" -> "fix-the-login-error"), cut after a
// whole word at 40 characters. Empty when the title has no Latin letters or digits.
function slug(title) {
  const s = title.normalize("NFKD").replace(/[\u0300-\u036f'’"`]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return s.length <= 40 ? s : s.slice(0, 41).replace(/-[^-]*$/, "").slice(0, 40);
}

const PHASE_TIP = { working: "Working", agents: "Background work running", blocked: "Needs you", done: "All work done" };

// Total time an agent has worked in a tab ("1h 12m"). herdr only gives the current run's start
// (working_since), so runs are added up here: { acc, since, from, seen } per tab, kept in localStorage
// and shared as "threads.worked" ({ tab: { acc, since, from } }, from = the last run's start) for zerdr-agents.
const fmtWorked = (ms) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
};
const workedMs = (r) => (r ? r.acc + (r.since ? Date.now() - r.since : 0) : 0);
// Time since `at` ("2h ago"), for a tooltip.
const fmtAgo = (at) => {
  if (!at) return "";
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
};
const fmtSince = (at) => fmtAgo(at).replace(/ ago$/, "").replace("just now", "<1m"); // the card's corner

// Sliding rows (FLIP). Each render lays rows out from their measured heights; a row whose place
// changed is drawn one frame at its old place (instant), then released so .transition slides it
// home natively. A new row starts one row below (enterDy > 0, it rose from the Agents panel) or
// above (< 0) and fades in. zerdr-agents keeps an identical copy, entering from above.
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
    return el.top(d).transition("top", d ? 1 : { duration: 340, easing: "ease-out" });
  }
  apply(el, key) {
    const d = this.off.get(key) ?? 0;
    const fresh = this.fresh.has(key);
    return el.on_size_change((s) => { this.h.set(key, s.height); })
      .top(d).opacity(fresh ? 0 : 1)
      .transition("top", d ? 1 : { duration: 340, easing: "ease-out" })
      .transition("opacity", fresh ? 1 : { duration: 260, easing: "ease-out" });
  }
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

export default class ThreadsSidebar extends View {
  init(_props, cx) {
    this.q = "";
    this.input = InputState.new({ placeholder: "Search" });
    setShared("threads.q", ""); // shared values persist: a query from a past run must not filter Working
    this.input.on("change", (_e, cx) => { this.q = this.input.value().trim().toLowerCase(); setShared("threads.q", this.q); cx.notify(); });
    this.hovered = null;
    this.press = new Press();
    this.slide = new Slide(36); // new rows rise one row (36 px) from below
    this.glide = new Glide(1); // the Agents panel is below
    this.reveal = new Reveal();
    this.railScroll = ScrollHandle.new();
    try { this.foldedM = new Set(JSON.parse(localStorage.getItem("foldedM") ?? "[]")); } catch { this.foldedM = new Set(); }
    this.hoverHead = null; // the header under the mouse: shows its fold chevron and actions
    this.archivedOpen = localStorage.getItem("archivedOpen") === "1";
    // Needs-you threads already looked at: { tab: askAt() when seen }. A new ask (askAt() moves) shows the dot again.
    try { this.seenAsk = JSON.parse(localStorage.getItem("seenAsk") ?? "{}") ?? {}; } catch { this.seenAsk = {}; }
    try { this.worked = JSON.parse(localStorage.getItem("worked") ?? "{}") ?? {}; } catch { this.worked = {}; }
    this.workedShared = false;
    // Worked times only change by the minute; the saved totals follow.
    cx.timer.every(60000, (cx) => { localStorage.setItem("worked", JSON.stringify(this.worked)); cx.notify(); });
    // Background work: every 8 s, read the visible screen of each agent whose turn is over.
    this.bg = {};
    // The same tick finds repos inside projects, and names new worktrees' branches after their threads.
    this.branchNext = new Map(); // "machine|branch" -> when to try it again (Infinity: settled)
    cx.timer.every(8000, (cx) => { this.scanBg(cx); this.scanRepos(cx); this.nameBranches(cx); });
    this.scanBg(cx);
    this.scanRepos(cx);
    // keys.json: "zerdr-sidebar.next" / ".prev" walk the list exactly as it is drawn.
    cx.spawn(async (cx) => { for (;;) { const c = await nextCommand(); if (c === "next" || c === "prev") this.cycle(c === "next" ? 1 : -1); } });
    // Machine names: read once now, again every 5 min (a renamed machine, a new remote).
    cx.spawn(async () => this.loadMachineNames());
    cx.timer.every(300000, (cx) => { cx.spawn(async () => this.loadMachineNames()); });
  }

  // Resolve ~/.claude/setup/machines.json (hostname -> name, colour) for this machine (its hostname) and each
  // remote (its hc host), and share the result as "zerdr.machineNames" when it changed.
  async loadMachineNames() {
    let file;
    try { file = JSON.parse(await readTextFile(`${home()}/.claude/setup/machines.json`)); } catch { return; }
    const names = {};
    for (const [k, v] of Object.entries(file ?? {})) names[k.toLowerCase()] = typeof v === "string" ? { name: v } : v ?? {};
    const short = (h) => String(h ?? "").trim().toLowerCase().split(".")[0];
    const host = await exec("hostname", []).then((r) => short(r.stdout), () => "");
    const remote = {}, colors = {};
    try {
      const ls = JSON.parse((await exec("hc", ["machine", "ls", "--json"])).stdout);
      for (const m of ls.machines ?? []) {
        const e = names[short(m.host)];
        if (e?.name) remote[m.name] = e.name;
        if (e?.color) colors[m.name] = e.color;
      }
    } catch { /* no hc: remotes keep their labels */ }
    const next = { local: names[host]?.name ?? null, localColor: names[host]?.color ?? null, remote, colors };
    if (JSON.stringify(next) !== JSON.stringify(shared("zerdr.machineNames"))) setShared("zerdr.machineNames", next);
  }

  // One pass at a time; shares "threads.bg" only when it changed. A thread still working is
  // skipped (Herdr already says so), as is a full-screen read: --lines 0 never scrolls.
  scanBg(cx) {
    if (this.scanning) return;
    this.scanning = true;
    // Archived ones only while they have background work, and once at startup and after each turn: they are many.
    const open = new Map(spaces().flatMap((s) => s.tabs.filter((x) => x.status !== "working" && x.status !== "blocked").map((x) => [x.id, x])));
    const leads = panes().filter((p) => open.has(p.tab) && p.terminal && p.app === "claude-code" && (!open.get(p.tab).settled || this.bg?.[p.terminal] || this.bgAsked?.[p.terminal] !== (this.worked[p.tab]?.seen ?? 0))).map((p) => p.terminal);
    this.bgAsked = Object.fromEntries(panes().filter((p) => p.terminal && open.has(p.tab)).map((p) => [p.terminal, this.worked[p.tab]?.seen ?? 0]));
    cx.spawn(async (cx) => {
      const next = {};
      for (const t of leads) {
        try {
          const r = await hc(["read", "--lines", "0", t]);
          const found = r.code === 0 ? footerBg(r.stdout) : null;
          if (found) next[t] = found;
        } catch { /* unreachable terminal: no background work known */ }
      }
      this.scanning = false;
      if (JSON.stringify(next) !== JSON.stringify(this.bg)) {
        this.bg = next;
        setShared("threads.bg", next);
        cx.notify();
      }
    });
  }

  // Where a thread's folder sits inside its repo, asked once per folder, for threads below their
  // project's folder: a hub's repos have their own branches (crumbs). Shares "threads.inside".
  scanRepos(cx) {
    if (checking()) return;
    this.inside ??= {}; // null while asked
    this.insideNext ??= {}; // when to ask again after a failure
    const at = new Map(spaces().flatMap((s) => s.tabs.map((x) => [x.id, s])));
    const low = (p) => String(p ?? "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    for (const p of panes()) {
      const s = at.get(p.tab), key = `${s?.machine ?? ""}|${p.cwd}`;
      if (!s || !p.branch || key in this.inside || Date.now() < (this.insideNext[key] ?? 0) || !low(p.cwd).startsWith(low(s.folder) + "/")) continue;
      this.inside[key] = null;
      cx.spawn(async (cx) => {
        const r = await exec("git", ["rev-parse", "--show-prefix"], { cwd: p.cwd, on: s.machine }).catch(() => null);
        if (r?.code !== 0) { delete this.inside[key]; this.insideNext[key] = Date.now() + 60000; return; }
        this.inside[key] = r.stdout.trim();
        setShared("threads.inside", { ...this.inside });
        cx.notify();
      });
    }
  }

  // A new worktree starts on `thread-<date>-<time>`; once its agent has titled the thread, the branch
  // takes that title. Only the branch: the folder keeps its name, since the agent runs in it. A
  // pushed branch keeps its name too, so its remote copy and pull request still match.
  nameBranches(cx) {
    if (this.naming || checking()) return;
    const all = panes(), todo = [];
    for (const space of spaces()) for (const tab of space.tabs) {
      if (tab.settled) continue;
      const lead = all.find((p) => p.tab === tab.id && p.terminal && p.program?.agent);
      if (!lead?.cwd || !TEMP_BRANCH.test(lead.branch ?? "")) continue;
      const name = slug((tab.named ? telling(tab.name, lead.program) : null) ?? telling(lead.title, lead.program) ?? "");
      // Some agents (Codex) title the terminal with its folder: that says nothing, so wait for a real title.
      if (!name || /thread-\d{6}-\d{6}/.test(name) || name === slug(lead.cwd.split(/[\\/]/).filter(Boolean).pop() ?? "")) continue;
      const key = `${space.machine ?? ""}|${lead.branch}`;
      if (Date.now() < (this.branchNext.get(key) ?? 0)) continue;
      this.branchNext.set(key, Infinity);
      todo.push({ key, old: lead.branch, name, at: { cwd: lead.cwd, on: space.machine } });
    }
    if (!todo.length) return;
    this.naming = true;
    cx.spawn(async () => {
      // One at a time: two threads with the same title must not pick the same free name.
      for (const b of todo) await this.nameBranch(b).catch((e) => {
        this.branchNext.set(b.key, Date.now() + 60000); // a lock, a rebase or an unreachable machine passes
        console.warn(`zerdr-sidebar: ${b.old} not renamed yet: ${e?.message ?? e}`);
      });
      this.naming = false;
    });
  }

  async nameBranch({ old, name, at }) {
    const git = async (...args) => {
      const r = await exec("git", args, at);
      if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim());
      return r.stdout;
    };
    const rows = (await git("for-each-ref", "--format=%(refname) %(upstream)", "refs/heads", "refs/remotes")).toLowerCase()
      .split(/\r?\n/).filter(Boolean).map((l) => l.split(" "));
    const refs = rows.map(([ref]) => ref);
    const own = rows.find(([ref]) => ref === `refs/heads/${old}`);
    // Already renamed (another window), or pushed: under its own name, or another one it tracks.
    if (!own || own[1] || refs.some((r) => r.startsWith("refs/remotes/") && r.endsWith(`/${old}`))) return;
    // Taken: that branch here or on a remote, or a branch below it ("x/y" rules out "x").
    const names = refs.map((r) => r.replace(/^refs\/(heads|remotes\/[^/]+)\//, ""));
    const taken = (n) => n === "head" || names.some((r) => r === n || r.startsWith(`${n}/`));
    let next = name;
    for (let n = 2; taken(next); n++) next = `${name}-${n}`;
    await git("branch", "-m", old, next);
  }

  // Close finished runs and open new ones. A run ends when its agent's state changed (since),
  // else its tab's, else when last seen working. Shares only when a run starts or ends.
  track() {
    const now = Date.now();
    let changed = !this.workedShared;
    const all = agents();
    for (const tab of spaces().flatMap((sp) => sp.tabs)) {
      const r = this.worked[tab.id] ??= { acc: 0, since: null, seen: null };
      // Its agents' times come first: the tab's own are empty after an app restart, and on a remote
      // machine they restart at each reconnect.
      const times = all.filter((a) => a.tab === tab.id && a.status === tab.status && a.since).map((a) => a.since);
      const since = times.length ? Math.max(...times) : null;
      // The run ends with its last agent, which may stop while another one is waiting for you.
      const stops = all.filter((a) => a.tab === tab.id && a.status !== "working" && a.since).map((a) => a.since);
      const stop = stops.length ? Math.max(...stops) : null;
      const works = all.filter((a) => a.tab === tab.id && a.status === "working" && a.since).map((a) => a.since);
      const ws = works.length ? Math.min(...works) : tab.working_since ?? (tab.status === "working" ? r.since : null);
      if (r.since && r.since !== ws) {
        const end = ws ? Math.min(r.seen ?? r.since, ws) : Math.max(r.since, stop ?? tab.changed_at ?? r.seen ?? r.since);
        r.acc += Math.max(0, end - r.since);
        r.since = null;
        if (!ws) r.seen = since ?? end;
        changed = true;
      }
      if (ws && !r.since) { r.since = r.from = ws; changed = true; }
      if (tab.status === "working") r.seen = now;
      else if (["done", "blocked"].includes(tab.status)) { // it may have run while this mod did not
        const at = since ?? (r.seen ? 0 : tab.changed_at ?? now);
        if (at > (r.seen ?? 0)) { r.seen = at; changed = true; }
      }
    }
    if (changed) {
      this.workedShared = true;
      localStorage.setItem("worked", JSON.stringify(this.worked));
      setShared("threads.worked", Object.fromEntries(Object.entries(this.worked).map(([k, r]) => [k, { acc: r.acc, since: r.since, from: r.from }])));
    }
  }

  // Tab names: Herdr (0.1.16+) names each tab after its agent's session title itself. This mod
  // used to do it with tab.rename on every render, but tab.rename takes the keyboard from any
  // open dialog (New thread went keyboard-dead while agents worked), so it is left to Herdr.

  clearSearch(cx) {
    this.input.set_value("");
    this.q = "";
    setShared("threads.q", "");
    cx.notify();
  }

  // Inbox: one flat list across projects, in two sections. Working = anything still running;
  // Done = the rest, needs-you pinned first (the turn is over either way). Done is newest first. nav =
  // the walk for the keys and agent.next. Search matches title, preview, project and branch.
  model() {
    const allPanes = panes();
    const all = terminals();
    const q = this.q;
    // By the time the card shows; Herdr's changed_at is empty after an app restart.
    const last = ({ tab }) => this.worked[tab.id]?.seen ?? tab.changed_at ?? 0;
    const byRecent = (a, b) => last(b) - last(a) || a.tab.index - b.tab.index;
    const items = spaces().flatMap((space) => space.tabs.map((tab) => ({ tab, space, d: this.describe(tab, space, allPanes, all) })))
      .filter(({ d, space }) => !q || `${d.title} ${d.preview} ${space.name} ${d.branch ?? ""}`.toLowerCase().includes(q));
    const open = items.filter((i) => !i.tab.settled);
    const asks = (i) => i.d.phase === "blocked"; // needs you: pinned above every machine
    const busy = (i) => ["working", "agents"].includes(i.d.phase);
    // Machine, then project: this computer first, remote machines by name, projects in space order.
    const at = new Map(spaces().map((s, n) => [s.id, n]));
    const byGroup = (a, b) => (a.space.machine ? 1 : 0) - (b.space.machine ? 1 : 0)
      || (a.space.machine ?? "").localeCompare(b.space.machine ?? "") || at.get(a.space.id) - at.get(b.space.id);
    const working = open.filter(busy).sort((a, b) => byGroup(a, b) || a.tab.index - b.tab.index);
    const done = open.filter((i) => !busy(i)).sort((a, b) => asks(b) - asks(a) || byGroup(a, b) || byRecent(a, b));
    const archived = items.filter((i) => i.tab.settled).sort((a, b) => (b.tab.settled_at ?? 0) - (a.tab.settled_at ?? 0));
    // nav: the keys' walk, top to bottom as drawn. Done (this panel, folded machines skipped),
    // then Working in the Agents panel's order (zerdr-agents publishes it as "agents.order"),
    // only the threads it draws.
    const rank = new Map((shared("agents.order") ?? []).map((id, n) => [id, n]));
    const shown = (rank.size ? working.filter((i) => rank.has(i.tab.id)) : [...working]).sort((a, b) => (rank.get(a.tab.id) ?? 1e9) - (rank.get(b.tab.id) ?? 1e9));
    const nav = [...done.filter((i) => asks(i) || !this.foldedM.has(i.space.machine ?? "")), ...shown];
    const order = [...done, ...working]; // the rail draws, and the keys walk, every thread
    return { working, done, archived, order, nav: narrow() ? order : nav };
  }

  // Wraps at both ends; from outside the list, next starts at the top and prev at the bottom.
  cycle(step) {
    const list = this.model().nav;
    if (!list.length) return;
    const at = list.findIndex((i) => i.tab.id === focused()?.tab);
    const next = list[(((at < 0 ? (step > 0 ? -1 : 0) : at) + step) % list.length + list.length) % list.length];
    this.select(next.space, next.tab);
  }

  // What a thread shows: title, preview, program, sub-agent count.
  describe(tab, space, allPanes, all) {
    const mine = allPanes.filter((p) => p.tab === tab.id && p.terminal);
    const lead = mine.find((p) => p.program?.agent) ?? mine.find((p) => p.focused) ?? mine[0];
    const live = telling(lead?.title, lead?.program);
    const title = tab.named ? tab.name : live ?? (lead?.program && !lead.program.shell ? lead.program.name : null) ?? `Thread ${tab.index}`;
    const preview = live && live !== title ? live : tail(lead?.cwd ?? space.folder);
    const own = new Set(mine.map((p) => p.terminal));
    let subs = 0;
    let grew = true;
    while (grew) {
      grew = false;
      for (const t of all) if (t.parent && own.has(t.parent) && !own.has(t.address) && t.state === "live") { own.add(t.address); subs++; grew = true; }
    }
    const branch = lead?.branch ?? null;
    return { title, preview, cwd: lead?.cwd ?? null, live: live && live !== title ? live : null, program: lead?.program ?? null, branch, subs, phase: phase(tab, allPanes, all) };
  }

  // Shape and colour, never colour alone, the same in every list (zerdr-agents keeps a copy):
  // working (or sub-agents / background shells still working) = teal spinner; blocked = amber
  // haloed dot; done = check in `done`; no agent = hollow ring. Teal means working, nothing else.
  marker(t, phase, key) {
    const box = (el) => div().size(16).flex_none().flex().items_center().justify_center().child(el);
    // Working, or waiting on sub-agents or background shells: one braille spinner (native frames).
    if (phase === "working" || phase === "agents") return box(div().id(`mk-wk-${key}`).text_size(15).text_color(t.working).frames(BRAILLE, 80));
    if (phase === "blocked") return box(div().size(13).rounded_full().bg(t.blocked + "38").flex().items_center().justify_center()
      .child(div().size(7).rounded_full().bg(t.blocked)));
    if (phase === "done") return box(svg(`${ICONS}/circle-check.svg`).size(14).text_color(t.done));
    return box(div().size(9).rounded_full().border(2).border_color(t.idle));
  }

  // Ghost action: bare icon, dim until hovered, then a fill. 28 px in the search row, 22 on rows and headers.
  hbtn(id, icon, tip, onClick, size = 28) {
    const t = theme();
    return this.press.wire(div().id(id).size(size).flex_none().flex().items_center().justify_center().rounded(size > 24 ? 7 : 5)
      .text_color(t.dim).cursor_pointer()
      .hover((s) => s.bg("#FFFFFF12").text_color(t.foreground))
      .tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(this.press.icon(id, svg(`${ICONS}/${icon}.svg`), size > 24 ? 15 : 13)), id);
  }

  select(space, tab) {
    run("tab.select", { id: tab.id }); // switches project too, in one step (space.select first glided twice)
  }

  // Headers track the mouse: the one under it shows its fold chevron and actions.
  hoverable(el, key) {
    return el.on_hover((h, cx) => {
      if (h) this.hoverHead = key; else if (this.hoverHead === key) this.hoverHead = null;
      cx.notify();
    });
  }

  // Section header (a machine, Archived): small and faint, so the threads lead. Name and count; the
  // fold chevron shows on hover, and stays while folded. Click folds it (kept across restarts).
  section(t, id, key, label, n, shut, tip, onToggle) {
    const hov = this.hoverHead === key;
    return this.hoverable(this.slide.apply(div().id(id), key), key).relative().flex_none().my(2).h(26).px(8).rounded(6)
      .flex().items_center().gap(4).cursor_pointer().text_size(12).font_medium()
      .text_color(hov ? t.muted : t.dim)
      .hover((s) => s.bg(HOVER))
      .tooltip(tip)
      .on_click((_e, cx) => { onToggle(); cx.notify(); })
      .child(div().min_w(0).truncate().child(label))
      .child(div().flex_none().text_color(t.dim).child(String(n)))
      .when(hov || shut, (el) => el.child(svg(`${ICONS}/${shut ? "chevron-right" : "chevron-down"}.svg`).size(12).flex_none()));
  }

  machineHead(t, machine, n, key) {
    const m = machine ?? "";
    const shut = this.foldedM.has(m);
    return this.section(t, `hm-${key}`, key, machineName(machine), n, shut,
      machine ? `Remote machine: ${machineName(machine)}` : `${machineName(null)} (this machine)`, () => {
        if (shut) this.foldedM.delete(m); else this.foldedM.add(m);
        localStorage.setItem("foldedM", JSON.stringify([...this.foldedM]));
      });
  }

  // Needs you: the threads waiting on the person, from every machine. It never folds.
  asksHead(t, n, key) {
    return this.slide.apply(div().id("hn-asks"), key).relative().flex_none().my(2).h(26).px(8)
      .flex().items_center().gap(4).text_size(12).font_medium().text_color(t.dim)
      .child(div().min_w(0).truncate().child("Needs you")).child(div().flex_none().child(String(n)));
  }

  archivedHead(t, n, key) {
    const open = this.archivedOpen;
    return this.section(t, "ha-archived", key, "Archived", n, !open,
      open ? "Hide archived threads" : "Show archived threads", () => {
        this.archivedOpen = !open;
        localStorage.setItem("archivedOpen", this.archivedOpen ? "1" : "0");
      }).mt(10);
  }

  // Three lines on one grid, the same card as zerdr-agents' Working cards (keep the two in step):
  // the project and branch (its tile), with the corner on the right; the title alone (13 px medium);
  // the machine (its tile and machineName()) and the harness logo. The title is flush with the
  // tiles; their names start at INDENT. The corner says one thing: how long it has needed you (its
  // section names the state) or "Done", with the marker, else the time since it was last active; on hover, Rename and Archive take its
  // place. Only the project line gives them room, so the title never moves or re-truncates. A long
  // project line truncates; the tooltip has the full branch. Unread (a new ask, or finished and not
  // opened) is a blue dot in the indent, never a bolder title, so nothing reflows when it is read.
  row(t, item, shownTab) {
    const { tab, space, d } = item;
    const on = tab.id === shownTab;
    const hover = this.hovered === tab.id;
    const unseen = tab.status === "done";
    const machine = machineName(space.machine); // the same name in every window
    const done = () => { this.hovered = null; };
    const ms = workedMs(this.worked[tab.id]);
    const last = this.worked[tab.id]?.seen; // when its last run ended: kept across restarts, unlike changed_at
    const ask = d.phase === "blocked" && this.seenAsk[tab.id] !== this.askAt(tab);
    const fresh = ask || unseen;
    const busy = ["working", "agents"].includes(d.phase);
    const state = d.phase === "blocked" ? "Needs you" : unseen ? "Done" : null;
    const word = state === "Done" ? state : last && !busy ? fmtSince(last) : "";
    const corner = Math.max(45, word.length * 8 + (state || busy ? 21 : 0)); // px, never under the hover actions' width
    const tip = d.phase === "blocked" ? `Needs you · ${fmtAgo(last)}` : last ? [`Last active ${fmtAgo(last)}`, ms ? `Worked ${fmtWorked(ms)}` : null].filter(Boolean).join("\n") : "No runs recorded";
    const btn = (id, icon, label, cmd) => this.hbtn(id, icon, label, (cx) => { run(cmd, { id: tab.id }); done(); cx.notify(); }, 22);
    return this.slide.apply(div().id(`th-${tab.id}`), tab.id).relative().flex_none().my(2).pl(INDENT - ICON_GUTTER).pr(8).h(ROW_PX).rounded(8)
      .flex().flex_col().justify_center().gap(3).cursor_pointer()
      .when(!on, (el) => el.hover((s) => s.bg(HOVER)))
      .tooltip([d.title, `${machine} / ${space.name}`, d.branch ? `Branch ${d.branch}` : null, d.cwd ? `Folder ${d.cwd}` : null, last && d.phase !== "blocked" ? PHASE_TIP[d.phase] : null, tip].filter(Boolean).join("\n"))
      .on_hover((h, cx) => {
        if (h) this.hovered = tab.id;
        else if (this.hovered === tab.id) this.hovered = null;
        cx.notify();
      })
      .on_click(() => this.select(space, tab))
      // Unread: the blue dot in the card's 14 px left padding, level with the title.
      .child(div().id(`unread-${tab.id}`).absolute().left(4).top(30).size(6).rounded_full().bg(t.accent)
        .opacity(fresh ? 1 : 0).transition("opacity", { duration: 600, easing: "ease-out" }))
      .child(h_flex().h(16).items_center().gap(8)
        .child(this.meta(t, space.name, null, null, crumbs(space.name, space.folder, d.cwd, d.branch, shared("threads.inside")?.[`${space.machine ?? ""}|${d.cwd}`]), corner).flex_1().min_w(0))
        .when(hover, (el) => el.child(h_flex().flex_none().items_center().gap(1).mr(-3)
          .when(Boolean(tab.settled), (x) => x.child(btn(`unarc-${tab.id}`, "archive", "Unarchive", "tab.unsettle")))
          .when(!tab.settled, (x) => x.child(btn(`ren-${tab.id}`, "square-pen", "Rename (F2)", "tab.rename"))
            .child(this.hbtn(`arc-${tab.id}`, "archive", "Archive", (cx) => { this.archive(tab, d.title); done(); cx.notify(); }, 22)))))
        .when(!hover && Boolean(state), (el) => el.child(h_flex().id(`state-${tab.id}`).flex_none().items_center().gap(5)
          .opacity(fresh ? 1 : 0.7).transition("opacity", { duration: 1200, easing: "ease-out" })
          .child(div().text_size(12).font_medium().text_color(state === "Done" ? t.done : t.blocked).child(word))
          .child(this.marker(t, state === "Done" ? "done" : "blocked", tab.id))))
        // An archived thread's agent keeps running.
        .when(!hover && busy, (el) => el.child(this.marker(t, d.phase, tab.id)))
        .when(!hover && !state && !busy && Boolean(last), (el) => el.child(div().flex_none().text_size(12).text_color(t.dim).child(word))))
      .child(div().min_w(0).truncate().text_size(13).font_medium()
        .text_color(on || fresh ? t.foreground : t.muted)
        .child(d.title))
      .child(h_flex().h(16).items_center().gap(8)
        .child(this.meta(t, machine, space.machine ? "server" : "monitor", machineColor(space.machine)).flex_1().min_w(0))
        .child(this.harness(t, d, tab.id)));
  }

  // When a thread began to need you: the end of its last run, which outlives an app restart.
  askAt(tab) { return this.worked[tab.id]?.seen ?? tab.changed_at ?? 0; }

  // The same undo toast as the header's Archive.
  archive(tab, title) {
    run("tab.settle", { id: tab.id });
    notify({ title: "Archived · click to undo", body: title, level: "info", timeout: 10000, action: { name: "tab.unsettle", args: { id: tab.id } } });
  }

  // Bottom line, right end: the agent harness's logo in the marker's 16 px column (its name as the
  // tooltip; the name itself only when it has no logo). Nothing for a plain shell.
  harness(t, d, key) {
    const prog = d.program?.agent ? d.program : null;
    if (!prog) return div();
    const glyph = prog.tint ? svg(prog.icon).size(14).text_color(t.idle) : image(prog.icon).size(14);
    return div().id(`harness-${key}`).flex_none().min_w(16).h(16).flex().items_center().justify_center()
      .max_w(110).truncate().text_size(12).text_color(t.idle).tooltip(prog.name)
      .child(prog.icon ? glyph : prog.name);
  }

  // A meta line (project, machine): its tile at the card's edge, 12 px `dim` text from INDENT.
  // The tile takes its letter and hue from `text` alone, so a project's colour holds on every branch.
  meta(t, text, icon, color, line, corner = 0) {
    return h_flex().h(16).items_center()
      .child(div().w(ICON_GUTTER).flex_none().flex().items_center().child(tile(text, icon, color)))
      .child(h_flex().flex_1().min_w(0).text_size(12).text_color(t.dim)
        .when(!line?.right, (el) => el.child(div().flex_1().min_w(0).truncate().child(line?.left ?? text)))
        .when(Boolean(line?.right), (el) => el.child(div().flex_none().max_w(nameCap(line, corner)).truncate().child(line.left))
          .when(Boolean(line.mid), (x) => x.child(div().flex_none().max_w(midCap(line, corner)).truncate().child(line.mid)))
          .when(line.branch, (x) => x.child(svg("mods/zerdr-header/icons/branch.svg").size(11).mx(4).flex_none().text_color(t.dim)))
          .child(div().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().text_ellipsis_middle().child(line.right))));
  }

  // The same order as the open sidebar: needs you, the rest, a hairline, Working.
  rail(t, items, shownTab) {
    const at = items.findIndex((i) => i.tab.id === shownTab);
    const firstBusy = items.findIndex((i) => ["working", "agents"].includes(i.d.phase));
    if (this.railShown !== shownTab) {
      this.railShown = shownTab;
      if (at >= 0) this.railScroll.scroll_to_item(at + (firstBusy > 0 && at >= firstBusy ? 1 : 0));
    }
    const rows = items.map(({ tab, space, d }) => div().id(`rail-${tab.id}`).size(28).flex_none().flex().items_center().justify_center().rounded(6)
        .when(tab.id === shownTab, (el) => el.bg(SEL))
        .hover((s) => s.bg(HOVER))
        .tooltip([`${d.title} · ${space.name}`, PHASE_TIP[d.phase]].filter(Boolean).join("\n"))
        .on_click(() => this.select(space, tab))
        .child(div().opacity(d.phase === "done" && tab.status !== "done" ? 0.5 : 1).child(this.marker(t, d.phase, `rail-${tab.id}`))));
    if (firstBusy > 0) rows.splice(firstBusy, 0, div().id("rail-hair").flex_none().w(20).h(1).my(4).bg(HAIR));
    return v_flex().id("root").size_full().bg(t.chrome)
      .child(v_flex().id("rail-list").size_full().items_center().py(8).gap(4).overflow_y_scroll().track_scroll(this.railScroll).children(rows));
  }

  render(cx) { return settle(this.body(cx)); }

  body(cx) {
    const t = theme();
    this.track();
    const shownTab = focused()?.tab ?? null;
    const shownT = shownTab && spaces().flatMap((sp) => sp.tabs).find((x) => x.id === shownTab);
    if (shownT?.status === "blocked" && this.seenAsk[shownTab] !== this.askAt(shownT)) {
      this.seenAsk[shownTab] = this.askAt(shownT);
      localStorage.setItem("seenAsk", JSON.stringify(this.seenAsk));
    }
    const q = this.q;
    const { done, archived, order, nav } = this.model();

    // agent.next / agent.prev follow the threads as listed.
    const at = new Map(nav.map((i, n) => [i.tab.id, n]));
    setAgentOrder(agents().filter((a) => at.has(a.tab)).sort((x, y) => at.get(x.tab) - at.get(y.tab)).map((a) => a.address));

    if (narrow()) { this.hovered = null; return this.rail(t, order, shownTab); }
    this.railShown = null;

    // Rows slide to new places; nothing moves on the first render or when the search changed.
    const filter = q;
    if (this.filter !== filter) this.slide.reset();
    this.filter = filter;
    // Working threads are listed once, in the Agents panel (zerdr-agents); this list is the rest,
    // under machine headers (each card names its project; a machine's threads stay grouped by
    // project), then the Archived section (folded by default).
    const plan = [];
    let lastM = null;
    const asking = done.filter((i) => i.d.phase === "blocked");
    if (asking.length) plan.push({ key: "n:head", head: "n", n: asking.length }, ...asking.map((i) => ({ key: i.tab.id, item: i })));
    const rest = done.slice(asking.length);
    for (const i of rest) {
      const mk = `m:${i.space.machine ?? ""}`;
      if (mk !== lastM) {
        lastM = mk;
        plan.push({ key: mk, head: "m", machine: i.space.machine ?? null, n: rest.filter((x) => (x.space.machine ?? "") === (i.space.machine ?? "")).length });
      }
      if (this.foldedM.has(i.space.machine ?? "")) continue; // a folded machine keeps only its header
      plan.push({ key: i.tab.id, item: i });
    }
    if (archived.length) {
      plan.push({ key: "a:head", head: "a", n: archived.length });
      if (this.archivedOpen) for (const i of archived) plan.push({ key: i.tab.id, item: i });
    }
    if (this.hovered && !plan.some((p) => p.key === this.hovered)) this.hovered = null; // it left from under the pointer
    this.slide.plan(plan.map((p) => p.key), 4, cx); // rows and headers carry my(2)
    // This block takes whatever height Working leaves (layout weight). Share the height its rows want
    // (measured, estimates until then, each with my(2)), so zerdr-agents grows only into spare room.
    const est = (p) => this.slide.h.get(p.key) ?? (p.head ? 26 : ROW_PX);
    const want = Math.ceil(HEAD_PX + LIST_PAD + plan.reduce((n, p) => n + est(p) + 4, 0));
    if (want !== shared("threads.px")) setShared("threads.px", want);
    const rows = plan.map((p) => p.head === "m" ? this.machineHead(t, p.machine, p.n, p.key)
      : p.head === "n" ? this.asksHead(t, p.n, p.key) : p.head === "a" ? this.archivedHead(t, p.n, p.key) : this.row(t, p.item, shownTab));
    if (q && !order.length && !archived.length) {
      rows.length = 0;
      rows.push(v_flex().flex_none().mx(8).my(18).p(14).gap(8).rounded(10).border(1).border_dashed().border_color(t.input)
        .text_size(13).text_color(t.muted)
        .child(div().child(`No threads match “${this.input.value().trim()}”.`))
        .child(div().id("empty-clear").text_color(t.accent).cursor_pointer().hover((s) => s.underline())
          .on_click((_e, cx) => this.clearSearch(cx)).child("Clear search")));
    }

    // Header: a search field (a quiet filled control; its ring brightens on hover), then new project
    // (a space) and new thread as ghost buttons.
    const field = h_flex().id("search").relative().flex_1().min_w(0).h(30).pl(9).pr(4).gap(8).items_center().rounded(7)
      .bg("#FFFFFF06").border(1).border_color(HAIR).hover((s) => s.border_color("#FFFFFF1A"))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_key_down((e, cx) => { if (e.key === "escape" && this.q) { cx.stop_propagation(); this.clearSearch(cx); } })
      .child(svg(`${ICONS}/search.svg`).size(14).flex_none().text_color(t.dim))
      .child(Input.new(this.input).flex_1().h_full().text_size(13).text_color(t.foreground))
      .when(Boolean(q), (el) => el.child(div().id("search-clear").size(20).flex_none().flex().items_center().justify_center().rounded(5)
        .text_color(t.dim).cursor_pointer().hover((s) => s.bg("#FFFFFF14").text_color(t.foreground))
        .tooltip("Clear search (Esc)")
        .on_click((_e, cx) => this.clearSearch(cx))
        .child(svg(`${ICONS}/x.svg`).size(12))));
    const search = h_flex().gap(2).items_center()
      .child(field)
      // New project: a dialog for its name and, optionally, its folder (mods/zerdr-new-project).
      .child(this.hbtn("new-space", "folder-plus", "New project",
        () => openOverlay({ mod: "zerdr-new-project", kind: "dialog", width: 340, height: 236 })))
      .child(this.hbtn("zerdr-new-thread", "square-pen", "New thread (Ctrl+Shift+T)",
        () => openOverlay({ mod: "zerdr-new-thread", kind: "dialog", width: 540, height: 400, props: { space: focused()?.space } })));

    return v_flex().id("root").size_full().min_h(0).bg(t.chrome).text_size(13)
      .child(div().flex_none().mx(8).mt(8).mb(6).child(search))
      .child(v_flex().relative().flex_1().min_h(0)
        .child(v_flex().id("threads-list").size_full().px(8).pt(4).pb(FADE_PX).overflow_y_scrollbar().track_scroll(this.reveal.scroll)
          .child(v_flex().relative().flex_none().w_full()
            .child(this.slide.ride(div().id("glide-shift"), shownTab).absolute().left(0).size_full().child(this.glide.el(this.slide, shownTab, 2, SEL, cx)))
            .children(rows))
          .child(this.reveal.marker(this.slide, shownTab, 6, cx)))
        .child(edge(t.chrome)));
  }
}
