// 诊断问卷前台：题目与规则从 Worker 载入（前台、后台、伺服器共用同一份 questions.js）。
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API = LOCAL ? "http://localhost:8787" : "https://diagnosis-intake.cht8987.workers.dev";
const DRAFT_KEY = "diagnosis-draft-v1";
const WA = "https://wa.me/60126824349";

const d = document.documentElement;
const lang = () => (d.getAttribute("data-l") === "en" ? "en" : "zh");
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
}
// 同一段字放中英两份，切语言只靠 CSS
const bi = (x) => (x && typeof x === "object" ? [el("span", { class: "zh" }, x.zh), el("span", { class: "en" }, x.en || x.zh)] : [String(x ?? "")]);

const ERR = {
  required: { zh: "这题要填", en: "Please answer this" },
  email: { zh: "Email 格式不对", en: "Please check the email address" },
  tel: { zh: "请填可以联系的号码", en: "Please enter a number I can reach" },
  option: { zh: "请重新选择", en: "Please choose again" },
  other_empty: { zh: "选了「其他」，请写一下是什么", en: "You chose “Other”, please describe it" },
  too_long: { zh: "字数太多了，请精简一点", en: "That's a bit long, please shorten it" },
  slot_or_other: { zh: "请选一个时段，或在下面写方便的时间", en: "Pick a time, or tell me what works below" },
  format: { zh: "时段不对，请重新选", en: "Please pick the time again" },
  closed_day: { zh: "这天不开放，请重新选", en: "That day isn't available, please pick again" },
  closed_time: { zh: "这个时段不开放，请重新选", en: "That time isn't available, please pick again" },
  too_soon: { zh: "这个时段太近了，请选晚一点的", en: "That's too soon, please pick a later time" },
  too_far: { zh: "这个时段太远了，请选近一点的", en: "That's too far ahead, please pick an earlier time" },
  taken: { zh: "这个时段刚被约走了，请换一个", en: "Someone just took that time, please pick another" },
};

let Q, R, answersCache = {};

async function boot() {
  try {
    [Q, R] = await Promise.all([import(`${API}/questions.js`), import(`${API}/rules.js`)]);
  } catch (e) {
    $("form").replaceChildren(el("p", { class: "form-msg" }, ...bi({ zh: "问卷暂时载入不了，请稍后再试，或直接 WhatsApp 我。", en: "The questionnaire couldn't load. Please try again later, or WhatsApp me." })), el("p", {}, el("a", { class: "btn", href: WA }, "WhatsApp +60 12-682 4349")));
    return;
  }
  buildChips();
  buildForm();
  restoreDraft();
  if (!cal.month) renderCal();
  refreshVisibility();
}

function buildChips() {
  const chips = Q.SECTIONS.map((s, i) => el("a", { href: `#s${i + 1}` }, `${String(i + 1).padStart(2, "0")} `, ...bi(s.t)));
  chips.push(el("span", { class: "note" }, ...bi({ zh: "回答只有我看得到", en: "Only I see your answers" })), el("span", { class: "note" }, ...bi({ zh: "标 * 为必填", en: "* required" })));
  $("chips").replaceChildren(...chips);
}

