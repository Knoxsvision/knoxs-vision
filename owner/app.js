'use strict';
// Knoxs Owner for the phone. It only talks to the same server functions as the Windows program; the server lets in the owner account alone.
if (top !== self) { document.documentElement.hidden = true; throw new Error('framed'); }
const API = 'https://ibphmgjccietwtnapbpc.supabase.co/rest/v1/rpc/', KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlicGhtZ2pjY2lldHd0bmFwYnBjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNjc5ODcsImV4cCI6MjExMjk0Mzk4N30.52PyC2Edmvs4Vvw4eWRkchIu6IKtQw27lYoYYPyYrmo';
const $ = s => document.querySelector(s), num = v => Number(v) || 0;
const mem = {}, st = { get: k => { try { return localStorage.getItem(k) ?? mem[k] ?? ''; } catch (e) { return mem[k] || ''; } }, set: (k, v) => { mem[k] = v; try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } } };
let dev = st.get('ko-dev'); if (!/^phone-[0-9a-f]{40}$/.test(dev)) { dev = 'phone-' + [...crypto.getRandomValues(new Uint8Array(20))].map(x => x.toString(16).padStart(2, '0')).join(''); st.set('ko-dev', dev); }
let tok = st.get('ko-tok'), data = null, last = -1, ticks = null, code = '', after = 0, tab = 'home', busy = false, known = null;

// text always goes in as text, never as HTML: names and messages are written by customers
function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k != null) e.append(k); return e; }
async function call(fn, args) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(API + fn, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 404) return { missing: true }; return r.ok ? await r.json() : null; }
  catch (e) { return null; } finally { clearTimeout(t); }
}
const me = more => Object.assign({ p_token: tok, p_device: dev }, more);
const ago = s => { s = num(s); return s < 60 ? 'עכשיו' : s < 120 ? 'לפני דקה' : s < 3600 ? `לפני ${Math.floor(s / 60)} דקות` : s < 7200 ? 'לפני שעה' : s < 86400 ? `לפני ${Math.floor(s / 3600)} שעות` : s < 172800 ? 'לפני יום' : `לפני ${Math.floor(s / 86400)} ימים`; };
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 5000); }
function ask(q) { return new Promise(ok => { const d = $('#ask'); let v = false; $('#aq').textContent = q; $('#ay').onclick = () => { v = true; d.close(); }; $('#an').onclick = () => d.close(); d.onclose = () => ok(v); d.showModal(); $('#an').focus(); }); }

// ---- sign in ----
function show() { $('#login').hidden = !!tok; $('#app').hidden = !tok; }
function gone(msg) { tok = ''; st.set('ko-tok', ''); data = ticks = known = null; last = -1; code = ''; for (const s of ['#t-home', '#t-tick', '#t-check', '#log']) $(s).replaceChildren(); $('#le').textContent = msg || ''; show(); }
$('#lf').onsubmit = async e => {
  e.preventDefault(); const b = $('#lb'); if (b.disabled) return; b.disabled = true; $('#le').textContent = '';
  const r = await call('kx_owner_login', { p_user: $('#lu').value.trim(), p_pass: $('#lp').value, p_device: dev }); b.disabled = false; $('#lp').value = '';
  if (r && r.ok) { tok = r.token; st.set('ko-tok', tok); $('#lu').value = ''; show(); hello(); pull(); }
  else $('#le').textContent = !r || r.missing ? 'אין חיבור לשרת. נסה שוב.' : /Too many/.test(r.error) ? 'יותר מדי ניסיונות. חכה 10 דקות.' : 'השם או הסיסמה לא נכונים';
};
$('#out').onclick = async () => { if (!await ask('לצאת מהחשבון בטלפון הזה?')) return; call('kx_owner_logout', { p_token: tok }); gone(); };

