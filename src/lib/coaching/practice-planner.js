import { drillLibrary } from './drill-library.js';
export const categories=['hitting','throwing','infield','outfield','running','catching','team'];
export function resources(s){return {balls:Math.max(24,s.players*3),gloves:s.players,bats:Math.max(2,s.players),cones:16,nets:0,tees:0,catcherGear:0,screens:0,...s.equipment,machine:s.machine&&s.cages>0?1:0};}
function random(seed){let n=(Number(seed)||1)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function lanes(s){return [...(s.environment==='outdoor'&&s.field==='full'?[{id:'field-bat',kind:'cage',label:'Protected hitting area · entire field reserved'}]:[]),...Array.from({length:s.environment==='indoor'?s.cages:0},(_,i)=>({id:`cage-${i+1}`,kind:'cage',label:`Cage ${i+1}`})),...Array.from({length:s.environment==='indoor'?(s.turf==='full'?2:s.turf==='half'?1:0):(s.field==='full'?3:s.field==='infield'?2:1)},(_,i)=>({id:`lane-${i+1}`,kind:'lane',label:s.environment==='indoor'?`Turf lane ${i+1}`:`Marked field lane ${i+1}`}))];}
function reserveSlot(slots,slot){if(slot.id==='field-bat'){slots.length=0;return;}const index=slots.indexOf(slot);if(index>=0)slots.splice(index,1);const field=slots.findIndex(s=>s.id==='field-bat');if(field>=0)slots.splice(field,1);}
function eligible(drill,s){const age=Number(String(s.age??'').replace(/\D/g,''));return drill.sports.includes(s.sport??'baseball')&&(!age?drill.minAge<=6:age>=drill.minAge&&age<=drill.maxAge)&&drill.minPlayers<=s.players;}
function fits(drill,slot,stock){return (slot.id!=='field-bat'||drill.space!=='lane')&&(!drill.requirements.machine||slot.id.startsWith('cage-'))&&(drill.space==='cage'?slot.kind==='cage':drill.space==='bat'?slot.kind==='cage':true)&&Object.entries(drill.requirements).every(([key,count])=>(stock[key]??0)>=count);}
export function availableDrills(s,stationIndex=0,stations=[]){const stock=resources(s);const slots=lanes(s);stations.forEach((station,i)=>{if(i===stationIndex)return;const drill=drillLibrary.find(d=>d.id===station.drillId);if(drill)for(const [key,count]of Object.entries(drill.requirements))stock[key]-=count;const index=slots.findIndex(slot=>slot.id===station.slotId);if(index>=0)reserveSlot(slots,slots[index]);});return drillLibrary.filter(drill=>eligible(drill,s)&&!stations.some((station,i)=>i!==stationIndex&&station.drillId===drill.id)&&drill.minPlayers<=Math.max(1,Math.floor(s.players/Math.max(1,stations.length)))&&slots.some(slot=>fits(drill,slot,stock)));}
const dryActivities = [
 {name:'Ready position and first step', how:'Give each player a marked or imaginary spot clear of others. On a verbal cue, take one controlled step in the called direction and return to a balanced ready position.'},
 {name:'Shadow fielding', how:'With hands empty and players spaced apart, mime getting low to field a ground ball, bringing it to the middle and setting the feet. Walk through the movement without a throw.'},
 {name:'Base running decisions', how:'Walk through what to do on a ground ball or fly ball. Have players point to the next base and explain whether to advance or stay. Keep everyone in their own space.'},
];
const drySlot = 'Coach-designated safe space · dry reps only';
function allocate(s,seed,recent=[],locked=[]){const stock=resources(s),slots=lanes(s),rng=random(seed);const primary=s.focus==='defense'?['infield','outfield','team']:s.focus==='running'?['running']:s.focus==='throwing'?['throwing','catching']:['hitting'];const priorities=[...new Set([...primary,...(s.priorities??[])])];const max=Math.min(s.coaches,4,Math.max(1,Math.floor(s.players/2)),Math.max(1,slots.length));const picks=[];for(const station of locked){if(station.slotId==='dry'&&locked.length===1)return [{...station}];const drill=drillLibrary.find(d=>d.id===station.drillId),slot=slots.find(l=>l.id===station.slotId);if(!drill||!slot||!eligible(drill,s)||!fits(drill,slot,stock))throw Error('A locked station does not fit these resources.');for(const [key,n]of Object.entries(drill.requirements))stock[key]-=n;reserveSlot(slots,slot);picks.push({...station});}
 const ranked=drillLibrary.filter(d=>eligible(d,s)&&d.minPlayers<=Math.max(1,Math.floor(s.players/max))).map(drill=>({drill,score:rng()+ (priorities.includes(drill.category)?3:0)-(recent.includes(drill.id)?5:0)})).sort((a,b)=>b.score-a.score);
 for(const {drill}of ranked){if(picks.length===max)break;if(picks.some(p=>p.drillId===drill.id))continue;const slot=slots.find(slot=>fits(drill,slot,stock));if(!slot)continue;for(const [key,count]of Object.entries(drill.requirements))stock[key]-=count;reserveSlot(slots,slot);picks.push({drillId:drill.id,name:drill.name,how:drill.how+` Coaching cue: ${drill.cue}`,where:slot.label,slotId:slot.id,setup:drill.setup});}
 // A coach-led dry block is possible even when no safe live-ball lane/equipment exists.
 if (!picks.length) {
  const drill = ranked.find(({drill}) => drill.space === 'lane' && !Object.keys(drill.requirements).length)?.drill;
  if (drill) return [{drillId:drill.id, name:drill.name, how:drill.how + ` Coaching cue: ${drill.cue}`, where:drySlot, slotId:'dry', setup:0}];
  const stations = dryActivities.map((activity, i) => ({...activity, drillId:`dry-fallback-${i + 1}`, where:drySlot, slotId:'dry', setup:0}));
  const fresh = stations.filter(station => !recent.includes(station.drillId));
  const options = fresh.length ? fresh : stations;
  return [options[Math.floor(rng() * options.length)]];
 }
 return picks;
}
export function retime(phases){let offset=0;return phases.map(p=>{const next={...p,start:offset,end:offset+p.duration};offset=next.end;return next;});}
export function plannerBuild(s,options={}){const stations=allocate(s,options.seed??s.seed??1,options.recent??[],options.locked??[]);const groups=stations.length;const warm=s.minutes<=60?6:8,intro=4,wrap=3,team=Math.max(8,Math.round(s.minutes*.2)),rotationTotal=s.minutes-warm-intro-wrap-team;const phases=[{title:'Movement + throwing preparation',duration:warm,detail:'Begin with controlled dynamic movement. Check comfort and available space; add easy short catch only if balls, gloves and a clear lane are available. No bands required.',kind:'warmup'},{title:'Show the cue + organize groups',duration:intro,detail:`Demonstrate one cue, identify ${groups} station coach${groups===1?'':'es'} and explain the rotation. Mark boundaries and waiting areas before live activity.`,kind:'intro'}];
 if(groups===1){const count=Math.min(8,Math.max(2,Math.ceil(rotationTotal/10)));const used=[stations[0].drillId];for(let i=0;i<count;i++){const station=i===0?stations[0]:allocate({...s,coaches:1},(options.seed??s.seed??1)+i*7919,[...(options.recent??[]),...used])[0];used.push(station.drillId);phases.push({title:station.name,duration:Math.floor(rotationTotal/count)+(i<rotationTotal%count?1:0),detail:station.how+' Reserve the first minute for setup and a demonstration.',kind:'sequential',sequence:i,drillId:station.drillId,where:station.where});}}
 else {
 for(let i=0;i<groups;i++)phases.push({title:groups===1?stations[0].name:`Station rotation ${i+1} of ${groups}`,duration:Math.floor(rotationTotal/groups)+(i<rotationTotal%groups?1:0),detail:groups===1?stations[0].how:'Use the assignments below. Setup and movement are included: reserve the first two minutes for setup or transition; use the remaining time for coached repetitions.',rotation:i,kind:'rotation',where:groups===1?stations[0].where:undefined});
 }
 phases.push({title:'Team decisions',duration:team,detail:'Bring everyone together. Rehearse situations without live swings or hard throws: call outs and runners, have players explain the first play and backups, then walk it through with safe spacing.',kind:'team'},{title:'Reset + one takeaway',duration:wrap,detail:'Each group shares one cue and its game application. Collect and count equipment, then recap the next practice priority.',kind:'wrap'});
 return {settings:{...s,seed:options.seed??s.seed??1},stations,phases:retime(phases),sizes:Array.from({length:groups},(_,i)=>Math.floor(s.players/groups)+(i<s.players%groups?1:0)),created:new Date().toISOString()};
}
export function swapStation(plan,index,drillId){if(plan.stations[index]?.locked||plan.phases.some(p=>p.locked&&(p.kind==='rotation'||p.kind==='sequential'&&p.sequence===0)))throw Error('Unlock the drill or rotation before swapping.');const chosen=availableDrills(plan.settings,index,plan.stations).find(d=>d.id===drillId);if(!chosen)throw Error('This drill does not fit the remaining equipment or space.');const others=plan.stations.filter((_,i)=>i!==index);const stock=resources(plan.settings);for(const station of others){const d=drillLibrary.find(d=>d.id===station.drillId);if(d)for(const [key,n]of Object.entries(d.requirements))stock[key]-=n;}const free=lanes(plan.settings);for(const station of others){const occupied=free.find(slot=>slot.id===station.slotId);if(occupied)reserveSlot(free,occupied);}const slot=free.find(slot=>fits(chosen,slot,stock));if(!slot)throw Error('No safe lane available.');const stations=plan.stations.map((s,i)=>i===index?{drillId:chosen.id,name:chosen.name,how:chosen.how+` Coaching cue: ${chosen.cue}`,where:slot.label,slotId:slot.id,setup:chosen.setup}:s);return {...plan,stations,phases:plan.phases.map(p=>((p.kind==='rotation'&&stations.length===1)||(p.kind==='sequential'&&p.sequence===0))?{...p,drillId:chosen.id,title:chosen.name,detail:chosen.how+` Coaching cue: ${chosen.cue}`,where:slot.label}:p)};}
export function changeDuration(plan,index,duration){if(plan.phases[index]?.locked)throw Error('Unlock the block before editing its duration.');if(!Number.isInteger(duration)||duration<3||duration>30)throw Error('Use 3–30 minutes per block.');const phases=plan.phases.map(p=>({...p}));const difference=duration-phases[index].duration;let remaining=difference;for(let i=phases.length-1;i>=0&&remaining>0;i--){if(i===index||phases[i].locked)continue;const take=Math.min(Math.max(0,phases[i].duration-3),remaining);phases[i].duration-=take;remaining-=take;}if(remaining>0)throw Error('Unlock another block or use a shorter duration to keep the total time.');if(difference<0){const recipient=phases.findIndex((p,i)=>i!==index&&!p.locked);if(recipient<0)throw Error('Unlock another block to receive the remaining time.');phases[recipient].duration-=difference;}phases[index].duration=duration;return {...plan,phases:retime(phases)};}
export function movePhase(plan,index,direction){const target=index+direction;if(target<0||target>=plan.phases.length||plan.phases[index].locked||plan.phases[target].locked)return plan;const phases=[...plan.phases];[phases[index],phases[target]]=[phases[target],phases[index]];return {...plan,phases:retime(phases)};}
export function regeneratePlan(plan,seed,recent=[]){
 const lockedStations=plan.phases.some(p=>p.locked&&(p.kind==='rotation'||p.kind==='sequential'&&p.sequence===0))?plan.stations:plan.stations.filter(s=>s.locked);
 const avoid=[...recent,...plan.stations.map(s=>s.drillId)];let next;
 // Pure local retries find an alternate with the same rotation count; no API calls.
 for(let attempt=0;attempt<30;attempt++){const candidate=plannerBuild(plan.settings,{seed:seed+attempt*7919,recent:avoid,locked:lockedStations});if(candidate.stations.length===plan.stations.length){next=candidate;break;}}
 if(!next)throw Error('These resources need a different group count. Adjust setup and build a new plan, or swap an individual drill.');
 const phases=plan.phases.map(old=>{if(old.locked)return {...old};const replacement=next.phases.find(p=>p.kind===old.kind&&(old.kind!=='rotation'||p.rotation===old.rotation)&&(old.kind!=='sequential'||p.sequence===old.sequence));return replacement?{...replacement,duration:old.duration,locked:false}:{...old};});
 return {...plan,...next,phases:retime(phases)};
}
export function swapPhaseDrill(plan,index,drillId){const phase=plan.phases[index];if(phase.locked||phase.kind!=='sequential')throw Error('Choose an unlocked single-group drill block.');const replacement=swapStation({...plan,stations:[plan.stations[0]],phases:[]},0,drillId).stations[0];return {...plan,stations:phase.sequence===0?[replacement]:plan.stations,phases:plan.phases.map((p,i)=>i===index?{...p,drillId:replacement.drillId,title:replacement.name,detail:replacement.how,where:replacement.where}:p)};}

export function rebuildPracticePlan(plan, seed, recent = []) {
 const previousDrills = [...plan.stations, ...plan.phases].map(block => block.drillId).filter(Boolean);
 const hasLocks = plan.stations.some(station => station.locked) || plan.phases.some(phase => phase.locked);
 const signature = value => [...value.stations, ...value.phases].map(block => block.drillId ?? '').join('|');
 const previous = signature(plan);
 const drillSet = value => [...new Set([...value.stations, ...value.phases].map(block => block.drillId).filter(Boolean))].sort().join('|');
 const previousSet = drillSet(plan);
 let alternative;
 for (let attempt = 0; attempt < 12; attempt++) {
  const nextSeed = seed + attempt * 7919;
  const fresh = hasLocks
   ? regeneratePlan(plan, nextSeed, [...recent, ...previousDrills])
   : plannerBuild(plan.settings, {seed: nextSeed, recent: [...recent, ...previousDrills]});
  if (signature(fresh) === previous) continue;
  alternative ??= fresh;
  if (drillSet(fresh) !== previousSet) {
   alternative = fresh;
   break;
  }
 }
 if (alternative) {
  if (hasLocks) return alternative;
  const names = plan.groups?.flat();
  let offset = 0;
  const groups = names ? alternative.sizes.map(size => {
   const group = names.slice(offset, offset + size);
   offset += size;
   return group;
  }) : undefined;
  return {...plan, ...alternative, groups};
 }
 if (hasLocks) throw Error('No other drills fit with these blocks locked. Unlock a block or adjust the setup.');
 throw Error('There are no different drills for this setup. Adjust the space, equipment, or focus, then try again.');
}
