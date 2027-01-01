const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const path = require('node:path');
// No browser or npm dependency is needed for the model/DOM wiring tests.
function createCanvas(width,height) {
  const context={font:"",measureText:value=>({width:Array.from(value).length*8})};
  for(const name of ["save","restore","translate","rotate","clearRect","drawImage","fillRect","strokeText","fillText","beginPath","roundRect","rect","setLineDash","fill","stroke"])context[name]=()=>{};
  return {width,height,getContext:()=>context,toDataURL:()=>"data:image/png;base64,AA=="};
}
class Node {
 constructor(){this.children=[];this.value="";this.handlers={};this.style={};this.dataset={};this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.clientWidth=800;this.clientHeight=700;this.hidden=false;this.complete=true;this.naturalWidth=120;this.naturalHeight=120;this.width=120;this.height=120;this.canvas=createCanvas(120,120);}
 addEventListener(n,f){(this.handlers[n]??=[]).push(f)} setAttribute(){} removeAttribute(){} remove(){} append(...n){this.children.push(...n)} replaceChildren(){this.children=[]} querySelector(){return null} focus(){} scrollIntoView(){} click(){for(const f of this.handlers.click||[])f({target:this,preventDefault(){},stopPropagation(){}})} getContext(){const c=this.canvas.getContext('2d');const draw=c.drawImage.bind(c);c.drawImage=(image,...rest)=>draw(image.canvas||image,...rest);return c} toDataURL(){return this.canvas.toDataURL('image/png')} async decode(){} }
const nodes=new Map();
const document={addEventListener(){},body:new Node(),querySelector(s){if(!nodes.has(s))nodes.set(s,new Node());return nodes.get(s)},querySelectorAll(){return []},createElement(){return new Node()}};
const store=new Map(); const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
const context={localStorage,document,console,crypto:require('node:crypto').webcrypto,TextEncoder,Uint8Array,DataView,Blob,atob,URL,Image:Node,window:{matchMedia:()=>({matches:false}),confirm:()=>true},setTimeout,clearTimeout};
let source=fs.readFileSync(process.env.KOKOW_TEST_JS || path.join(__dirname,'../src/assets/images.js'),'utf8').replace(/\}\)\(\);\s*$/, 'globalThis.test={setOutputs(v){outputs=v},getOutputs(){return outputs},showOutput,saveActiveEditor,exportOutput,getLayers(){return layers},getFrame(){return frame},setFrame(v){frame=v},undo,redo,rememberHistory,writeZip,crc32,setProgress,createLayer,selectLayer,duplicateSelected,deleteSelected,reorderSelected,scaleTemplate,currentTemplate,applyAll,editSelected,layerLayout,drawLayer,findTarget,cleanLayer,validateTemplate,replaceBatch,openProject};})();');
vm.createContext(context);vm.runInContext(source,context);
const t=context.test;
(async()=>{
 const url=createCanvas(120,120).toDataURL('image/png');
 t.setOutputs([{url,file:{name:'a.png'}},{url,file:{name:'b.png'}}]);
 t.showOutput(0,false);t.getLayers()[0].text='first';
 t.rememberHistory();t.getLayers()[0].text='changed';t.undo();assert.equal(t.getLayers()[0].text,'first');t.redo();assert.equal(t.getLayers()[0].text,'changed');
 t.editSelected('font','Georgia');t.editSelected('angle',45);t.editSelected('tracking',2);t.editSelected('background',true);t.editSelected('underline',true);
 const original=t.getLayers()[0];t.duplicateSelected();assert.equal(t.getLayers().length,2);assert.equal(t.getLayers()[1].font,'Georgia');assert.notEqual(t.getLayers()[1].id,original.id);t.deleteSelected();assert.equal(t.getLayers().length,1);
 const template=t.currentTemplate(), scaled=t.scaleTemplate(template,240,360);assert.equal(scaled.layers[0].size,original.size*2);assert.equal(scaled.layers[0].angle,45);assert.equal(scaled.layers[0].tracking,4);
 assert.throws(()=>t.validateTemplate({version:1,width:0,height:1,layers:[]}));
 t.setFrame({template:'outline' ,x:null,y:null,width:null,height:null});
 t.showOutput(1,false);t.getLayers()[0].text='second';
 t.showOutput(0,false);assert.equal(t.getLayers()[0].text,'changed');assert.equal(t.getFrame().template,'outline');
 t.saveActiveEditor();
 await t.applyAll(); assert.equal(t.getOutputs()[1].editor.layers[0].text,'changed');assert.ok(t.getOutputs()[1].editor.history.length);
 const png=await t.exportOutput(t.getOutputs()[0]);assert.ok(png.startsWith('data:image/png;base64,'));
 const bytes=new Uint8Array([1,2,3]);const zip=t.writeZip([{name:'a.png',data:bytes}]);assert.equal(new DataView(await zip.arrayBuffer()).getUint32(0,true),0x04034b50);
 t.setProgress(1,2);assert.equal(nodes.get('#progress-percent').textContent,'50%');
 nodes.get('#replace-from').value='changed'; nodes.get('#replace-to').value='localized'; t.replaceBatch();
 assert.equal(t.getOutputs()[0].editor.layers[0].text,'localized');assert.equal(t.getOutputs()[1].editor.layers[0].text,'localized');
 const project={version:1,kind:'kokow-image-studio',mode:'text',images:[{name:'import.png',url,editor:{layers:[{text:'imported',font:'Georgia',angle:30}],frame:{template:'none'}}}]};
 await t.openProject({name:'project.json',size:100,text:async()=>JSON.stringify(project)});
 assert.equal(t.getOutputs().length,1);assert.equal(t.getLayers()[0].text,'imported');assert.equal(t.getLayers()[0].angle,30);
 const previous=t.getOutputs();await t.openProject({name:'invalid.json',size:100,text:async()=>JSON.stringify({...project,images:[{name:'x',url:'https://example.invalid/image.png'}]})});
 assert.equal(t.getOutputs(),previous);
 console.log('PASS: typography, copy/delete, undo/redo, proportional templates, batch apply/replace, project validation/open, PNG path, ZIP structure, progress');
})().catch(e=>{console.error(e);process.exitCode=1});
