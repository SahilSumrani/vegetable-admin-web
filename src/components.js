const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
export function metric(label,value){const c=el('section',null,'card');c.append(el('strong',value,'metric-value'),el('span',label,'muted'));return c}
export function table(headers,rows){const wrap=el('div',null,'table-wrap card'),t=el('table'),h=el('tr');for(const x of headers)h.append(el('th',x));const head=el('thead');head.append(h);t.append(head);const body=el('tbody');for(const row of rows){const tr=el('tr');for(const x of row)tr.append(el('td',x));body.append(tr)}t.append(body);wrap.append(t);if(!rows.length)wrap.append(el('p','No data for this period.'));return wrap}
export function chart(rows){
 const c=el('section',null,'card chart');c.append(el('h2','Orders over time'));
 if(!rows.length){c.append(el('p','No orders for this period.'));return c}
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 600 160');svg.setAttribute('role','img');svg.setAttribute('aria-label','Daily order counts');
 const max=Math.max(1,...rows.map(r=>Number(r.orders))),step=560/rows.length;
 const line=document.createElementNS(ns,'path');line.setAttribute('d','M20 130 H580');line.setAttribute('stroke','#cbd5ce');svg.append(line);
 rows.forEach((r,i)=>{const bar=document.createElementNS(ns,'rect'),h=100*Number(r.orders)/max,w=Math.min(42,step*.65);
 for(const [k,v] of Object.entries({x:20+i*step+(step-w)/2,y:130-h,width:w,height:h,rx:3,fill:'#25845a'}))bar.setAttribute(k,v);
 const title=document.createElementNS(ns,'title');title.textContent=r.bucket+': '+r.orders;bar.append(title);svg.append(bar);
 if(rows.length<=10){const label=document.createElementNS(ns,'text');label.setAttribute('x',20+(i+.5)*step);label.setAttribute('y',150);label.setAttribute('text-anchor','middle');label.setAttribute('font-size','10');label.textContent=String(r.bucket).slice(5);svg.append(label)}
 });c.append(svg,el('p',rows[0].bucket+' – '+rows.at(-1).bucket,'muted'));return c
}
