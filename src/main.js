import {initializeApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged} from 'firebase/auth';
import {createClient} from '@supabase/supabase-js';
import './style.css';
const root=document.querySelector('#app');
const env=import.meta.env;
const required=['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'];
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n}
function button(label,fn){const b=el('button',label);b.onclick=()=>Promise.resolve().then(fn).catch(showError);return b}
let notice;
function showError(error){
 const code=error?.code??'';
 const messages={'auth/unauthorized-domain':'Add this domain to Firebase Authentication authorized domains.',
 'auth/popup-blocked':'Allow sign-in popups and retry.','auth/popup-closed-by-user':'Sign-in was cancelled.',
 '42501':'This account does not have admin access.'};
 if(notice)notice.textContent=messages[code]??error?.publicMessage??'Request failed. Check your admin account and try again.';
}
function page(title){root.replaceChildren();const main=el('main');main.append(el('h1',title));root.append(main);notice=el('p','','notice');main.append(notice);return main}
if(required.some(k=>!env[k])){page('Configuration required').append(el('p','Set the environment variables described in README.md.'))}
else {
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,projectId:env.VITE_FIREBASE_PROJECT_ID,appId:env.VITE_FIREBASE_APP_ID});
const auth=getAuth(app);
const db=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY,{accessToken:async()=>auth.currentUser?await auth.currentUser.getIdToken():null});
async function rpc(name,params={}){const {data,error}=await db.rpc(name,params);if(error)throw error;return data}
let stores=[],selected=null;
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
 f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const values={};for(const [k,i] of Object.entries(inputs))values[k]=i.type==='checkbox'?i.checked:i.type==='number'?Number(i.value):i.value;await save(values);dialog.close();await dashboard()}catch{showError()}finally{submit.disabled=false}};
 dialog.append(f);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
function editStore(s={}){form('Store details',[
 ['name','Name',s.name],['address','Address',s.address],['lat','Latitude',s.lat,'number'],['lng','Longitude',s.lng,'number'],['radius','Radius km',s.service_radius_km,'number'],['active','Active',s.is_active,'checkbox'],['configured','Verified configuration',s.is_configured,'checkbox']
 ],v=>rpc('admin_save_store',{p_id:s.id??null,p_name:v.name,p_address:v.address,p_lat:v.lat,p_lng:v.lng,p_radius:v.radius,p_active:v.active,p_configured:v.configured}))}
function editStock(i){form(i.name,[['qty','Stock',i.stock_qty,'number'],['price','Price',i.price,'number'],['active','Available',i.is_active,'checkbox']],v=>rpc('admin_save_inventory',{p_store:selected,p_product:i.id,p_qty:v.qty,p_price:v.price,p_active:v.active}))}
async function dashboard(){
 stores=await rpc('admin_store_list');if(!stores.some(s=>s.id===selected))selected=stores[0]?.id??null;
 const m=page('Admin workspace');m.append(button('Sign out',()=>signOut(auth)));
 const nav=el('nav');m.append(nav);
 for(const [label,fn] of [['Stores',storesView],['Inventory',stockView],['Orders',ordersView],['Reports',reportsView]])nav.append(button(label,fn));
 const select=el('select');for(const s of stores){const o=el('option',s.name);o.value=s.id;select.append(o)}select.value=selected??'';select.onchange=()=>{selected=select.value;dashboard().catch(showError)};m.append(select);
 const content=el('section');m.append(content);
 function reset(){content.replaceChildren();return content}
 function storesView(){const c=reset();c.append(button('Add store',()=>editStore()));for(const s of stores)c.append(button(s.name+' · Edit',()=>editStore(s)))}
 async function stockView(){const c=reset();if(!selected)return;const data=await rpc('admin_inventory',{p_store:selected});for(const i of data)c.append(button(i.name+' · '+(i.stock_qty??'Unset')+' · '+(i.price??'Unset')+' · Edit',()=>editStock(i)))}
 async function ordersView(){const c=reset();const orders=await rpc('admin_store_orders',{p_store:selected});for(const o of orders){const card=el('article');card.append(el('h3',o.status+' · '+o.total),el('p',o.id),button('Details',async()=>{const d=await rpc('admin_order_detail',{p_order:o.id});card.append(el('pre',JSON.stringify(d,null,2)))}));if(o.status==='preparing')card.append(button('Mark ready',async()=>{if(confirm('Confirm packed?')){await rpc('mark_store_order_ready',{p_order_id:o.id});await ordersView()}}));if(['preparing','ready_for_pickup'].includes(o.status))card.append(button('Cancel',async()=>{if(confirm('Cancel and restore stock?')){await rpc('admin_cancel_store_order',{p_order:o.id});await ordersView()}}));if(o.status==='ready_for_pickup')card.append(button('Assign rider',async()=>{const riders=await rpc('admin_available_riders');const d=el('dialog');for(const r of riders)d.append(button(r.name??r.id,async()=>{await rpc('admin_dispatch_store_order',{p_order:o.id,p_rider:r.id});d.close();await ordersView()}));d.append(button('Close',()=>d.close()));document.body.append(d);d.onclose=()=>d.remove();d.showModal()}));c.append(card)}}
 async function reportsView(){const c=reset();if(selected)c.append(el('pre',JSON.stringify(await rpc('admin_store_metrics',{p_store:selected}),null,2)));c.append(el('pre',JSON.stringify(await rpc('admin_recent_audit'),null,2)))}
 storesView();
}
onAuthStateChanged(auth,async user=>{try{if(!user){page('Vegetable Admin').append(button('Sign in with Google',login));return}page('Checking access');await bridge(user);await dashboard()}catch(error){page('Access unavailable').append(button('Sign out',()=>signOut(auth)),button('Retry',()=>dashboard()));showError(error)}});
}