// ---- live numbers ----
async function pull() {
  if (!tok || busy || document.hidden) return; busy = true; const mine = tok;
  try {
    const [r, t] = await Promise.all([call('kx_owner_data', me({ p_after: -1 })), call('kx_owner_tickets', me())]); if (mine !== tok) return;
    if (r && r.ok === false) return gone('צריך להיכנס שוב.');
    if (!r || r.missing) { $('#net').textContent = 'אין חיבור, מנסה שוב'; return; }
    $('#net').textContent = 'עודכן ' + new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    const fresh = last < 0 ? [] : (r.feed || []).filter(f => f.id > last && !f.team); last = num(r.last); data = r; home();
    const n = fresh.find(f => f.kind === 'register'); if (n) toast('לקוח חדש: ' + n.u);
    if (t && t.ok) news(t.tickets || []); else if (t && t.missing) ticks = null;
    if (tab === 'tick') code ? thread() : list();
  } finally { busy = false; }
}
const waits = t => t.open && (num(t.last_user) > num(t.last_staff) || (t.status === 'pending' && !num(t.last_staff)));
function news(l) {
  const old = known; known = {}; ticks = l; for (const t of l) { known[t.code] = num(t.last_user); if (!old) continue;
    if (!(t.code in old)) { if (t.status === 'pending') toast(`נפתחה כרטיסייה! ${t.u} רוצה ${plan(t)}`); } else if (num(t.last_user) > old[t.code] && !(tab === 'tick' && code === t.code)) toast('הודעה מ-' + t.u); }
  const w = l.filter(waits).length; $('#badge').hidden = !w; $('#badge').textContent = w;
}
const KIND = { login: 'נכנס לאפליקציה', register: 'לקוח חדש, פתח חשבון', order: 'פתח כרטיסייה', payment: 'כרטיסייה טופלה', ticket: 'כרטיסייה נלקחה לטיפול', blocked: 'ניסיון שנחסם', ban: 'קיבל באן', premium_on: 'קיבל Pro', premium_off: 'ירד מ-Pro', make_staff: 'שינוי בצוות' };
const box = (n, s) => el('div', 'c', el('b', 'n', String(n)), el('small', '', s));
function home() {
  const s = data.stats, on = (data.online || []).filter(o => o.plan !== 'owner' && o.plan !== 'staff').map(o => o.u + (o.plan === 'pro' ? ' (Pro)' : '')), days = s.days || [], mx = Math.max(1, ...days.map(d => num(d.n)));
  const bars = el('div', 'c bars'); bars.setAttribute('role', 'img'); bars.setAttribute('aria-label', 'כניסות ב-7 ימים: ' + days.map(d => d.d + ' ' + d.n).join(', '));
  for (const d of days) { const i = el('i'); i.style.height = num(d.n) / mx * 72 + 'px'; bars.append(el('div', '', el('b', '', String(d.n)), i, d.d)); }
  const feed = el('div', 'c'); for (const f of (data.feed || []).filter(f => !f.team || f.kind !== 'login').slice(0, 15)) feed.append(el('div', 'row', el('i', 'dot' + (f.kind === 'register' || f.kind === 'order' ? ' new' : f.kind === 'blocked' || f.kind === 'ban' ? ' bad' : '')), el('div', '', el('bdi', '', f.u || '?'), el('br'), el('span', '', KIND[f.kind] || f.kind)), el('time', '', ago(f.ago)))); if (!feed.children.length) feed.append(el('div', 'empty', 'עוד אין פעילות'));
  $('#t-home').replaceChildren(el('div', 'hero', el('span', '', 'מחוברים עכשיו'), el('strong', '', String(s.online)), el('p', '', on.length ? on.slice(0, 12).join(', ') : 'כרגע אין לקוחות מחוברים')),
    el('div', 'grid', box(s.today, 'נכנסו היום'), box(s.today_new, 'חדשים היום'), box(s.yesterday, 'נכנסו אתמול'), box(s.users, 'רשומים'), box(s.pro, 'עם Pro'), box(`${s.votes}/${s.goal}`, 'הצבעות')), el('h2', '', 'כמה נכנסו, 7 ימים'), bars, el('h2', '', 'מה קרה לאחרונה'), feed);
}

