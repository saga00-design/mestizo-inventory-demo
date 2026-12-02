const key = 'mestizo-standalone-demo-v1';
const roleKey = key + '-role';
const roles = { admin: 'Demo Administrator', manager: 'Demo Manager', employee: 'Demo Employee' };
const listeners = new Set();
const accountListeners = new Set();
export const configured = true;
export const newId = () => crypto.randomUUID();
const role = () => Object.hasOwn(roles, localStorage.getItem(roleKey)) ? localStorage.getItem(roleKey) : null;
const actor = () => role();
const canManage = () => ['admin','manager'].includes(role());
const ensure = condition => { if (!condition) throw new Error('permission'); };
const rows = object => Object.values(object ?? {});
const monthOffset = offset => {
  const now = new Date();
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  return date.toISOString().slice(0,7);
};
const notify = () => { for (const render of [...listeners]) render(); };
const notifyAccount = () => { for (const render of accountListeners) render(role() ? { uid:role() } : null); };
window.addEventListener('storage', e => {
  if (e.key === roleKey) notifyAccount();
  if (e.key === key) notify();
});

function makeSection(plan) {
  return { ...plan, status:'notStarted', assignee:'', round:'r', reason:'', rounds:{r:{}} };
}
function monthly(id, plans) {
  return { id, status:'open', required:plans.map(plan => plan.id), approvalCount:0,
    sections:Object.fromEntries(plans.map(plan => [plan.id,makeSection(plan)])) };
}
function seed() {
  const products = Object.fromEntries([
    ['ember','Ember Orchard Cordial','Mixers','bottle','bar','Shelf 1',14],
    ['mist','Silver Mist Soda','Soft drinks','can','bar','Shelf 2',24],
    ['sun','Sunbird Citrus Purée','Mixers','litre','cellar','Rack A',8],
    ['cedar','Cedar Moon Syrup','Mixers','bottle','cellar','Rack B',0],
  ].map(([id,name,category,unit,section,location,quantity]) => [id,
    {id,name,category,unit,section,location,quantity,barcode:'',photo:'',archived:false}]));
  const sections = {bar:{id:'bar',name:'Main Bar',department:'drinks'},cellar:{id:'cellar',name:'Cellar',department:'drinks'}};
  const plans = rows(sections).map(section => ({
    ...section, department:'Beverages',
    items:rows(products).filter(item => item.section === section.id).map(({quantity,...item}) => item),
    starting:Object.fromEntries(rows(products).filter(item => item.section === section.id).map(item => [item.id,item.quantity])),
  }));
  const previous = monthly(monthOffset(-1),plans);
  previous.status = 'finalised';
  previous.approvalCount = plans.length;
  for (const part of rows(previous.sections)) {
    part.status = 'approved';
    part.assignee = 'employee';
    for (const [id,quantity] of Object.entries(part.starting)) part.rounds.r[id] = {id,quantity};
  }
  const current = monthly(monthOffset(0),plans);
  return { languages:{}, restaurants:{demo:{
    id:'demo', name:'Mestizo Camden · Fictional Demo', sections, products,
    departments:{drinks:{id:'drinks',name:'Beverages'}},
    baselines:Object.fromEntries(rows(products).map(({id,quantity}) => [id,{id,quantity}])),
    staff:{employee:{id:'employee',name:roles.employee,role:'employee'},manager:{id:'manager',name:roles.manager,role:'manager'}},
    sessions:{[previous.id]:previous,[current.id]:current}, audit:{},
  }} };
}
const read = () => JSON.parse(localStorage.getItem(key)) ?? seed();
let writeQueue = Promise.resolve();
function change(callback) {
  const save = () => {
    const state = read();
    callback(state);
    localStorage.setItem(key,JSON.stringify(state));
    queueMicrotask(notify);
  };
  const next = writeQueue.then(() => navigator.locks ? navigator.locks.request(key,save) : save());
  writeQueue = next.catch(() => {});
  return next;
}
function restaurant(state,rid) {
  const place = state.restaurants[rid];
  ensure(role() === 'admin' || place?.staff[role()]);
  ensure(place);
  return place;
}
function watch(select, callback, error, pending) {
  const render = () => {
    try { callback(select(read()),pending); }
    catch (err) { error?.(err); }
  };
  listeners.add(render);
  queueMicrotask(() => { if (listeners.has(render)) render(); });
  return () => listeners.delete(render);
}
function visible(month, part) {
  return part && (canManage() || (month.status === 'open' &&
    (part.assignee === actor() || (!part.assignee && part.status === 'notStarted'))));
}
function publicPart(part) {
  const { rounds, starting, ...result } = part;
  return result;
}
function publicMonth(month) {
  const { sections, ...result } = month;
  return result;
}
function log(place, fields) {
  const id = newId();
  place.audit[id] = { id, actor:actor(), at:{ seconds:Math.floor(Date.now()/1000) }, ...fields };
  return id;
}
export function observeUser(render) {
  accountListeners.add(render);
  queueMicrotask(() => render(role() ? {uid:role()} : null));
  return () => accountListeners.delete(render);
}
export async function login(value) {
  ensure(Object.hasOwn(roles,value));
  localStorage.setItem(roleKey,value);
  notifyAccount();
}
export async function logout() {
  localStorage.removeItem(roleKey);
  notifyAccount();
}
export function reset() {
  localStorage.removeItem(key);
  notifyAccount();
}
export async function loadProfile({uid}) {
  const state = read();
  return {admin:uid==='admin',language:state.languages[uid],
    restaurants:rows(state.restaurants).filter(place => uid==='admin' || place.staff[uid]).map(place => ({
      id:place.id,name:place.name,role:place.staff[uid]?.role,
    }))};
}
export const saveLanguage = language => change(state => { state.languages[actor()] = language; });
export async function listRestaurant(rid,name) {
  ensure(canManage());
  const result = rows(restaurant(read(),rid)[name]);
  return name === 'audit' ? result.map(event => ({...event,at:{...event.at,toDate:() => new Date(event.at.seconds*1000)}})) : result;
}
export async function listSessionSections(rid,month) {
  ensure(canManage());
  return rows(restaurant(read(),rid).sessions[month].sections).map(publicPart);
}
export const watchSessions = (rid,manage,callback,error) => watch(state =>
  rows(restaurant(state,rid).sessions).filter(month => manage || month.status==='open').map(publicMonth),callback,error);
