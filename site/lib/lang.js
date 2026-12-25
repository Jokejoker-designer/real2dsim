// The two languages of the page. T('tiếng Việt', 'English') gives the one that is on. Each thread and the server have their own setting.
let L = 'vi';
export const setLang = l => { L = l === 'en' ? 'en' : 'vi'; }, lang = () => L, T = (vi, en) => L === 'en' ? en : vi;
/** Runs f, which must not wait for anything, in one language. For the server, where requests of both kinds mix. */
export const inLang = (l, f) => { const was = L; setLang(l); try { return f(); } finally { L = was; } };
export const dec = v => T(String(v).replace('.', ','), String(v)), num = (v, d = 1) => dec((+v).toFixed(d)), many = n => n.toLocaleString(T('vi-VN', 'en-US'));
export const named = g => T(g.name, g.name_en || g.name), noted = g => T(g.note, g.note_en || g.note) || '';
