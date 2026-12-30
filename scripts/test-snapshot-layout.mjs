import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const jsx=(type,props,key)=>({type,props,key}),keys=['AVG','OBP','ERA','H','R','BB'];let width=834,height=1194;let platform='ios';
const source=readFileSync(new URL('../src/components/season-snapshot.tsx',import.meta.url),'utf8').replace('function Snapshot(', 'export function Snapshot('),exports={};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>name==='react'?{useState:initial=>[initial,()=>{}],useRef:value=>({current:value}),useEffect(){}}:name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name==='react-native'?{Platform:{get OS(){return platform;}},useWindowDimensions:()=>({width,height}),View:'View',Text:'Text',Pressable:'Pressable',StyleSheet:{create:x=>x}}:name.includes('responsive-layout')?{webWorkspaceLayout:w=>({desktop:w>=1050})}:name.includes('use-account-preference')?{useAccountPreference:()=>({value:keys,error:'',save(){}})}:name.includes('snapshot-metrics')?{SNAPSHOT_DEFAULTS:keys,snapshotMetrics:()=>keys.map(key=>({key,label:key,value:1}))}:name.includes('stat-data')?{statsSource:()=>({stats:{p:{batting:{H:1}}},gamesPlayed:3,gamesPlayedExact:true}),seasonKey:()=> '2026',formatStat:v=>String(v)}:name.includes('app-ui')?{palette:{},ui:{}}:name.includes('coaching-ui')?{c:{}}:{}});
function find(node,key){if(!node||typeof node!=='object')return null;if(node.key===key)return node;for(const child of [node.props?.children].flat(Infinity)){const found=find(child,key);if(found)return found;}return null;}
for(const [w,h] of [[744,1133],[834,1194],[1024,1366],[1133,744],[1194,834],[1366,1024]]){width=w;height=h;const tree=exports.Snapshot({board:{},storageKey:'test'}),strip=find(tree,'landscape-stat-strip'),grid=find(tree,'portrait-stat-grid');assert.equal(!!strip,w>h);assert.equal(!!grid,w<h);if(strip){assert.equal(strip.props.style.flexDirection,'row');assert.equal(strip.props.children.length,6);strip.props.children.forEach((cell,i)=>{assert.equal(cell.props.style[0].flex,1);assert.equal(!!cell.props.style[1],i>0);});}if(grid){assert.equal(grid.props.style.flexWrap,'wrap');assert.equal(grid.props.children[0].props.style[0].minHeight,112);}}
console.log('PASS snapshot layout: six equal landscape cells with five separators; original portrait tiles retained for mini/11/13 sizes.');

platform='web';
for (const [w,h,desktop] of [[2560,1440,true],[1440,1600,true],[390,844,false]]) {
 width=w;height=h;
 const tree=exports.Snapshot({board:{},storageKey:'web'});
 assert.equal(!!find(tree,'landscape-stat-strip'),desktop);
 assert.equal(!!find(tree,'portrait-stat-grid'),!desktop);
}
console.log('PASS browser stats use the available width at desktop and mobile sizes.');
