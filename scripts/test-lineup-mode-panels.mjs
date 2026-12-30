import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const jsx=(type,props,key)=>({type,props,key});let mode='defense',viewport=834,viewportHeight=1194,isPad=true,platform='ios',defenseWidth=0;
const responsive={};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/responsive-layout.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:responsive});
const source=readFileSync(new URL('../src/app/(tabs)/lineups.tsx',import.meta.url),'utf8').replace('function LineupBoard(', 'export function LineupBoard(').replace('function Defense(', 'export function Defense(');
const exports={};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>name==='react'?{useState:value=>value===0?[defenseWidth,next=>{defenseWidth=next;}]:[typeof value==='string'&&['defense','batting','pitching'].includes(value)?mode:value,()=>{}]}:name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name==='react-native'?{useWindowDimensions:()=>({width:viewport,height:viewportHeight}),Platform:{get OS(){return platform;},get isPad(){return isPad;}},View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:x=>x}}:name.includes('responsive-layout')?responsive:name.includes('team-provider')?{useTeams:()=>({active:null})}:name.includes('team-plans')?{defenseLimit:()=>3,hasPlan:()=>true}:name.includes('coaching-provider')?{useCoaching:()=>({writable:true,commit(){}})}:name.includes('coaching-ui')?{c:{group:{},row:{},grow:{}}}:name.includes('app-ui')?{ui:{},palette:{}}:name.includes('/board')?{POSITIONS:[],playersForPosition:()=>[],defensiveMode:()=>"manual",fieldInnings:()=>0,dayFieldInnings:()=>0}:{}});
const find=(tree,key)=>{if(!tree||typeof tree!=='object')return null;if(tree.key===key)return tree;for(const child of [tree.props?.children].flat(Infinity)){const result=find(child,key);if(result)return result;}return null;};
let defenseType;
for(mode of ['defense','batting','pitching','defense','batting']){
 const tree=exports.LineupBoard({board:{players:[{id:'p'}],games:[{id:'g'}],activeGameId:'g'},scroll:{},initialMode:mode});
 const panel=find(tree,'defense-panel');assert.ok(panel,'Defense remains mounted when changing modes');defenseType??=panel.props.children.type;assert.equal(panel.props.children.type,defenseType);assert.equal(panel.props.collapsable,false);assert.equal(panel.props.style.display,mode==='defense'?'flex':'none');assert.equal(panel.props.accessibilityElementsHidden,mode!=='defense');assert.equal(panel.props.pointerEvents,mode==='defense'?'auto':'none');assert.equal(!!find(tree,'batting-panel'),mode==='batting');assert.equal(!!find(tree,'pitching-panel'),mode==='pitching');
}
const field={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/defensive-diamond.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:field,require:name=>name==='react'?{useState(){throw Error('Field must not perform a measured-width second render');}}:name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name==='react-native'?{useWindowDimensions:()=>({width:viewport,height:viewportHeight}),Platform:{OS:'ios',get isPad(){return isPad;}},View:'View',StyleSheet:{create:x=>x}}:name.includes('/board')?{POSITIONS:[]}:name.includes('app-ui')?{palette:{}}:{}});
const tree=field.DefensiveDiamond({board:{players:[]},positions:{},onPosition(){}});assert.equal(tree.props.style.aspectRatio,420/460);assert.equal(tree.props.onLayout,undefined);assert.equal(tree.props.children[0].props.transition,0);
console.log('PASS: Defense retains a distinct native container across mode changes, is hidden/noninteractive off-mode, and uses one-pass field sizing. Native visual transition still needs device verification.');

mode='defense';
for(const width of [600,744,834,1024,1194,1366]){viewport=width;const actions=find(exports.LineupBoard({board:{players:[{id:'p'}],games:[{id:'g'}],activeGameId:'g'},scroll:{},initialMode:mode}),'lineup-actions');assert.equal(actions.props.style.flexDirection,'row');assert.equal(actions.props.children[0].props.style.flex,1);assert.equal(actions.props.children[1].props.style.flex,1);}
viewport=390;assert.equal(find(exports.LineupBoard({board:{players:[{id:'p'}],games:[{id:'g'}],activeGameId:'g'},scroll:{},initialMode:mode}),'lineup-actions').props.style.flexDirection,'row');
isPad=false;viewport=834;assert.equal(find(exports.LineupBoard({board:{players:[{id:'p'}],games:[{id:'g'}],activeGameId:'g'},scroll:{},initialMode:mode}),'lineup-actions').props.style.flexDirection,'row');
console.log('PASS iPad actions share equal widths at mini/11/13 portrait and landscape widths; phone actions also share one row.');
function actionCells(node){if(!node||typeof node!=='object')return [];if(node.type==='View'&&node.props?.style?.flex===1&&node.props.style.minWidth===0)return [node];return [node.props?.children].flat(Infinity).flatMap(actionCells);}
for(const width of [320,390,744,834,1194,1366]){viewport=width;isPad=width>=600;for(mode of ['batting','pitching']){const actions=find(exports.LineupBoard({board:{players:[{id:'p'}],games:[{id:'g'}],activeGameId:'g'},scroll:{},initialMode:mode}),'lineup-actions');assert.equal(actions.props.style.flexDirection,'row');const cells=actionCells(actions);assert.equal(cells.length,2);for(const cell of cells)assert.equal(cell.props.style.flex,1);}}
console.log('PASS Batting and Pitching each have two equal-width actions on phone and tablet widths.');

const defenseBoard={players:[],defensiveLineups:[],games:[]};const defenseGame={positions:{},pitchers:{},day:1};
for(const [w,h] of [[744,1133],[834,1194],[1024,1366],[1133,744],[1194,834],[1366,1024]]){viewport=w;viewportHeight=h;const defense=exports.Defense({board:defenseBoard,game:defenseGame,update(){}});assert.equal(!!find(defense,'landscape-defense'),w>h);assert.equal(!!find(defense,'portrait-defense'),w<h);const portrait=find(defense,'portrait-defense');if(portrait){assert.equal(portrait.props.stretch,true);for(const column of portrait.props.children){assert.equal(column.props.style[1].justifyContent,'space-between');}}else{const landscape=find(defense,'landscape-defense');assert.equal(landscape.props.style.alignItems,'stretch');assert.equal(landscape.props.children[1].props.children[1].props.style.marginTop,'auto');for(const column of landscape.props.children)assert.equal(column.props.style.justifyContent,undefined);}}
console.log('PASS mini/11/13 orientation layouts: portrait keeps its original bottom alignment; landscape removes distributed gaps and places rosters beside each other.');


platform='web';
viewport=2560;
for(const [containerWidth,sideBySide,expectedField] of [[1512,true,550],[900,true,378],[759,false,540],[358,false,358]]){
 const before=find(exports.Defense({board:defenseBoard,game:defenseGame,update(){}}),'web-defense');
 before.props.onLayout({nativeEvent:{layout:{width:containerWidth}}});
 const layout=find(exports.Defense({board:defenseBoard,game:defenseGame,update(){}}),'web-defense');
 assert.equal(!!layout.props.style[1],sideBySide);
 assert.equal(layout.props.children[0].props.style[1].width,expectedField);
 assert.ok(expectedField<=containerWidth);
 if(sideBySide){
  assert.equal(layout.props.style[1].alignItems,'stretch');
  for(const column of layout.props.children){
   assert.equal(column.props.children.at(-1).props.style.marginTop,'auto');
  }
 }
}
console.log('PASS web Defense reflows based on its measured panel width, even in a wide browser.');