function fieldNode(f) {
  const kids = [el("span", { class: "label", id: `l-${f.id}` }, ...bi(f.l), f.opt || f.type === "slot" ? null : el("span", { class: "req", "aria-hidden": "true" }, "*"))];
  if (f.h) kids.push(el("span", { class: "hint" }, ...bi(f.h)));
  const ph = (x) => (x && typeof x === "object" ? x[lang()] : x);
  if (["text", "email", "tel"].includes(f.type)) {
    kids.push(el("input", { type: f.type, name: f.id, id: f.id, "aria-labelledby": `l-${f.id}`, autocomplete: { name: "name", email: "email", whatsapp: "tel", company: "organization" }[f.id] || "off", maxlength: Q.LIMITS[f.type] || Q.LIMITS.text, placeholder: ph(f.ph), "data-ph": f.ph && typeof f.ph === "object" ? JSON.stringify(f.ph) : null }));
  } else if (f.type === "textarea") {
    kids.push(el("textarea", { name: f.id, id: f.id, "aria-labelledby": `l-${f.id}`, maxlength: Q.LIMITS.textarea }));
  } else if (f.type === "radio" || f.type === "check") {
    const type = f.type === "radio" ? "radio" : "checkbox";
    const opts = f.o.map((o) => el("label", { class: "opt" }, el("input", { type, name: f.id, value: o.v }), el("span", {}, ...bi(o))));
    if (f.other) opts.push(el("label", { class: "opt" }, el("input", { type, name: f.id, value: "other" }), el("span", {}, ...bi({ zh: "其他", en: "Other" }))));
    kids.push(el("div", { class: "opts", role: f.type === "radio" ? "radiogroup" : "group", "aria-labelledby": `l-${f.id}` }, opts));
    if (f.other) kids.push(el("input", { type: "text", class: "other-input hidden", name: `${f.id}_other`, maxlength: Q.LIMITS.text, "aria-label": "Other" }));
  } else if (f.type === "slot") {
    kids.push(slotCard());
  }
  kids.push(el("p", { class: "err-msg", id: `e-${f.id}`, role: "alert" }));
  return el("div", { class: `field${f.half ? " half" : ""}`, "data-id": f.id }, kids);
}

function buildForm() {
  const form = $("form");
  const secs = Q.SECTIONS.map((s, i) => el("section", { class: "sec", id: `s${i + 1}` },
    el("div", { class: "sec-head" }, el("span", { class: "no" }, String(i + 1).padStart(2, "0")), el("h2", {}, ...bi(s.t)), el("p", {}, ...bi(s.d))),
    el("div", { class: "panel" }, el("div", { class: "fields" }, s.f.map(fieldNode)))));
  const hp = el("div", { class: "hp", "aria-hidden": "true" }, el("label", {}, "Leave empty", el("input", { type: "text", id: "hp-x9", name: "hp_x9", tabindex: "-1", autocomplete: "off" })));
  const submit = el("div", { class: "submit" },
    el("p", { class: "form-msg", id: "form-msg", role: "alert" }),
    el("button", { class: "btn", type: "submit", id: "send" }, ...bi({ zh: "送出问卷，预约通话", en: "Send and book the call" })),
    el("p", { class: "note" }, ...bi({ zh: "你的回答只有我（Elson）看得到，只用来准备这次通话。草稿会自动存在这台装置上。", en: "Only I (Elson) can see your answers, and I use them only to prepare for our call. Your draft is saved on this device as you type." })));
  form.replaceChildren(...secs, hp, submit);
  form.addEventListener("input", onChange);
  form.addEventListener("change", onChange);
  form.addEventListener("submit", onSubmit);
}

function readAnswers() {
  const form = $("form");
  const a = {};
  for (const f of Q.FIELDS) {
    if (f.type === "check") a[f.id] = [...form.querySelectorAll(`input[name="${f.id}"]:checked`)].map((x) => x.value);
    else if (f.type === "radio" || f.type === "slot") a[f.id] = form.querySelector(`input[name="${f.id}"]:checked`)?.value || "";
    else a[f.id] = form.elements[f.id]?.value || "";
    if (f.other) a[`${f.id}_other`] = form.elements[`${f.id}_other`]?.value || "";
  }
  if (!a.slot && answersCache.slot && !cal.loaded[answersCache.slot.slice(0, 7)]) a.slot = answersCache.slot; // 月份还没载入时保留草稿的时段
  return a;
}

function refreshVisibility() {
  const a = readAnswers();
  for (const f of Q.FIELDS) {
    const node = document.querySelector(`.field[data-id="${f.id}"]`);
    node.classList.toggle("hidden", !Q.isVisible(f, a));
    if (f.other) {
      const on = Array.isArray(a[f.id]) ? a[f.id].includes("other") : a[f.id] === "other";
      node.querySelector(".other-input").classList.toggle("hidden", !on);
    }
  }
}