export const watchSections = (rid,month,manage,callback,error) => watch(state => {
  const session = restaurant(state,rid).sessions[month];
  return rows(session?.sections).filter(part => visible(session,part)).map(publicPart);
},callback,error);
export const watchSection = (rid,month,id,callback,error) => watch(state => {
  const session = restaurant(state,rid).sessions[month], part = session?.sections[id];
  return visible(session,part) ? publicPart(part) : null;
},callback,error);
function counts(state,rid,month,id,round) {
  const session = restaurant(state,rid).sessions[month], part = session.sections[id];
  if (!canManage() && (!visible(session,part) || part.assignee!==actor() || part.round!==round ||
    !['inProgress','recount','submitted','underReview'].includes(part.status))) return [];
  return rows(part.rounds[round]);
}
export const watchCounts = (rid,month,id,round,callback,error) => watch(state => counts(state,rid,month,id,round),callback,error,false);
export async function getCounts(rid,month,id,round) { return counts(read(),rid,month,id,round); }
export const saveRestaurant = (rid,name) => change(state => {
  ensure(role()==='admin');
  state.restaurants[rid] ??= {id:rid,departments:{},sections:{},products:{},baselines:{},staff:{},sessions:{},audit:{}};
  state.restaurants[rid].name=name;
});
export const saveStaff = (rid,id,name,roleName) => change(state => {
  ensure(role()==='admin');
  const staff=restaurant(state,rid).staff;
  if (roleName) staff[id]={id,name,role:roleName};
  else delete staff[id];
});
export const saveConfig = (rid,group,id,fields) => change(state => {
  ensure(canManage() && ['departments','sections'].includes(group));
  restaurant(state,rid)[group][id]={...fields,id};
});
export const saveProduct = (rid,id,fields,quantity) => change(state => {
  ensure(canManage());
  const place=restaurant(state,rid);
  place.products[id]={...fields,id};
  if (quantity!==undefined) place.baselines[id]={id,quantity};
});
export async function importProducts(rid,items) {
  for(const item of items) await saveProduct(rid,item.id,item.fields,item.baseline);
}
export const createSession = (rid,id,plans) => change(state => {
  ensure(canManage());
  const place=restaurant(state,rid);
  if (place.sessions[id]) throw new Error('duplicateMonth');
  if (!plans.length || plans.length>100 || plans.some(plan=>plan.items.length>200)) throw new Error('sessionLimit');
  place.sessions[id]=monthly(id,plans);
});
export const transition = (rid,month,id,action,values={}) => change(state => {
  const place=restaurant(state,rid), session=place.sessions[month], part=session.sections[id];
  ensure(session.status==='open' && visible(session,part));
  if (values.expectedStatus && (values.expectedStatus!==part.status || values.expectedRound!==part.round)) throw new Error('staleSection');
  const active=['inProgress','recount'].includes(part.status);
  switch(action) {
    case 'start':
      ensure(part.status==='notStarted' && (!part.assignee || part.assignee===actor()) && role()!=='admin');
      part.assignee=actor(); part.status='inProgress'; break;
    case 'assign':
      ensure(canManage() && part.status==='notStarted' && (!values.assignee || place.staff[values.assignee]));
      part.assignee=values.assignee; break;
    case 'submit': ensure(active && part.assignee===actor()); part.status='submitted'; break;
    case 'review': ensure(canManage() && part.status==='submitted'); part.status='underReview'; break;
    case 'approve':
      ensure(canManage() && part.status==='underReview');
      part.status='approved'; session.approvalCount++; break;
    case 'recount':
      ensure(canManage() && (active || ['submitted','underReview'].includes(part.status)) && place.staff[values.assignee] && values.reason?.trim());
      part.assignee=values.assignee; part.reason=values.reason; part.status='recount';
      part.round+='r'; part.rounds[part.round]={}; break;
    default: throw new Error('staleSection');
  }
  log(place,{kind:'section',session:month,section:id,status:part.status,reason:part.reason});
});
export function saveCount(rid,month,id,round,product,quantity,previousEvent,reason='') {
  const event=newId();
  const committed=change(state => {
    const place=restaurant(state,rid), session=place.sessions[month], part=session.sections[id];
    ensure(session.status==='open' && part.round===round && part.items.some(item=>item.id===product));
    ensure(Number.isFinite(quantity) && quantity>=0 && quantity<=1000000);
    ensure((part.assignee===actor() && ['inProgress','recount'].includes(part.status)) ||
      (canManage() && part.status==='underReview' && reason.trim()));
    const current=part.rounds[round];
    ensure((current[product]?.event ?? '')===previousEvent);
    current[product]={id:product,quantity,event,reason};
    log(place,{kind:'count',session:month,section:id,product,quantity,reason});
  });
  return {event,committed};
}
export const finalise = (rid,month) => change(state => {
  ensure(canManage());
  const place=restaurant(state,rid), session=place.sessions[month];
  ensure(session.status==='open' && session.required.every(id=>session.sections[id].status==='approved'));
  session.status='finalised';
  log(place,{kind:'session',session:month,status:'finalised'});
});
export async function backup(rid) { ensure(canManage()); return restaurant(read(),rid); }
export async function previousCounts(rid,current) {
  ensure(canManage());
  const place=restaurant(read(),rid);
  const prior=rows(place.sessions).filter(month=>month.id<current && month.status==='finalised').sort((a,b)=>b.id.localeCompare(a.id))[0];
  if(!prior) return {month:null,bySection:{},baselines:rows(place.sessions[current]?.sections).flatMap(part=>
    Object.entries(part.starting).map(([id,quantity])=>({id,quantity})))};
  return {month:prior.id,baselines:[],bySection:Object.fromEntries(rows(prior.sections).map(part=>[part.id,
    Object.fromEntries(rows(part.rounds[part.round]).map(row=>[row.id,row.quantity]))]))};
}
