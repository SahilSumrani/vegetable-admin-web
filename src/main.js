import {initializeApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged} from 'firebase/auth';
import {createClient} from '@supabase/supabase-js';
import './style.css';
const root=document.querySelector('#app');
const env=import.meta.env;
const required=['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'];
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n}
function button(label,fn){const b=el('button',label);b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(error){showError(error)}finally{b.disabled=false}};return b}
let notice;
let lastError='';
function showError(error){
 const code=error?.code??'';
 const messages={'auth/unauthorized-domain':'Add this domain to Firebase Authentication authorized domains.',
 'auth/popup-blocked':'Allow sign-in popups and retry.','auth/popup-closed-by-user':'Sign-in was cancelled.',
 '42501':'This account does not have admin access.'};
 lastError=messages[code]??error?.publicMessage??'Request failed. Check your admin account and try again.';
 if(notice)notice.textContent=lastError;
}
function page(title){root.replaceChildren();const main=el('main');main.append(el('h1',title));root.append(main);notice=el('p','','notice');main.append(notice);return main}
if(required.some(k=>!env[k])){page('Configuration required').append(el('p','Set the environment variables described in README.md.'))}
else {
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,projectId:env.VITE_FIREBASE_PROJECT_ID,appId:env.VITE_FIREBASE_APP_ID});
const auth=getAuth(app);
const db=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY,{accessToken:async()=>auth.currentUser?await auth.currentUser.getIdToken():null});
async function rpc(name,params={}){const {data,error}=await db.rpc(name,params);if(error)throw error;return data}
let stores=[],selected=null,activeView='Dashboard',query='',orderFilter='All',orders=[],inventory=[],loading=false,requestId=0,inventoryPage=0;
async function login(){await signInWithPopup(auth,new GoogleAuthProvider())}
async function bridge(user){
 if((await user.getIdTokenResult()).claims.role==='authenticated')return;
 const token=await user.getIdToken();
 const r=await fetch(env.VITE_SUPABASE_URL+'/functions/v1/ensure-supabase-auth-role',{method:'POST',headers:{apikey:env.VITE_SUPABASE_ANON_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});
 if(!r.ok){const e=new Error();e.publicMessage='Firebase role bridge failed ('+r.status+'). Contact the administrator.';throw e}await user.getIdToken(true);
}
function form(title,fields,save){
 const dialog=el('dialog');const f=el('form');f.append(el('h2',title));const inputs={};
 for(const [key,label,value,type] of fields){const l=el('label',label);const i=el('input');i.type=type||'text';if(i.type==='checkbox')i.checked=value===true;else i.value=value??'';if(i.type!=='checkbox')i.required=true;if(i.type==='number')i.step='any';l.append(i);f.append(l);inputs[key]=i}
 const submit=el('button','Save');submit.type='submit';f.append(submit,button('Cancel',()=>dialog.close()));
 const formError=el('p','','notice');f.append(formError);
 f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const values={};for(const [k,i] of Object.entries(inputs))values[k]=i.type==='checkbox'?i.checked:i.type==='number'?Number(i.value):i.value;await save(values);dialog.close();await dashboard()}catch(error){formError.textContent=error?.message??'Could not save changes. Please retry.'}finally{submit.disabled=false}};
 dialog.append(f);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
function editStore(s={}){form('Store details',[
 ['name','Name',s.name],['address','Address',s.address],['lat','Latitude',s.lat,'number'],['lng','Longitude',s.lng,'number'],['radius','Radius km',s.service_radius_km,'number'],['active','Active',s.is_active,'checkbox'],['configured','Verified configuration',s.is_configured,'checkbox']
 ],v=>{if(!v.name.trim()||!v.address.trim()||!Number.isFinite(v.lat)||Math.abs(v.lat)>90||!Number.isFinite(v.lng)||Math.abs(v.lng)>180||!Number.isFinite(v.radius)||v.radius<.01||v.radius>100)throw Error('Enter a valid name, address, coordinates and radius.');return rpc('admin_save_store',{p_id:s.id??null,p_name:v.name.trim(),p_address:v.address.trim(),p_lat:v.lat,p_lng:v.lng,p_radius:v.radius,p_active:v.active,p_configured:v.configured})})}
