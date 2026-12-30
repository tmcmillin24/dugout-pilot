import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const geometry={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/responsive-layout.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:geometry});
const fixtures=[['iPad mini portrait',744,1133,false],['iPad mini landscape',1133,744,true],['iPad 11 portrait',834,1194,true],['iPad 11 landscape',1194,834,true],['iPad 13 portrait',1032,1376,true],['iPad 13 landscape',1376,1032,true],['split window',507,1032,false],['iPhone',393,852,false]];
for(const [name,width,,expected]of fixtures){const padding=width>=768?32:width>=600?24:18;const available=Math.min(width,width>=600?1180:720)-padding*2;const result=geometry.columnLayout(available,2);assert.equal(result.wide,expected,name);assert.ok(result.columnWidth<=available);if(result.wide){assert.ok(result.columnWidth>=350);assert.equal(result.columnWidth*2+22,available);}console.log(`${name}: ${available}pt content, ${result.wide?'two':'one'} column(s), ${result.columnWidth}pt per column`);}
// Exercise the actual component styles after each available-width update.
let measured=0;const exports={};const jsx=(type,props)=>({type,props});
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/components/responsive-columns.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>name==='react'?{Children:{toArray:x=>x},useState:()=>[measured,value=>{measured=value;}]}:name==='react-native'?{View:'View'}:name.includes('responsive-layout')?geometry:{jsx,jsxs:jsx}});
for(const width of [770,696,1116,320,968,507]){let tree=exports.ResponsiveColumns({children:['session details','space and equipment']});tree.props.onLayout({nativeEvent:{layout:{width}}});tree=exports.ResponsiveColumns({children:['session details','space and equipment']});const children=tree.props.children;assert.equal(tree.props.style.width,'100%');for(const child of children){assert.ok(child.props.style.width<=width);assert.equal(child.props.style.flexGrow,0);assert.equal(child.props.style.minWidth,0);}if(tree.props.style.flexDirection==='row')assert.equal(children.reduce((n,c)=>n+c.props.style.width,0)+22,width);}
console.log('PASS: actual column styles stay within their parent across resize; mini/11/13 portrait/landscape geometry. Native rendering still requires iPad checks.');

// Session setup has three equal fields per row at tablet widths.
for(const width of [696,770,968,1069,1116]){const result=geometry.columnLayout(width,3,22,210);assert.equal(result.wide,true);assert.equal(result.columnWidth*3+44,width);assert.ok(result.columnWidth>=210);}
assert.equal(geometry.columnLayout(357,3,22,210).wide,false);

const beforeHidden=measured;const hiddenTree=exports.ResponsiveColumns({children:['field','bench']});hiddenTree.props.onLayout({nativeEvent:{layout:{width:0}}});assert.equal(measured,beforeHidden,'Hidden panels must retain their last real width');

measured=770;const aligned=exports.ResponsiveColumns({children:['field','innings'],stretch:true});assert.equal(aligned.props.style.alignItems,'stretch');
measured=357;const stacked=exports.ResponsiveColumns({children:['field','innings'],stretch:true});assert.equal(stacked.props.style.alignItems,'flex-start');