// ---- Knoxs: answers only with numbers that the server gave ----
const people = n => n === 0 ? 'אף אחד' : n === 1 ? 'אדם אחד' : n + ' אנשים', cust = n => n === 0 ? 'אין לקוחות חדשים' : n === 1 ? 'לקוח חדש אחד' : n + ' לקוחות חדשים';
const HELP = 'אפשר לשאול אותי:\n- כמה נכנסו היום, אתמול או השבוע?\n- מי מחובר עכשיו?\n- כמה לקוחות חדשים יש?\n- כמה הצבעות יש?\n- יש כרטיסיות פתוחות?\n- באיזו גרסה אנשים?\n- לכתוב שם משתמש, ואגיד אם יש לו Pro ומתי נכנס.\n- תעשה בדיקה חשודה.';
const today = s => { const n = num(s.today), w = num(s.today_new); return n === 0 ? 'היום עוד לא נכנסו לקוחות.' : 'היום ' + (n === 1 ? 'נכנס אדם אחד' : `נכנסו ${n} אנשים`) + ' לאפליקציה' + (w === 0 ? '.' : w === 1 ? ', ואחד מהם חדש.' : `, מתוכם ${w} חדשים.`); };
const summary = s => `${today(s)}\nמחוברים עכשיו: ${s.online}\nאתמול נכנסו: ${s.yesterday}\nבסך הכול רשומים: ${s.users}, מהם ${s.pro} עם Pro\nהצבעות: ${s.votes} מתוך ${s.goal}\nכרטיסיות שמחכות: ${s.orders}`;
async function answer(raw) {
  const q = ' ' + raw.toLowerCase().replace(/['"\u05F3\u05F4]/g, '').replace(/קנוקס|knoxs/g, ' ').replace(/[?!.,;:()\-\u05BE]/g, ' ').replace(/\s+/g, ' ').trim() + ' ', has = (...w) => w.some(x => q.includes(x)), who = raw.match(/[A-Za-z0-9_.]{3,20}/);
  if (has('חשוד', 'אבטח', 'פריצ', 'פרצ', 'האק', 'סריק', 'בדיקה', 'בדיקות') || (has('תבדוק') && !who)) { const c = await scan(); return c ? (c.bad.length ? 'מצאתי משהו לבדוק:\n- ' + c.bad.join('\n- ') : 'הכול נראה תקין. לא מצאתי דברים חשודים.') : 'לא הצלחתי לבדוק עכשיו. נסה שוב.'; }
  if (who && !/^\d+(\.\d+)*$/.test(who[0]) && !['pro', 'vision', 'owner', 'premium', 'online'].includes(who[0].toLowerCase())) { const r = await call('kx_owner_user', me({ p_name: who[0] })); if (!r || !r.ok) return 'לא הצלחתי לבדוק את זה עכשיו. נסה שוב עוד רגע.'; if (!r.found) return `אין משתמש בשם ${who[0]}.`; return `${r.u}\nמסלול: ${r.role === 'owner' ? 'בעלים' : r.role === 'staff' ? 'צוות' : r.pro ? 'Pro' : 'חינם'}${r.banned ? '\nחסום (באן)' : ''}\n${r.online ? 'מחובר עכשיו' : 'נראה לאחרונה: ' + (r.seen || 'עוד לא')}\nנרשם: ${r.created}\nכניסות: ${r.logins}`; }
  if (has('מה אתה יודע', 'מה אתה יכול', 'עזרה', 'מה לשאול', 'מה אפשר')) return HELP;
  if (has('תודה', 'אלוף', 'מלך', 'כל הכבוד', 'אחלה')) return 'בכיף! אני כאן.';
  if (!data) return 'אין לי כרגע חיבור לשרת, אז אני לא יכול לתת לך מספר אמיתי.';
  const s = data.stats, yes = has('אתמול'), wk = has('שבוע', '7 ימים');
  if (has('הצבע', 'הצביע', 'קולות')) return `יש ${s.votes} הצבעות מתוך ${s.goal}.` + (num(s.votes) >= num(s.goal) ? ' הגענו ליעד. Pro עדיין סגור עד שתאשר.' : ` חסרות עוד ${num(s.goal) - num(s.votes)}.`);
  if (has('כרטיס', 'טיקט', 'פניות', 'פנייה', 'תשלום', 'קנה', 'קנו')) return num(s.orders) === 0 ? 'אין כרטיסיות שמחכות לך.' : num(s.orders) === 1 ? 'כרטיסייה אחת מחכה לך.' : s.orders + ' כרטיסיות מחכות לך.';
  if (has(' pro ', 'פרו', 'פרימיום', 'מנוי')) return num(s.pro) === 0 ? 'כרגע אין לקוחות עם Pro.' : `ל-${s.pro} מתוך ${s.users} המשתמשים יש Pro.`;
  if (has('גרס', 'גירס', 'עדכון', 'מעודכנ')) return (s.versions || []).length ? 'גרסאות שנכנסו איתן ב-3 הימים האחרונים:\n' + s.versions.slice(0, 6).map(v => v.v + ': ' + v.n).join('\n') : 'אף אחד לא נכנס ב-3 הימים האחרונים.';
  if (has('מחובר', 'עכשיו', 'אונליין', 'online', 'כרגע')) { const o = (data.online || []).filter(x => x.plan !== 'owner' && x.plan !== 'staff').map(x => x.u); return o.length ? (o.length === 1 ? 'לקוח אחד מחובר' : o.length + ' לקוחות מחוברים') + ' עכשיו:\n' + o.slice(0, 12).join(', ') : 'כרגע אין לקוחות מחוברים.'; }
  if (has('חדש', 'נרשמ', 'הרשמ')) return (yes ? 'אתמול: ' + cust(num(s.yesterday_new)) : wk ? 'ב-7 הימים האחרונים: ' + cust(num(s.week_new)) : 'היום: ' + cust(num(s.today_new))) + '.';
  if (has('סיכום', 'תסכם', 'מה קורה', 'מצב', 'מה נשמע', 'דוח')) return summary(s);
  if (yes) return `אתמול נכנסו לאפליקציה ${people(num(s.yesterday))}.`; if (wk) return `ב-7 הימים האחרונים נכנסו ${people(num(s.week))}.`;
  if (has('רשומים', 'סך הכל', 'בסך', 'יש לנו') && !has('היום', 'נכנס')) return `רשומים אצלנו ${s.users} משתמשים, בלי הצוות.`;
  if (has('כמה', 'נכנס', 'כניס', 'היום', 'אנשים', 'לקוחות', 'היי', ' הי ', 'שלום', 'אהלן')) return today(s);
  return 'את זה אני עוד לא יודע לענות, ולא רוצה להמציא. ' + HELP;
}
const bubble = (t, mine, time) => el('div', 'm' + (mine ? ' me' : ''), t, time ? el('small', '', time) : null);
function put(t, mine) { $('#log').append(bubble(t, mine)); if (tab === 'chat') scrollTo(0, document.body.scrollHeight); }
async function talk(t) { t = t.trim(); if (!t) return; put(t, true); put(await answer(t), false); }
$('#cf').onsubmit = e => { e.preventDefault(); const i = $('#ci'), v = i.value; i.value = ''; talk(v); };
for (const c of ['סיכום', 'מי מחובר עכשיו?', 'כמה חדשים היום?', 'כמה הצבעות יש?', 'תעשה בדיקה חשודה']) { const b = el('button', '', c); b.type = 'button'; b.onclick = () => talk(c); $('#chips').append(b); }
function hello() { if (!$('#log').children.length) put('היי! אני Knoxs. מה תרצה לדעת?\nאפשר גם לכתוב שם של משתמש.', false); }

// ---- the check ----
const CK = { fails: ['סיסמאות שגויות', w => 'הרבה סיסמאות שגויות ב-24 שעות: ' + w], network: ['ניסיונות על כמה חשבונות', () => 'מאותה רשת ניסו להיכנס לכמה חשבונות שונים'], manyaccounts: ['הרבה חשבונות במחשב אחד', w => '3 חשבונות או יותר מאותו מחשב: ' + w], manypcs: ['חשבון בכמה מחשבים', w => 'חשבון שנכנס מ-3 מחשבים או יותר השבוע: ' + w], ownerpcs: ['המכשירים שלך', w => `החשבון שלך נפתח מ-${w} מכשירים השבוע. המחשב והטלפון שלך הם 2. אם יש יותר, תבדוק`], pronoorder: ['Pro בלי כרטיסייה', w => 'יש Pro בלי כרטיסייה מאושרת: ' + w + '. אם נתת לו במתנה, הכול בסדר'], team: ['מי בצוות', w => 'חוץ ממך יש בצוות: ' + w], blocked: ['ניסיונות שנחסמו', w => 'מחשב חסום ניסה להיכנס: ' + w], signups: ['הרבה הרשמות', w => w + ' חשבונות נפתחו בשעה האחרונה'] };
async function scan() { const r = await call('kx_owner_check', me()); if (r && r.ok === false) { gone('צריך להיכנס שוב.'); return null; } if (!r || !r.ok) return null; const bad = []; const rows = r.checks.map(c => { const d = CK[c.k] || [c.k, w => w], w = (c.who || []).join(', '), n = (c.who || []).length > 0 && !(c.k === 'ownerpcs' && num(c.who[0]) <= 2); if (n) bad.push(d[1](w)); return [d[0], n ? d[1](w) : 'תקין', n]; }); return { at: r.at, rows, bad }; }
async function check() {
  const s = $('#t-check'), b = el('button', 'btn', 'בדיקה עכשיו'); b.type = 'button'; b.onclick = check; s.replaceChildren(el('div', 'empty', 'בודק...')); const r = await scan(); if (!tok) return;
  if (!r) return s.replaceChildren(el('div', 'empty', 'לא הצלחתי לבדוק. אין חיבור לשרת.'), b);
  const c = el('div', 'c'); for (const [n, t, bad] of r.rows) c.append(el('div', 'row', el('i', 'dot ' + (bad ? 'bad' : 'ok')), el('div', '', el('bdi', '', n), el('br'), el('span', '', t))));
  s.replaceChildren(el('h2', '', r.bad.length ? `${r.bad.length === 1 ? 'דבר אחד' : r.bad.length + ' דברים'} שכדאי לבדוק` : 'הכול נראה תקין'), c, el('p', 'empty', 'נבדק ב-' + r.at + '. הבדיקה רק קוראת, ולא משנה כלום.'), b);
}

// ---- tickets ----
const plan = t => (t.plan === 'year' ? 'Pro לשנה' : t.plan === 'month' ? 'Pro לחודש' : 'Pro') + `, ${t.amount} ₪`, state = t => t.status === 'approved' ? 'אושרה, Pro פתוח' : t.status === 'rejected' ? (t.open ? 'נדחתה' : 'סגורה') : waits(t) ? 'מחכה לתשובה שלך' : 'מחכה ללקוח';
function list() {
  const s = $('#t-tick'); code = ''; if (!ticks) return s.replaceChildren(el('div', 'empty', 'הכרטיסיות עוד לא פעילות בשרת. הן ייפתחו כאן לבד אחרי העדכון.')); if (!ticks.length) return s.replaceChildren(el('div', 'empty', 'עוד אין כרטיסיות.'));
  s.replaceChildren(...ticks.map(t => { const b = el('button', 'c tk' + (waits(t) ? ' w' : ''), el('div', 'row', el('bdi', '', t.u), el('span', '', plan(t)), el('time', '', ago(t.ago))), el('p', '', waits(t) && t.last_text ? t.last_text : state(t))); b.type = 'button'; b.onclick = () => { code = t.code; after = 0; s.replaceChildren(); thread(); }; return b; }));
}
let loading = false;
async function thread() {
  const t = (ticks || []).find(x => x.code === code), s = $('#t-tick'); if (!t) return list(); const sig = t.status + t.open;
  if (!$('#thread') || s.dataset.sig !== sig + code) {
    const draft = $('#ti') ? $('#ti').value : ''; s.dataset.sig = sig + code; after = 0; const back = el('button', 'back', '→ כל הכרטיסיות'), acts = el('div', 'acts'), log = el('div'); log.id = 'thread'; back.type = 'button'; back.onclick = list;
    const add = (n, a, g) => { const b = el('button', 'btn' + (g ? ' g' : ''), n); b.type = 'button'; b.onclick = () => act(t, a); acts.append(b); }; if (t.status === 'pending') { add('אישור', 'approve'); add('דחייה', 'reject', 1); } if (t.open) add('סגירה', 'close', 1);
    const f = el('form', 'say'), i = el('input'); i.id = 'ti'; i.maxLength = 500; i.placeholder = 'תשובה ל-' + t.u; i.setAttribute('aria-label', i.placeholder); i.value = draft; f.append(i, el('button', 'btn', 'שלח'));
    f.onsubmit = async e => { e.preventDefault(); const v = i.value.trim(); if (!v) return; i.value = ''; const r = await call('kx_owner_say', me({ p_code: code, p_text: v })); if (!r || !r.ok) { i.value = i.value || v; toast('ההודעה לא נשלחה. נסה שוב.'); } else thread(); };
    s.replaceChildren(back, el('h2', '', t.u), el('p', '', `${plan(t)} · ${state(t)}${t.online ? ' · מחובר עכשיו' : ''}`), acts, log); if (t.open) s.append(f);
  }
  if (loading) return; loading = true; const c = code, r = await call('kx_owner_chat', me({ p_code: c, p_after: after })); loading = false; if (c !== code || !r || !r.ok) return;
  for (const m of r.messages || []) if (num(m.id) > after) { after = num(m.id); $('#thread').append(bubble(m.body, m.from_staff, m.time)); scrollTo(0, document.body.scrollHeight); } if (!$('#thread').children.length) $('#thread').append(el('div', 'empty', 'עוד אין הודעות. אפשר לכתוב ראשון.')); else if (after) $('#thread .empty')?.remove();
}
async function act(t, a) {
  const q = a === 'approve' ? `לפתוח ל-${t.u} ${plan(t)}?\n\nתאשר רק אחרי שראית בעצמך שהכסף הגיע. צילום מסך קל לזייף.` : a === 'reject' ? `לדחות את הכרטיסייה של ${t.u}?` : `לסגור את הכרטיסייה של ${t.u}?` + (t.status === 'pending' ? '\nPro לא ייפתח לו.' : '');
  if (!await ask(q)) return; const r = await call('kx_owner_act', me({ p_code: t.code, p_action: a })); toast(r && r.ok ? (a === 'approve' ? 'Pro נפתח ל-' + t.u : 'בוצע') : r && /already/.test(r.error || '') ? 'הכרטיסייה כבר טופלה' : 'לא בוצע. נסה שוב.'); pull();
}

// ---- tabs ----
function go(t) { tab = t; for (const n of ['home', 'chat', 'tick', 'check']) $('#t-' + n).hidden = n !== t; document.querySelectorAll('nav button').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); scrollTo(0, t === 'chat' ? document.body.scrollHeight : 0); if (t === 'tick') list(); if (t === 'check') check(); }
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.t));
show(); go('home'); if (tok) { hello(); $('#t-home').append(el('div', 'empty', 'טוען...')); } pull(); setInterval(pull, 8000); document.addEventListener('visibilitychange', pull);
