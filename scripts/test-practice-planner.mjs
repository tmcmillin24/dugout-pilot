import assert from 'node:assert/strict';
import {drillLibrary} from '../src/lib/coaching/drill-library.js';
import {plannerBuild,resources,availableDrills,swapStation,changeDuration,movePhase,regeneratePlan,rebuildPracticePlan,practiceDrillNames,swapPhaseDrill} from '../src/lib/coaching/practice-planner.js';
const defaults={environment:'indoor',focus:'hitting',minutes:90,start:'17:00',players:12,coaches:4,cages:3,turf:'full',machine:true,field:'full',age:'11U',sport:'baseball',equipment:{balls:48,gloves:18,bats:6,cones:16,nets:4,screens:2,tees:3,catcherGear:2}};
assert.equal(drillLibrary.length,120);assert.equal(new Set(drillLibrary.map(d=>d.id)).size,120);assert.equal(new Set(drillLibrary.map(d=>d.how)).size,120);
function check(plan){const s=plan.settings,stock=resources(s),usage={};assert.equal(plan.phases.reduce((n,p)=>n+p.duration,0),s.minutes);assert.equal(plan.phases.at(-1).end,s.minutes);assert.ok(plan.phases.every(p=>p.duration>0&&p.end-p.start===p.duration));assert.equal(plan.sizes.reduce((n,x)=>n+x,0),s.players);assert.ok(plan.stations.length<=s.coaches);assert.equal(new Set(plan.stations.map(st=>st.drillId)).size,plan.stations.length);assert.equal(new Set(plan.stations.map(st=>st.slotId)).size,plan.stations.length);if(plan.stations.some(st=>st.slotId==='field-bat'))assert.equal(plan.stations.length,1);
 for(const station of plan.stations){const drill=drillLibrary.find(d=>d.id===station.drillId);assert.ok(drill);assert.ok(drill.sports.includes(s.sport??'baseball'));assert.ok(plan.sizes.every(n=>n>=drill.minPlayers));for(const [key,n]of Object.entries(drill.requirements))usage[key]=(usage[key]??0)+n;if(drill.space==='cage'||drill.space==='bat')assert.ok(station.slotId.startsWith('cage-')||station.slotId==='field-bat');}
 for(const[key,n]of Object.entries(usage))assert.ok(n<=stock[key],`${key}: ${n} > ${stock[key]}`);
}
for(const environment of ['indoor','outdoor'])for(const focus of ['hitting','throwing','defense','running'])for(const coaches of [1,2,4])for(const players of [1,2,7,18])for(const minutes of [45,90,120])for(const seed of [1,99]){const plan=plannerBuild({...defaults,environment,focus,coaches,players,minutes},{seed});check(plan);}
const unique=new Set();for(let seed=1;seed<=3000;seed++){const plan=plannerBuild(defaults,{seed});check(plan);unique.add(plan.stations.map(s=>s.drillId).join(','));}assert.ok(unique.size>=1000,`Only ${unique.size} distinct station combinations`);
const none=plannerBuild({...defaults,cages:0,turf:'none',machine:false,equipment:{balls:0,gloves:0,bats:0,cones:0,nets:0,screens:0,tees:0,catcherGear:0}});check(none);assert.equal(none.stations.length,1);assert.equal(Object.keys(drillLibrary.find(d=>d.id===none.stations[0].drillId).requirements).length,0);
let p={...plannerBuild(defaults,{seed:42}),id:'p',name:'Hitting practice',date:'2026-10-29'};check(p);const choice=availableDrills(p.settings,0,p.stations).find(d=>d.id!==p.stations[0].drillId);assert.ok(choice);const swapped=swapStation(p,0,choice.id);check(swapped);assert.equal(swapped.stations[0].drillId,choice.id);assert.notEqual(p.stations[0].drillId,choice.id);
p={...p,stations:p.stations.map((s,i)=>({...s,locked:i===0})),phases:p.phases.map((s,i)=>({...s,locked:i===0}))};const alternative=regeneratePlan(p,4321);check(alternative);assert.deepEqual(alternative.stations[0],p.stations[0]);assert.deepEqual(alternative.phases[0],p.phases[0]);assert.throws(()=>swapStation(p,0,choice.id));assert.throws(()=>changeDuration(p,0,9));
const resized=changeDuration(p,2,10);check(resized);assert.equal(resized.phases[2].duration,10);assert.equal(resized.phases[0].duration,p.phases[0].duration);const moved=movePhase(p,2,1);check(moved);assert.equal(moved.phases[3].title,p.phases[2].title);assert.equal(movePhase(p,0,1),p);
const softball=plannerBuild({...defaults,sport:'fastpitch',age:'8U'},{seed:65});check(softball);assert.ok(softball.stations.every(s=>drillLibrary.find(d=>d.id===s.drillId).minAge<=8));
console.log(`PASS: 120 distinct drills; ${unique.size} distinct valid station combinations across 3,000 seeds; resource/space/staff/group constraints, empty equipment, sport/age, immutable swaps, locks, retiming and reordering.`);