function editStock(i){form(i.name,[['qty','Stock',i.stock_qty,'number'],['price','Price',i.price,'number'],['active','Available',i.is_active,'checkbox']],v=>{if(!Number.isInteger(v.qty)||v.qty<0||v.qty>10000000||!Number.isFinite(v.price)||v.price<0||v.price>1000000)throw Error('Enter valid stock and price.');return rpc('admin_save_inventory',{p_store:selected,p_product:i.id,p_qty:v.qty,p_price:v.price,p_active:v.active})})}
function card(title,body,action){const c=el('article',null,'card');c.append(el('h3',title));if(body)c.append(el('p',body,'muted'));if(action)c.append(action);return c}
function badge(value){const s=String(value??'new');return el('span',s.replaceAll('_',' '),'badge '+(['delivered','ready_for_pickup','active'].includes(s.toLowerCase())?'success':s==='cancelled'?'danger':'pending'))}
function detail(title,data){const d=el('dialog',null,'detail-dialog');d.append(el('h2',title),el('pre',JSON.stringify(data,null,2)),button('Close',()=>d.close()));document.body.append(d);d.onclose=()=>d.remove();d.showModal()}
async function dashboard(){
 const id=++requestId;loading=true;render();
 try{const nextStores=await rpc('admin_store_list');if(id!==requestId)return;
  stores=nextStores;const nextSelected=stores.some(s=>s.id===selected)?selected:stores[0]?.id??null;
  const [nextOrders,nextInventory]=await Promise.all([rpc('admin_store_orders',{p_store:nextSelected}),nextSelected?rpc('admin_inventory',{p_store:nextSelected}):Promise.resolve([])]);
  if(id!==requestId)return;selected=nextSelected;orders=nextOrders;inventory=nextInventory;
 }catch(error){if(id===requestId)showError(error)}finally{if(id===requestId){loading=false;render()}}
}
function render(){
 root.replaceChildren();const shell=el('div',null,'shell');root.append(shell);
 const sidebar=el('aside',null,'sidebar');sidebar.append(el('div','✦  Fresh Admin','brand'));
 const nav=el('nav');for(const [label,icon] of [['Dashboard','▦'],['Orders','▤'],['Inventory','▣'],['Stores','▥'],['Reports','◫']])nav.append(button(icon+'  '+label,()=>{activeView=label;query='';inventoryPage=0;render()}));
 for(const b of nav.children)if(b.textContent.endsWith(activeView))b.classList.add('active');sidebar.append(nav);
 sidebar.append(el('div',auth.currentUser?.email??'Admin','account'),button('Sign out',()=>signOut(auth)));shell.append(sidebar);
 const main=el('main',null,'workspace');shell.append(main);const header=el('header',null,'header');header.append(el('h1',activeView));
 const controls=el('div',null,'header-controls');if(stores.length){const select=el('select');select.setAttribute('aria-label','Select store');for(const s of stores){const o=el('option',s.name);o.value=s.id;select.append(o)}select.value=selected??'';select.onchange=()=>{selected=select.value;dashboard().catch(showError)};controls.append(select)}controls.append(button('↻ Refresh',dashboard));header.append(controls);main.append(header);
 const mobileNav=nav.cloneNode(true);mobileNav.className='mobile-nav';for(let i=0;i<mobileNav.children.length;i++)mobileNav.children[i].onclick=()=>{activeView=['Dashboard','Orders','Inventory','Stores','Reports'][i];query='';inventoryPage=0;render()};main.append(mobileNav);
 const content=el('div',null,'content');main.append(content);notice=el('p',lastError,'notice');content.append(notice);if(loading)content.append(el('p','Loading latest data…','subtitle'));
 if(['Orders','Inventory','Stores'].includes(activeView)){const search=el('input');search.type='search';search.placeholder='Search '+activeView.toLowerCase();search.className='search';search.value=query;search.oninput=()=>{query=search.value;inventoryPage=0;const pos=search.selectionStart;render();const next=document.querySelector('.search');next.focus();next.setSelectionRange(pos,pos)};content.append(search)}
 const heading=(title,action)=>{const h=el('div',null,'section-heading');h.append(el('h2',title));if(action)h.append(action);content.append(h)};
 const empty=message=>content.append(card(message));
 const orderCard=o=>{const c=card('Order #'+String(o.id).slice(0,8),'₹'+(o.total??'—'));c.classList.add('order-card');c.append(badge(o.status));const actions=el('div',null,'actions');actions.append(button('Details',async()=>detail('Order details',await rpc('admin_order_detail',{p_order:o.id}))));if(o.status==='preparing')actions.append(button('Mark ready',async()=>{if(confirm('Confirm packed?')){await rpc('mark_store_order_ready',{p_order_id:o.id});await dashboard()}}));if(o.status==='ready_for_pickup')actions.append(button('Assign rider',async()=>{const riders=await rpc('admin_available_riders');const d=el('dialog',null,'detail-dialog');d.append(el('h2','Assign rider'));for(const r of riders)d.append(button(r.name??r.id,async()=>{await rpc('admin_dispatch_store_order',{p_order:o.id,p_rider:r.id});d.close();await dashboard()}));d.append(button('Close',()=>d.close()));document.body.append(d);d.onclose=()=>d.remove();d.showModal()}));if(['preparing','ready_for_pickup'].includes(o.status))actions.append(button('Cancel order',async()=>{if(confirm('Cancel and restore stock?')){await rpc('admin_cancel_store_order',{p_order:o.id});await dashboard()}}));c.append(actions);return c};
 if(activeView==='Dashboard'){
  content.append(el('p','Your store at a glance','subtitle'));const metrics=el('div',null,'metrics');for(const [label,value,icon] of [['Recent orders',orders.length,'▤'],['Active orders',orders.filter(o=>['preparing','ready_for_pickup'].includes(o.status)).length,'◷'],['Products',inventory.length,'▣'],['Low stock',inventory.filter(i=>i.is_active&&i.stock_qty!=null&&Number(i.stock_qty)<=5).length,'!']]){const c=card(label);c.prepend(el('span',icon,'metric-icon'));c.append(el('strong',value,'metric-value'));metrics.append(c)}content.append(metrics);heading('Recent orders',button('View all →',()=>{activeView='Orders';render()}));const grid=el('div',null,'grid');grid.append(...orders.slice(0,4).map(orderCard));content.append(grid);if(!orders.length)empty('No orders yet');
 }else if(activeView==='Orders'){
  content.append(el('p','Track and manage every order','subtitle'));const filters=el('div',null,'filters');for(const f of ['All','preparing','ready_for_pickup','delivered','cancelled']){const b=button(f.replaceAll('_',' '),()=>{orderFilter=f;render()});if(orderFilter===f)b.classList.add('active');filters.append(b)}content.append(filters);const filtered=orders.filter(o=>(orderFilter==='All'||o.status===orderFilter)&&Object.values(o).some(v=>String(v).toLowerCase().includes(query.toLowerCase())));const grid=el('div',null,'grid');grid.append(...filtered.map(orderCard));content.append(grid);if(!filtered.length)empty('No matching orders');
 }else if(activeView==='Inventory'){
  content.append(el('p','Update stock, prices and availability','subtitle'));heading('Products & stock');const list=el('div',null,'list card');const filtered=inventory.filter(i=>String(i.name).toLowerCase().includes(query.toLowerCase()));const pageSize=40;const pages=Math.max(1,Math.ceil(filtered.length/pageSize));inventoryPage=Math.min(inventoryPage,pages-1);for(const i of filtered.slice(inventoryPage*pageSize,(inventoryPage+1)*pageSize)){const row=el('div',null,'list-row');row.append(el('strong',i.name),el('span','Stock: '+(i.stock_qty??'—')),el('span','₹'+(i.price??'—')),badge(i.is_active?'Active':'Inactive'),button('Edit',()=>editStock(i)));list.append(row)}if(filtered.length){content.append(list);const pager=el('div',null,'pager');const prev=button('← Previous',()=>{inventoryPage--;render()});prev.disabled=inventoryPage===0;const next=button('Next →',()=>{inventoryPage++;render()});next.disabled=inventoryPage>=pages-1;pager.append(prev,el('span',`Page ${inventoryPage+1} of ${pages} · ${filtered.length} products`),next);content.append(pager)}else empty(selected?'No matching products':'Select a store first');
 }else if(activeView==='Stores'){
  content.append(el('p','Manage your store locations and settings','subtitle'));heading('Your stores',button('+ Add store',()=>editStore()));const grid=el('div',null,'grid');for(const s of stores.filter(s=>(s.name+' '+s.address).toLowerCase().includes(query.toLowerCase()))){const c=card(s.name,s.address);c.append(badge(s.is_active?'Active':'Inactive'),button('Edit store →',()=>editStore(s)));grid.append(c)}content.append(grid);if(!grid.children.length)empty('No stores found');
 }else{
  content.append(el('p','Performance and recent admin activity','subtitle'));heading('Insights & activity');const grid=el('div',null,'grid');grid.append(card('Store metrics & low stock','View live performance and inventory alerts.',button('View report →',async()=>detail('Store metrics',await rpc('admin_store_metrics',{p_store:selected})))),card('Recent audit events','Review recent admin changes.',button('View activity →',async()=>detail('Recent audit events',await rpc('admin_recent_audit')))));content.append(grid);
 }
}
onAuthStateChanged(auth,async user=>{const id=++requestId;try{if(!user){stores=[];orders=[];inventory=[];selected=null;page('Vegetable Admin').append(button('Sign in with Google',login));return}page('Checking access');await bridge(user);if(id!==requestId)return;await dashboard()}catch(error){if(id!==requestId)return;page('Access unavailable').append(button('Sign out',()=>signOut(auth)),button('Retry',()=>dashboard()));showError(error)}});
}
