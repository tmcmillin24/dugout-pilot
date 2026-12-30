import { drillLibrary } from './drill-library.js';
import { drillExamples } from './drill-examples.js';
const purposes={hitting:'Connect a repeatable hitting movement to controlled contact or a clear at-bat decision.',throwing:'Build a clean exchange, balanced footwork and an accurate throwing decision before adding speed.',infield:'Read the ball, secure it under control and prepare the right next play.',outfield:'Improve the first step, route, communication and backup decision.',running:'Recognize the situation and choose a controlled running decision rather than moving automatically.',catching:'Rehearse receiving, recovery footwork or communication with controlled repetitions.',team:'Make every player explain a responsibility, then walk the team through the same situation.'};
const gearNames={balls:'Practice balls',gloves:'Gloves',bats:'Bat',cones:'Cones / base markers',nets:'Net',screens:'Protective screen',tees:'Batting tee',catcherGear:'Complete catcher protective gear',machine:'Pitching machine'};
const sessionBlocks={
 warmup:{name:'Warm-up and easy catch',purpose:'Prepare players to move comfortably before station work.',steps:['Have players jog down a clear lane and walk back.','Have them shuffle down the lane facing sideways. Turn to face the other way and shuffle back.','If there’s a clear throwing lane and everyone has a glove, pair players up for easy, short throws. Skip catch if space is tight or throwing hurts.'],example:'Players move down the marked lane with easy shuffles, walk back outside the lane, then change movement on the coach’s signal. For optional catch, partners begin close enough to throw comfortably without forcing distance.',cue:'Controlled movement first; comfortable throws only.'},
 intro:{name:'Show the cue + organize groups',purpose:'Make the station assignments and expectations clear before players begin.',steps:['Tell each player their group and where to start.','Show the group one full rep of the drill.','Point out where to wait and where the group goes next.'],example:'Coach names Group A and sends them to their waiting spot. The station coach demonstrates one rep while everyone watches, asks a player to repeat the cue, and starts only after the working lane is clear.',cue:'Know your group, your waiting spot and your first job.'},
 team:{name:'Team decisions',purpose:'Connect individual responsibilities to a shared game situation.',steps:['Spread players out at their fielding positions. Leave the bats and balls aside.','Call a situation, like one out, runner on first, ground ball to shortstop. Ask where the throw goes and who covers the base.','Walk through the play, then try a different situation.'],example:'With a runner on first and one out, describe a ground ball to shortstop. Ask the shortstop where the first play is, the second baseman who covers second, and the outfielders where they back up. Walk the movement without a live ball, then change the situation.',cue:'Say the situation, name your job, then move.'},
 wrap:{name:'Reset + one takeaway',purpose:'Finish with one useful learning point and an orderly equipment reset.',steps:['Stop the drills and bring everyone together.','Ask each group for one thing they learned and when they’d use it in a game.','Put away the gear and tell players what you’ll work on next time.'],example:'One group shares “get the glove out front” and explains how it helps on a ground ball. Another shares its running cue. Coaches stop swings and throws before players collect equipment.',cue:'One cue, one game application.'}
};
export function practiceBlockTitle(title) {
 return title === 'Movement + throwing preparation' ? sessionBlocks.warmup.name : title;
}

const legacyDetails = {
 warmup: 'Begin with controlled dynamic movement.',
 intro: 'Demonstrate one cue, identify ',
 team: 'Bring everyone together. Rehearse situations without live swings or hard throws:',
 wrap: 'Each group shares one cue and its game application.',
};
export function practiceDrillSteps(id, name, kind, instructions) {
 const guide = drillGuide(id, name, kind);
 const saved = instructions?.trim();
 if (!saved || (legacyDetails[kind] && saved.startsWith(legacyDetails[kind]))) return guide?.steps ?? [];
 return drillInstructions(saved.split(' Coaching cue:')[0]);
}

export function drillInstructions(notes = '') {
 return notes.trim().split(/(?<=[.!?])\s+|\n+/).map(step=>step.trim()).filter(Boolean);
}
export function drillGuide(id,name,kind){
 const block=sessionBlocks[kind]??Object.values(sessionBlocks).find(b=>b.name===practiceBlockTitle(name));
 if(block)return {id:`session-${kind??block.name}`,name:block.name,purpose:block.purpose,equipment:['Clear marked area; basic equipment only when needed'],setup:'Bring the group together where everyone can see and hear the coach. Keep movement and waiting areas separate.',roles:'The coach demonstrates and checks understanding; players take turns explaining or showing the task.',steps:block.steps,example:block.example,cue:block.cue,check:'Check that every player understands the task before increasing pace.',finish:'Keep the demonstration and transitions within the scheduled block, then move to the next activity together.',safety:'Keep walkthroughs dry. Stop if a player reports discomfort or another group enters the working area.',suggestedMinutes:[]};
const drill=drillLibrary.find(d=>d.id===id)||drillLibrary.find(d=>d.name===name);if(!drill)return null;
 const gear=Object.keys(drill.requirements).map(key=>gearNames[key]??key);
 const dry=!drill.requirements.balls;const hitting=drill.space==='cage'||drill.space==='bat';
 const setup=hitting?'Use the assigned cage or exclusively reserved hitting area. Set a clear waiting spot outside the swing lane. The coach controls when the next player enters.':'Use the assigned clear area. Mark a starting spot, a working lane and a waiting spot; keep other station traffic out of that lane.';
 const roles=drill.minPlayers>=2?'Show the drill with a pair or the roles named below. Have waiting players watch for the coaching cue, then exchange roles after a short set.':'The coach demonstrates first, then one player performs the example while the next waits clear. Use pairs only where the instructions describe partner work.';
 const safety=drill.requirements.catcherGear?'Use complete, correctly fitted catcher protection for the live-ball or gear-based activity. If it is not available, choose a dry catcher drill instead.':hitting?'Only one active hitter in the hitting area. Retrieve balls and change players only after the bat and any machine are safely stopped. An adult operates the machine; a front-toss coach stays behind the protective screen.':dry?'Keep this a dry or walk-through activity as described. Do not add live pitches, swings, hard throws or approaching runners to make it harder.':'Start with the easy short tosses or rollers described. Keep release and receiving lanes clear; stop a rep when another player enters the lane.';
 return {id:drill.id,name:drill.name,purpose:purposes[drill.category],equipment:gear.length?gear:['Clear coach-designated space; no special equipment'],setup,roles,steps:drillInstructions(drill.how),example:drillExamples[drill.id],cue:drill.cue,check:'Watch one complete repetition before giving feedback. Ask the player to repeat the cue, then demonstrate it again; change one instruction at a time.',finish:'Use short sets and exchange the roles described above. Include setup, demonstrations, player changes and collection within the scheduled block; do not turn the whole block into uninterrupted throws or swings.',safety,suggestedMinutes:drill.minutes};
}

export function drillGuideChoices(){return drillLibrary.map(d=>({id:d.id,name:d.name,category:d.category}));}
