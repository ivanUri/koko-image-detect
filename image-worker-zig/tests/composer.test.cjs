const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const path = require('node:path');
// No browser or npm dependency is needed for the model/DOM wiring tests.
function createCanvas(width,height) {
  const context={font:"",measureText(value){return {width:Array.from(value).length*(Number(this.font.match(/([\d.]+)px/)?.[1])||16)*.5}}};
  for(const name of ["save","restore","translate","rotate","clearRect","drawImage","fillRect","fillText","beginPath","roundRect","rect","setLineDash","fill","stroke","clip","moveTo","lineTo"])context[name]=()=>{};
  return {width,height,getContext:()=>context,toDataURL:()=>"data:image/png;base64,AA=="};
}
class Node {
 constructor(){this.children=[];this.value="";this.handlers={};this.style={};this.dataset={};this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.clientWidth=800;this.clientHeight=700;this.hidden=false;this.complete=true;this.naturalWidth=120;this.naturalHeight=120;this.width=120;this.height=120;this.canvas=createCanvas(120,120);}
 addEventListener(n,f){(this.handlers[n]??=[]).push(f)} setAttribute(){} removeAttribute(){} remove(){} append(...n){this.children.push(...n)} replaceChildren(){this.children=[]} querySelector(){return null} focus(){} scrollIntoView(){} click(){for(const f of this.handlers.click||[])f({target:this,preventDefault(){},stopPropagation(){}})} getContext(){const c=this.canvas.getContext('2d');const draw=c.drawImage.bind(c);c.drawImage=(image,...rest)=>draw(image.canvas||image,...rest);return c} toDataURL(){return this.canvas.toDataURL('image/png')} async decode(){} }