function onChange(e) {
  if (e.target.name === "hp_x9") return;
  refreshVisibility();
  const node = e.target.closest(".field");
  if (node) node.classList.remove("invalid");
  saveDraft();
}

function saveDraft() {
  answersCache = readAnswers();
  try {
    const old = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}");
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ clientId: old.clientId || crypto.randomUUID(), answers: answersCache }));
  } catch {}
}

function restoreDraft() {
  let draft;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { return; }
  const a = draft?.answers;
  if (!a) return;
  answersCache = a;
  const form = $("form");
  for (const f of Q.FIELDS) {
    const v = a[f.id];
    if (f.type === "check" && Array.isArray(v)) v.forEach((x) => { const i = form.querySelector(`input[name="${f.id}"][value="${CSS.escape(x)}"]`); if (i) i.checked = true; });
    else if (f.type === "radio" && v) { const i = form.querySelector(`input[name="${f.id}"][value="${CSS.escape(v)}"]`); if (i) i.checked = true; }
    else if (f.type !== "slot" && form.elements[f.id] && typeof v === "string") form.elements[f.id].value = v;
    if (f.other && form.elements[`${f.id}_other`]) form.elements[`${f.id}_other`].value = a[`${f.id}_other`] || "";
  }
  if (a.slot) { cal.selDate = a.slot.slice(0, 10); cal.month = a.slot.slice(0, 7); renderCal(); }
}

/* ---------- 月历 ---------- */
const cal = { month: null, selDate: null, loaded: {}, days: {} };
const pad = (n) => String(n).padStart(2, "0");

function slotCard() {
  return el("div", { class: "slot-card" },
    el("div", {}, el("div", { class: "cal-head" },
      el("button", { type: "button", class: "cal-nav", id: "cal-prev", "aria-label": "Previous month", onclick: () => moveMonth(-1) }, "‹"),
      el("span", { class: "cal-title", id: "cal-title", "aria-live": "polite" }),
      el("button", { type: "button", class: "cal-nav", id: "cal-next", "aria-label": "Next month", onclick: () => moveMonth(1) }, "›")),
      el("div", { class: "cal-grid", id: "cal-grid" })),
    el("div", {}, el("p", { class: "times-title", id: "times-title" }), el("div", { class: "times", id: "times", role: "radiogroup" }), el("span", { class: "slot-pick", id: "slot-pick" })));
}

function monthBounds() {
  const now = Date.now();
  return { first: R.localDate(now).slice(0, 7), last: R.localDate(now + Q.BOOKING.daysAhead * 86400000).slice(0, 7) };
}

function moveMonth(step) {
  const [y, m] = cal.month.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + step, 1));
  cal.month = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
  cal.selDate = null;
  renderCal();
}

async function loadMonth(month, force) {
  if (cal.loaded[month] && !force) return;
  try {
    const j = await (await fetch(`${API}/api/slots?month=${month}`)).json();
    if (j.ok) { Object.assign(cal.days, j.days); cal.loaded[month] = true; for (const k of Object.keys(cal.days)) if (k.startsWith(month) && !j.days[k]) delete cal.days[k]; }
  } catch {}
}

const MONTHS = { zh: (y, m) => `${y} 年 ${m} 月`, en: (y, m) => `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m - 1]} ${y}` };
const WD = { zh: ["日", "一", "二", "三", "四", "五", "六"], en: ["S", "M", "T", "W", "T", "F", "S"] };