// Exercise the web Screen, including its toolbar, navigation, and scroll gutters.
let screenWidth=2560, platform='web', openMenuPath=null;
const screens={};
const screenSource=readFileSync(new URL('../src/components/app-ui.tsx',import.meta.url),'utf8');
vm.runInNewContext(ts.transpileModule(screenSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
  exports:screens,
  require:name=>{
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
    if(name==='react')return {useEffect(){},useState:value=>value===null?[openMenuPath,next=>{openMenuPath=next;}]:[value,()=>{}]};
    if(name==='react-native')return {
      Platform:{get OS(){return platform;}},
      useWindowDimensions:()=>({width:screenWidth}),
      ScrollView:'ScrollView',View:'View',Pressable:'Pressable',
      StyleSheet:{create:value=>value,flatten:styles=>Object.assign({},...styles)},
    };
    if(name==='expo-router')return {usePathname:()=>'/lineups',Link:'Link'};
    if(name==='react-native-safe-area-context')return {useSafeAreaInsets:()=>({top:24,bottom:0})};
    if(name.includes('responsive-layout'))return geometry;
    if(name.includes('tab-bar-scroll'))return {useTabBarScroll:()=>({hidden:false})};
    if(name.includes('rules-assistant-provider'))return {useRulesAssistant:()=>null};
    return {};
  },
});
function findScreenNode(tree,test){
  if(!tree||typeof tree!=='object')return null;
  if(test(tree))return tree;
  for(const child of [tree.props?.children].flat(Infinity)){const found=findScreenNode(child,test);if(found)return found;}
  return null;
}
for(const [system,width,hasDesktopNav,cap,gutter] of [
  ['web',2560,true,1600,44],['web',1440,true,1600,44],
  ['web',1050,true,1600,32],['web',834,true,1600,24],['web',768,false,1600,24],
  ['web',390,false,1600,16],['ios',1366,false,1180,32],
]){
  platform=system;screenWidth=width;
  const tree=screens.Screen({title:'Layout test',children:'Content'});
  const content=findScreenNode(tree,node=>node.type==='ScrollView');
  const toolbar=findScreenNode(tree,node=>Array.isArray(node.props?.style)&&node.props.style[0]===screens.ui.toolbar);
  const desktopNav=findScreenNode(tree,node=>node.type?.name==='WebNavigation');
  const bottomNav=findScreenNode(tree,node=>node.type?.name==='BottomNavigation');
  assert.equal(!!desktopNav,hasDesktopNav);
  assert.equal(!!bottomNav,system==='ios');
  const burger=findScreenNode(tree,node=>node.props?.accessibilityLabel==='Open navigation menu');
  assert.equal(!!burger,system==='web'&&!hasDesktopNav);
  if (burger) {
    burger.props.onPress();
    const expanded=screens.Screen({title:'Layout test',children:'Content'});
    const expandedNav=findScreenNode(expanded,node=>node.type?.name==='WebNavigation');
    assert.ok(expandedNav);
    const dropdown=findScreenNode(expanded,node=>Array.isArray(node.props?.style)&&node.props.style[0]===screens.ui.webMenuPosition);
    assert.equal(dropdown.props.style[0].position,'absolute');
    const item=expandedNav.type(expandedNav.props).props.children.find(link=>link.props.destination.path==='/lineups');
    const lineupLink=item.type(item.props);
    assert.equal(lineupLink.props.href,'/lineups');
    assert.equal(lineupLink.props.children.props.style.minHeight,screens.ui.webMenuLink.minHeight);
    lineupLink.props.children.props.onPress();
    assert.equal(openMenuPath,null);
  }
  for(const styles of [content.props.contentContainerStyle,toolbar.props.style]){
    const applied=Object.assign({},...styles);
    assert.equal(applied.width,'100%');
    assert.equal(applied.maxWidth,cap);
    assert.equal(applied.paddingHorizontal,gutter);
  }
  if(desktopNav){
    const links=desktopNav.type(desktopNav.props).props.children;
    assert.equal(links.length,5);
    const item=links.find(link=>link.props.destination.path==='/lineups');
    const lineupLink=item.type(item.props);
    assert.equal(lineupLink.props.children.props.accessibilityState.selected,true);
    assert.equal(lineupLink.props.children.props.style.minHeight,screens.ui.desktopLink.minHeight);
    const wordmark=findScreenNode(toolbar,node=>node.props?.style===screens.ui.desktopBrand);
    assert.ok(wordmark.props.style.width>0,'The desktop toolbar gives the entire logo a stable width.');
    assert.equal(wordmark.props.style.flexShrink,0);
  }
}
console.log('PASS web navigation shows inline links at iPad Pro width and an expandable menu below it; native navigation retained.');

const brand={};
const brandSource=readFileSync(new URL('../src/components/brand-wordmark.tsx',import.meta.url),'utf8');
vm.runInNewContext(ts.transpileModule(brandSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
  exports:brand,require:name=>name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name==='react-native'?{
    Platform:{OS:'web'},StyleSheet:{create:style=>style},
  }:name==='expo-image'?{Image:'Image'}:'wordmark.jpg',
});
const logoTree=brand.BrandWordmark({});
const logo=findScreenNode(logoTree,node=>node.type==='Image');
const frame=findScreenNode(logoTree,node=>node.props?.children===logo);
assert.ok(frame.props.style.height>0,'The web logo must have a nonzero height before it loads.');
assert.equal(logo.props.style.width,'100%');
assert.equal(logo.props.style.height,'100%');
assert.equal(logo.props.contentFit,'contain');
console.log('PASS the marked logo reserves a visible web image box.');