const one={...plannerBuild({...defaults,coaches:1},{seed:5}),id:'one',name:'Practice',date:''};assert.ok(one.phases.filter(p=>p.kind==='sequential').length>1);assert.ok(one.phases.length<=12);
for(const phase of one.phases.filter(p=>p.kind==='sequential')){const drill=drillLibrary.find(d=>d.id===phase.drillId);for(const[key,n]of Object.entries(drill.requirements))assert.ok(n<=resources(one.settings)[key]);}
const idx=one.phases.findIndex(p=>p.kind==='sequential');const alt=availableDrills(one.settings).find(d=>d.id!==one.phases[idx].drillId);const oneSwap=swapPhaseDrill(one,idx,alt.id);assert.equal(oneSwap.phases[idx].drillId,alt.id);assert.equal(oneSwap.phases[idx].duration,one.phases[idx].duration);check(oneSwap);
const ordered=movePhase(p,2,1);const regenerated=regeneratePlan(ordered,123);assert.deepEqual(regenerated.phases.map(p=>p.kind),ordered.phases.map(p=>p.kind));assert.deepEqual(regenerated.phases.map(p=>p.duration),ordered.phases.map(p=>p.duration));
console.log('PASS: sequential single-coach activities, per-block swap, and alternate generation preserve custom ordering/timing.');

const roster = Array.from({length:one.settings.players},(_,i)=>`Player ${i+1}`);
let preview = {...one, groups:[roster]};
for(let i=0;i<6;i++){
 const fresh = rebuildPracticePlan(preview, 5100+i);
 check(fresh);
 assert.notDeepEqual(fresh.phases.map(phase=>phase.drillId),preview.phases.map(phase=>phase.drillId));
 assert.deepEqual(fresh.groups.flat(),roster);
 assert.deepEqual(fresh.sizes,fresh.groups.map(group=>group.length));
 assert.equal(fresh.date,one.date);
 preview=fresh;
}
const restoredLegacy = {...one,stations:one.stations.map(({drillId,...station})=>station)};
check(rebuildPracticePlan(restoredLegacy, 32));
console.log('PASS: repeat regeneration before starting, roster regrouping and older drafts without drill IDs.');