async function renderCal() {
  const b = monthBounds();
  if (!cal.month || cal.month < b.first) cal.month = b.first;
  if (cal.month > b.last) cal.month = b.last;
  const month = cal.month;
  const [y, m] = month.split("-").map(Number);
  $("cal-title").replaceChildren(...bi({ zh: MONTHS.zh(y, m), en: MONTHS.en(y, m) }));
  $("cal-prev").disabled = month <= b.first;
  $("cal-next").disabled = month >= b.last;
  $("times-title").replaceChildren(...bi({ zh: "载入时段中…", en: "Loading times…" }));
  await loadMonth(month);
  if (cal.month !== month) return;
  const grid = $("cal-grid");
  const cells = [0, 1, 2, 3, 4, 5, 6].map((i) => el("span", { class: "cal-wd" }, ...bi({ zh: WD.zh[i], en: WD.en[i] })));
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  for (let i = 0; i < lead; i++) cells.push(el("span"));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let dd = 1; dd <= days; dd++) {
    const date = `${month}-${pad(dd)}`;
    const free = !!cal.days[date]?.length;
    cells.push(el("button", { type: "button", class: `cal-day${free ? " free" : ""}${cal.selDate === date ? " on" : ""}`, disabled: !free, "aria-pressed": cal.selDate === date ? "true" : "false", "aria-label": date, onclick: () => { cal.selDate = date; renderCal(); } }, String(dd)));
  }
  grid.replaceChildren(...cells);
  renderTimes();
}

function renderTimes() {
  const box = $("times");
  const want = answersCache.slot;
  const list = cal.selDate ? cal.days[cal.selDate] || [] : [];
  if (!cal.selDate) $("times-title").replaceChildren(...bi(Object.keys(cal.days).some((k) => k.startsWith(cal.month)) ? { zh: "先在左边点一个日期（绿点＝还有空）", en: "Pick a date first (green dot = times open)" } : { zh: "这个月没有空时段了，看看下个月，或在下面写方便的时间", en: "No open times this month. Try next month, or tell me what works below" }));
  else $("times-title").replaceChildren(...bi({ zh: `${R.fmtSlot(`${cal.selDate} 10:00`, "zh").split("）")[0]}）可约的时段（马来西亚时间）`, en: `Open times on ${R.fmtSlot(`${cal.selDate} 10:00`, "en").split(",")[0]} (Malaysia time)` }));
  box.replaceChildren(...list.map((t) => {
    const v = `${cal.selDate} ${t}`;
    return el("label", { class: "opt" }, el("input", { type: "radio", name: "slot", value: v, checked: want === v }), el("span", {}, t));
  }));
  if (want && cal.loaded[want.slice(0, 7)] && !(cal.days[want.slice(0, 10)] || []).includes(want.slice(11))) answersCache.slot = ""; // 草稿的时段已被约走
  updatePick();
}

function updatePick() {
  const v = $("form").querySelector('input[name="slot"]:checked')?.value || answersCache.slot;
  $("slot-pick").replaceChildren(...(v ? bi({ zh: `已选：${R.fmtSlot(v, "zh")}`, en: `Selected: ${R.fmtSlot(v, "en")}` }) : []));
}
document.addEventListener("change", (e) => { if (e.target.name === "slot") updatePick(); });

