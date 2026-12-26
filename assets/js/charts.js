import { escapeHtml, fmtDate } from './utils.js';

/** Pass/fail timeline: one block per run, red string through the flips. */
export function timelineSVG(runs, width=720, height=86){
  if(!runs.length) return '<p class="muted">No runs on file.</p>';
  const pad=14, inner=width-pad*2;
  const x=i=>runs.length===1?width/2:pad+(i/(runs.length-1))*inner;
  const yPass=26, yFail=height-26;
  const pts=runs.map((r,i)=>`${x(i).toFixed(1)},${r.status==='pass'?yPass:yFail}`).join(' ');
  const blocks=runs.map((r,i)=>{
    const cx=x(i), cy=r.status==='pass'?yPass:yFail;
    return `<g><title>${escapeHtml(fmtDate(r.date))} · ${escapeHtml(r.runId)} · ${r.status}${r.duration?` · ${r.duration}s`:''}</title>`
      +`<rect x="${(cx-5).toFixed(1)}" y="${cy-5}" width="10" height="10" class="tl-${r.status}"/></g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Pass fail timeline, ${runs.filter(r=>r.status==='fail').length} failures in ${runs.length} runs">`
    +`<line x1="${pad}" y1="${yPass}" x2="${width-pad}" y2="${yPass}" class="tl-rail"/><line x1="${pad}" y1="${yFail}" x2="${width-pad}" y2="${yFail}" class="tl-rail"/>`
    +`<text x="${pad}" y="12" class="tl-label">PASS</text><text x="${pad}" y="${height-4}" class="tl-label">FAIL</text>`
    +`<polyline points="${pts}" class="tl-string"/>${blocks}</svg>`;
}

/** Daily failure-rate trend with area under the string. */
export function trendSVG(days, width=720, height=220){
  if(days.length<2) return '<p class="muted">Need runs on at least two different days to draw a trend.</p>';
  const padL=38,padR=12,padT=16,padB=30, iw=width-padL-padR, ih=height-padT-padB;
  const maxRate=Math.max(0.1,...days.map(d=>d.failRate));
  const x=i=>padL+(i/(days.length-1))*iw;
  const y=v=>padT+ih-(v/maxRate)*ih;
  const pts=days.map((d,i)=>`${x(i).toFixed(1)},${y(d.failRate).toFixed(1)}`).join(' ');
  const area=`${padL},${padT+ih} ${pts} ${x(days.length-1)},${padT+ih}`;
  const grid=[0,0.5,1].map(f=>{
    const v=maxRate*f;
    return `<line x1="${padL}" y1="${y(v)}" x2="${width-padR}" y2="${y(v)}" class="tl-rail"/><text x="4" y="${y(v)+4}" class="tl-label">${Math.round(v*100)}%</text>`;
  }).join('');
  const dots=days.map((d,i)=>`<circle cx="${x(i).toFixed(1)}" cy="${y(d.failRate).toFixed(1)}" r="3.5" class="trend-dot"><title>${escapeHtml(d.day)}: ${d.fails}/${d.total} failed (${Math.round(d.failRate*100)}%), ${d.failingTests} test(s) failing</title></circle>`).join('');
  const labels=[0,Math.floor((days.length-1)/2),days.length-1]
    .map(i=>`<text x="${x(i).toFixed(1)}" y="${height-8}" text-anchor="middle" class="tl-label">${escapeHtml(days[i].day.slice(5))}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Daily failure rate trend">${grid}`
    +`<polygon points="${area}" class="trend-area"/><polyline points="${pts}" class="tl-string"/>${dots}${labels}</svg>`;
}

/** Horizontal bars, hand-drawn feel: solid ink, value at the end. */
export function barChartSVG(rows, {value, label, unit='', width=720}={}){
  if(!rows.length) return '<p class="muted">Nothing to chart yet.</p>';
  const rowH=30, height=rows.length*rowH+10, labelW=230, barMax=width-labelW-90;
  const max=Math.max(...rows.map(value),0.0001);
  const body=rows.map((r,i)=>{
    const v=value(r), w=Math.max(2,(v/max)*barMax), y=8+i*rowH;
    const name=label(r); const short=name.length>30?name.slice(0,29)+'…':name;
    return `<text x="0" y="${y+15}" class="bar-label">${escapeHtml(short)}</text>`
      +`<rect x="${labelW}" y="${y+3}" width="${w.toFixed(1)}" height="15" class="bar-fill"/>`
      +`<text x="${labelW+w+8}" y="${y+15}" class="bar-value">${v.toFixed(1)}${escapeHtml(unit)}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Bar chart">${body}</svg>`;
}