const nodes=new Map();
const document={addEventListener(){},body:new Node(),querySelector(s){if(!nodes.has(s))nodes.set(s,new Node());return nodes.get(s)},querySelectorAll(){return []},createElement(){return new Node()}};
const store=new Map(); const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
const context={localStorage,document,console,crypto:require('node:crypto').webcrypto,TextEncoder,Uint8Array,DataView,Blob,atob,URL,Image:Node,window:{matchMedia:()=>({matches:false}),confirm:()=>true},setTimeout,clearTimeout};
let source=fs.readFileSync(process.env.KOKOW_TEST_JS || path.join(__dirname,'../src/assets/images.js'),'utf8').replace(/\}\)\(\);\s*$/, 'globalThis.test={setOutputs(v){outputs=v},getOutputs(){return outputs},showOutput,saveActiveEditor,exportOutput,getLayers(){return layers},getFrame(){return frame},setFrame(v){frame=v},undo,redo,rememberHistory,writeZip,crc32,setProgress,createLayer,selectLayer,duplicateSelected,deleteSelected,reorderSelected,scaleTemplate,currentTemplate,applyAll,editSelected,layerLayout,drawLayer,findTarget,cleanLayer,validateTemplate,replaceBatch,openProject,boundaryStats,fastInpaint,chooseEraserMode,compositeErased,commitRaster,createPlacedLayer,tableCells,resizeTable,setComposerTool};})();');
vm.createContext(context);vm.runInContext(source,context);
const t=context.test;
(async()=>{
 // Synthetic gradient: affected pixels should recover the original linear gradient,
 // and pixels outside the mask (including transparency) must remain exactly identical.
 const W=24,H=18,original=new Uint8ClampedArray(W*H*4),mask=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x;original.set([80+x*2+y,100+x+y,130+y,200+x],i*4);
   if((x>=8&&x<=13&&y>=5&&y<=11)||(x===0&&y>=4&&y<=6))mask[i]=255;
 }
 const damaged=new Uint8ClampedArray(original);
 for(let i=0;i<mask.length;i++)if(mask[i])damaged.set([0,0,0,original[i*4+3]],i*4);
 const stats=t.boundaryStats(damaged,mask,W,H);
 assert.equal(t.chooseEraserMode('auto',stats),'fast');
 const repaired=t.fastInpaint(damaged,mask,W,H,stats);
 for(let i=0;i<mask.length;i++){
   assert.equal(repaired[i*4+3],damaged[i*4+3]);
   for(let c=0;c<3;c++){
     if(!mask[i])assert.equal(repaired[i*4+c],damaged[i*4+c]);
     else assert.ok(Math.abs(repaired[i*4+c]-original[i*4+c])<=4);
   }
 }
 const texture=new Uint8ClampedArray(damaged);
 for(let i=0;i<mask.length;i++)if(!mask[i])texture.set([i%2?0:255,0,0,255],i*4);
 assert.equal(t.chooseEraserMode('auto',t.boundaryStats(texture,mask,W,H)),'ai');
 assert.throws(()=>t.fastInpaint(damaged,new Uint8Array(mask.length).fill(255),W,H));
 const fakeAI=new Uint8ClampedArray(damaged.length).fill(240);
 const composed=t.compositeErased(damaged,fakeAI,repaired,mask,W,H,true);
 for(let i=0;i<mask.length;i++)for(let c=0;c<4;c++)if(!mask[i]||c===3)assert.equal(composed[i*4+c],damaged[i*4+c]);
 const url=createCanvas(120,120).toDataURL('image/png');
 t.setOutputs([{url,file:{name:'a.png'}},{url,file:{name:'b.png'}}]);
 t.showOutput(0,false);t.getLayers()[0].text='first';
 const erasedUrl='data:image/png;base64,AQ==';
 t.commitRaster(t.getOutputs()[0],erasedUrl);
 assert.equal(t.getOutputs()[0].url,erasedUrl);
 t.undo();assert.equal(t.getOutputs()[0].url,url);assert.equal(t.getLayers()[0].text,'first');
 t.redo();assert.equal(t.getOutputs()[0].url,erasedUrl);
 t.showOutput(1,false);assert.equal(t.getOutputs()[1].url,url);t.showOutput(0,false);
 assert.equal(t.getOutputs()[0].url,erasedUrl);

 t.rememberHistory();t.getLayers()[0].text='changed';t.undo();assert.equal(t.getLayers()[0].text,'first');t.redo();assert.equal(t.getLayers()[0].text,'changed');
 assert.equal(t.createLayer().font,'Calibri Light');
 assert.equal(Object.hasOwn(t.createLayer(),'strokeWidth'),false);assert.equal(Object.hasOwn(t.createLayer(),'shadow'),false);
 t.editSelected('font','Calibri Regular');t.editSelected('angle',45);t.editSelected('tracking',2);t.editSelected('background',true);t.editSelected('underline',true);
 const originalLayer=t.getLayers()[0];t.duplicateSelected();assert.equal(t.getLayers().length,2);assert.equal(t.getLayers()[1].font,'Calibri Regular');assert.notEqual(t.getLayers()[1].id,originalLayer.id);t.deleteSelected();assert.equal(t.getLayers().length,1);
 const template=t.currentTemplate(), scaled=t.scaleTemplate(template,240,360);assert.equal(scaled.layers[0].size,originalLayer.size*2);assert.equal(scaled.layers[0].angle,45);assert.equal(scaled.layers[0].tracking,4);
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
 const project={version:1,kind:'kokow-image-studio',mode:'text',images:[{name:'import.png',url,editor:{layers:[{text:'imported',font:'Old Unsupported Font',angle:30}],frame:{template:'none'}}}]};
 await t.openProject({name:'project.json',size:100,text:async()=>JSON.stringify(project)});
 assert.equal(t.getOutputs().length,1);assert.equal(t.getLayers()[0].text,'imported');assert.equal(t.getLayers()[0].angle,30);assert.equal(t.getLayers()[0].font,'Calibri Light');
 // P0: geometry, fitting and rendering use original image coordinates.
 const ctx=createCanvas(800,800).getContext('2d');
 const box=t.createPlacedLayer('box',{x:10,y:20},{x:110,y:55});assert.equal(box.font,'Calibri Light');
 box.text='Thông số sản phẩm dài nhiều dòng';box.size=40;
 const fit=t.layerLayout(ctx,box,800,800,0);
 assert.equal(fit.blockWidth,100);assert.equal(fit.blockHeight,35);
 assert.ok(fit.size<40);assert.ok(fit.lines.length*fit.lineHeight<=35-fit.padding*2);
 assert.ok(Math.max(...fit.lineWidths)<=100-fit.padding*2);
 assert.equal(t.createPlacedLayer('box',{x:0,y:0},{x:2,y:20}),null);
 t.drawLayer(ctx,box,fit);
 const dim=t.createPlacedLayer('dimension',{x:30,y:20},{x:30,y:100});assert.equal(dim.font,'Calibri Regular');
 assert.equal(dim.dimAngle,90);assert.equal(dim.dimLength,80);assert.equal(dim.dimLine,false);
 assert.ok(dim.x>30);assert.equal(dim.y,60);
 const diagonal=t.createPlacedLayer('dimension',{x:10,y:10},{x:40,y:50});
 assert.equal(diagonal.dimLength,50);assert.ok(Math.abs(diagonal.dimAngle-53.130102354)<.001);
 dim.text='32 mm';let strokes=0;ctx.stroke=()=>strokes++;
 t.drawLayer(ctx,dim,t.layerLayout(ctx,dim,800,800,0));assert.equal(strokes,0);
 dim.dimLine=true;t.drawLayer(ctx,dim,t.layerLayout(ctx,dim,800,800,0));assert.equal(strokes,1);
 const table=t.createPlacedLayer('table',{x:10,y:10},{x:110,y:90});table.cells[0]='Mã';table.cells[1]='8805';
 t.resizeTable(table,3,3);assert.equal(table.cells[0],'Mã');assert.equal(table.cells[1],'8805');assert.equal(table.cells[2],'');
 table.columnWeights=[1,2,1];const cells=t.tableCells(table);
 assert.equal(cells[0].width,25);assert.equal(cells[1].width,50);
 assert.equal(cells.reduce((sum,cell)=>sum+cell.width*cell.height,0).toFixed(4),'8000.0000');
 const labels=[];ctx.fillText=value=>labels.push(value);
 t.drawLayer(ctx,table,t.layerLayout(ctx,table,800,800,0));
 assert.ok(labels.includes('Mã'));assert.ok(labels.includes('8805'));assert.ok(!labels.includes('Bảng'));
 const rich=t.scaleTemplate({version:1,width:120,height:120,layers:[box,dim,table],frame:{template:'none'}},240,240);
 assert.equal(rich.layers[0].boxWidth,200);assert.equal(rich.layers[1].dimLength,160);assert.equal(rich.layers[2].cells[1],'8805');
 assert.equal(t.cleanLayer({...table,rows:999,cols:999}).cells.length,120);
 t.getLayers().push(box,dim,table);t.selectLayer(dim.id);const oldX=dim.x;
 t.editSelected('dimOffset',dim.dimOffset-5);assert.equal(dim.x,oldX+5);
 t.undo();assert.equal(t.getLayers().find(l=>l.id===dim.id).x,oldX);
 t.redo();assert.equal(t.getLayers().find(l=>l.id===dim.id).x,oldX+5);
 t.saveActiveEditor();assert.ok((await t.exportOutput(t.getOutputs()[0])).startsWith('data:image/png;base64,'));
 const p0Project={...project,images:[{name:'p0.png',url,editor:{layers:[box,dim,table],frame:{template:'none'}}}]};
 await t.openProject({name:'p0.json',size:100,text:async()=>JSON.stringify(p0Project)});
 assert.equal(t.getLayers()[2].kind,'table');assert.equal(t.getLayers()[2].cells[1],'8805');
 console.log('PASS: P0 box fit/wrap, dimension anchors and optional line, weighted table / cells, scaling, undo/redo and project import/export');
 const previous=t.getOutputs();await t.openProject({name:'invalid.json',size:100,text:async()=>JSON.stringify({...project,images:[{name:'x',url:'https://example.invalid/image.png'}]})});
 assert.equal(t.getOutputs(),previous);
 console.log('PASS: gradient fill, mask/alpha preservation, auto mode, raster undo/redo; typography, copy/delete, undo/redo, proportional templates, batch apply/replace, project validation/open, PNG path, ZIP structure, progress');
})().catch(e=>{console.error(e);process.exitCode=1});