/* ---------- 送出 ---------- */
function showErrors(errors) {
  let first = null;
  for (const [id, why] of Object.entries(errors)) {
    const node = document.querySelector(`.field[data-id="${id}"]`);
    if (!node) continue;
    node.classList.add("invalid");
    node.querySelector(".err-msg").replaceChildren(...bi(ERR[why] || ERR.required));
    first ||= node;
  }
  if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function onSubmit(e) {
  e.preventDefault();
  const msg = $("form-msg");
  msg.replaceChildren();
  document.querySelectorAll(".field.invalid").forEach((n) => n.classList.remove("invalid"));
  const answers = readAnswers();
  const { errors } = R.checkAnswers(answers, Date.now());
  if (Object.keys(errors).length) {
    showErrors(errors);
    msg.replaceChildren(...bi({ zh: "还有几题要补，红字标出来了。", en: "A few answers still need attention (marked in red)." }));
    return;
  }
  let clientId;
  try { clientId = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}").clientId; } catch {}
  clientId ||= crypto.randomUUID();
  const btn = $("send");
  btn.disabled = true;
  try {
    const r = await fetch(`${API}/api/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId, lang: lang(), answers, hpField: $("hp-x9").value }), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({}));
    if (j.ok) return done(j, answers);
    if (j.code === "VALIDATION_FAILED" && j.fields) { showErrors(j.fields); msg.replaceChildren(...bi({ zh: "还有几题要补，红字标出来了。", en: "A few answers still need attention (marked in red)." })); }
    else if (j.code === "SLOT_UNAVAILABLE" || j.code === "SLOT_INVALID") {
      answersCache.slot = "";
      await loadMonth(cal.month, true);
      await renderCal();
      showErrors({ slot: j.code === "SLOT_UNAVAILABLE" ? "taken" : j.fields?.slot || "format" });
    } else if (j.code === "RATE_LIMITED") msg.replaceChildren(...bi({ zh: "送出太多次了，请一小时后再试，或直接 WhatsApp 我。", en: "Too many submissions. Please try again in an hour, or WhatsApp me." }));
    else throw new Error(j.code || r.status);
  } catch {
    msg.replaceChildren(...bi({ zh: "送出失败，你的回答还在。请再按一次，或直接 WhatsApp 我（+60 12-682 4349）。", en: "Couldn't send. Your answers are still here: press again, or WhatsApp me (+60 12-682 4349)." }));
  } finally {
    btn.disabled = false;
  }
}

function done(j, answers) {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
  const box = $("done");
  const kids = [el("div", { class: "eyebrow" }, ...bi({ zh: "已收到", en: "Received" })), el("h2", {}, ...bi({ zh: `谢谢，${answers.name}！`, en: `Thank you, ${answers.name}!` }))];
  if (j.booking === "confirmed") {
    kids.push(el("p", {}, ...bi({ zh: "这份问卷之前已经送出，时段也确认了。Google Meet 连结我会另外发给你。", en: "You already sent this and confirmed the time. I'll send the Google Meet link separately." })));
  } else if (j.repeat && j.booking !== "pending" && j.booking !== "none") {
    kids.push(el("p", {}, ...bi({ zh: "这份问卷之前已经送出，但时段已失效。请 WhatsApp 我约时间。", en: "You already sent this, but the time slot has lapsed. Please WhatsApp me to set a time." })));
  } else if (j.booking === "pending") {
    kids.push(el("p", { class: "slot" }, ...bi({ zh: R.fmtSlot(answers.slot, "zh"), en: R.fmtSlot(answers.slot, "en") })));
    kids.push(j.emailSent
      ? el("p", {}, ...bi({ zh: `确认信已寄到 ${answers.email}。请在 24 小时内按信里的按钮确认时段，我再把 Google Meet 连结发给你。没看到信的话，看看垃圾信件夹。`, en: `A confirmation email is on its way to ${answers.email}. Please press the button in it within 24 hours to confirm, and I'll send you the Google Meet link. Can't find it? Check your spam folder.` }))
      : el("p", {}, ...bi({ zh: "时段帮你留着，但确认信没寄出去。请 WhatsApp 我，我直接帮你确认。", en: "Your time is held, but the confirmation email didn't go out. Please WhatsApp me and I'll confirm it for you." })));
  } else {
    kids.push(el("p", {}, ...bi({ zh: "我会在 1 个工作天内 WhatsApp 你，按你写的时间约通话。", en: "I'll WhatsApp you within one working day to set up the call at the time you suggested." })));
  }
  kids.push(el("div", { class: "ctas" }, el("a", { class: "btn", href: WA }, "WhatsApp +60 12-682 4349"), el("a", { class: "btn ghost", href: "../plan/" }, ...bi({ zh: "看价格", en: "See pricing" }))));
  box.replaceChildren(...kids);
  $("main").classList.add("hidden");
  box.classList.remove("hidden");
  scrollTo(0, 0);
}

/* ---------- 语言切换 ---------- */
$("lang").addEventListener("click", () => {
  const l = lang() === "zh" ? "en" : "zh";
  d.setAttribute("data-l", l);
  d.lang = l;
  try { localStorage.setItem("plan-lang", l); } catch {}
  document.querySelectorAll("[data-ph]").forEach((i) => { i.placeholder = JSON.parse(i.dataset.ph)[l] || ""; });
});

boot();