const {readFileSync}=await import('node:fs');const vm=await import('node:vm');const ts=await import('typescript');const optionExports={};vm.runInNewContext(ts.default.transpileModule(readFileSync(new URL('../src/lib/coaching/practice-options.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.default.ModuleKind.CommonJS}}).outputText,{exports:optionExports});
const {additionalPriorities,simplifyPracticeSetup}=optionExports;
assert.equal(additionalPriorities({...defaults,focus:'hitting',priorities:['hitting','running','running','invalid']}).join(','),'running');
assert.equal(additionalPriorities({...defaults,focus:'throwing',priorities:['throwing','catching','infield']}).join(','),'infield');
assert.equal(additionalPriorities({...defaults,focus:'defense',priorities:['infield','outfield','team','hitting']}).join(','),'hitting');
const simple=simplifyPracticeSetup({...defaults,equipment:{nets:2,tees:1,screens:1,balls:0,gloves:0,bats:0,catcherGear:2}});assert.equal(Object.keys(simple.equipment).sort().join(','),'nets,screens,tees');assert.equal(simple.equipment.nets,2);assert.ok(resources(simple).balls>0);assert.equal(resources(simple).catcherGear,0);
console.log('PASS: primary focus excluded from additional priorities, stale/duplicate priorities removed, facility counts preserved and hidden legacy gear counts cleared.');

const timeExports={};vm.runInNewContext(ts.default.transpileModule(readFileSync(new URL('../src/lib/coaching/practice-time.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.default.ModuleKind.CommonJS}}).outputText,{exports:timeExports});
assert.equal(timeExports.timeLabel('00:00'),'12:00 AM');assert.equal(timeExports.timeLabel('12:00'),'12:00 PM');assert.equal(timeExports.timeLabel('17:05'),'5:05 PM');assert.equal(timeExports.timeValue(23,59),'23:59');assert.equal(timeExports.timeParts('bad').hour,17);
console.log('PASS: time picker noon/midnight, minute padding, legacy 24-hour storage and invalid-value fallback.');

const timerExports={};
vm.runInNewContext(ts.default.transpileModule(readFileSync(new URL('../src/lib/coaching/practice-timer.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.default.ModuleKind.CommonJS}}).outputText,{exports:timerExports});
const {advanceExpiredPracticeTimer}=timerExports;
const phases=[{duration:3},{duration:5}];
const running={phase:0,deadline:1000,seconds:180};
assert.equal(advanceExpiredPracticeTimer(running,phases,999),null);
const advanced=advanceExpiredPracticeTimer(running,phases,1000);
assert.deepEqual({...advanced},{phase:1,deadline:null,seconds:300});
assert.equal(advanceExpiredPracticeTimer(advanced,phases,5000),null);
assert.deepEqual({...advanceExpiredPracticeTimer({phase:1,deadline:1000,seconds:300},phases,1000)},{phase:1,deadline:null,seconds:0});
console.log('PASS: practice expiry advances once, leaves the next timer paused, and finishes the last block.');

const limited = {...defaults, sport:'baseball', age:'4U', players:4, coaches:2, cages:0, turf:'none', machine:false};
let unscheduled = {...plannerBuild(limited,{seed:1}),id:'unstarted',name:'Preview',date:''};
for(let attempt=0;attempt<4;attempt++){
 const revised=rebuildPracticePlan(unscheduled,1796900000000+attempt*71);
 const previousNames = practiceDrillNames(unscheduled);
 assert.ok(practiceDrillNames(revised).some(name => !previousNames.includes(name)),
  'Regeneration must change the visible drill names, even when every previously eligible drill was used.');
 assert.equal(revised.phases.at(-1).end,limited.minutes);
 assert.ok(revised.stations.every(station=>station.slotId==='dry'));
 unscheduled=revised;
}
console.log('PASS repeated regeneration of an unstarted, restricted-space youth practice.');

const unlocked = {...plannerBuild(defaults,{seed:67}),id:'group-practice',name:'Practice',date:''};
const protectedStation = {...unlocked.stations[2],locked:true};
const protectedPlan = {...unlocked,stations:unlocked.stations.map((station,index)=>index===2?protectedStation:station)};
const updatedPlan = rebuildPracticePlan(protectedPlan, 9813);
check(updatedPlan);
assert.deepEqual(updatedPlan.stations[2],protectedStation,'A locked drill stays with its original coach and group.');
assert.ok(practiceDrillNames(updatedPlan).some(name=>!practiceDrillNames(protectedPlan).includes(name)));
const allLocked = {...unlocked,stations:unlocked.stations.map(station=>({...station,locked:true}))};
assert.throws(()=>rebuildPracticePlan(allLocked,3),/Unlock a block/);
console.log('PASS regeneration introduces a visible drill, preserves a locked coach assignment, and reports fully locked plans.');

const firstDrillLocked = {...one,stations:[{...one.stations[0],locked:true}]};
const laterPhase = firstDrillLocked.phases.findIndex(phase=>phase.kind==='sequential'&&phase.sequence===1);
const editedLater = swapPhaseDrill(firstDrillLocked,laterPhase,alt.id);
assert.deepEqual(editedLater.stations,firstDrillLocked.stations);
assert.equal(editedLater.phases[laterPhase].drillId,alt.id);
assert.throws(()=>swapPhaseDrill(firstDrillLocked,idx,alt.id),/Unlock the drill/);
