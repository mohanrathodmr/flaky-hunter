export const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const pct = (n, d=1) => `${(n*100).toFixed(d)}%`;
export const fmtDate = (iso) => { const d=new Date(iso); return Number.isNaN(d.getTime()) ? String(iso||'—') : d.toISOString().slice(0,10); };
export const fmtNum = (n, d=1) => Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:d,minimumFractionDigits:d});
export function download(name, text, type='text/plain'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type}));
  a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),500);
}
export async function copyText(text){
  if(navigator.clipboard?.writeText){ await navigator.clipboard.writeText(text); return true; }
  const ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta);
  ta.select(); document.execCommand('copy'); ta.remove(); return true;
}
// Deterministic PRNG (mulberry32) so sample data is identical on every load.
export function seededRandom(seed=42){
  let a=seed>>>0;
  return function(){ a|=0; a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; };
}
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'test';
