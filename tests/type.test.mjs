import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdtempSync,existsSync,rmSync,copyFileSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {renderType} from '../skills/instagram-edit/engine/type.mjs';

const face=[
  '/System/Library/Fonts/Supplemental/Arial.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf',
  process.env.WINDIR && join(process.env.WINDIR,'Fonts','arial.ttf'),
].find(path=>path&&existsSync(path));
const filters=spawnSync('ffmpeg',['-hide_banner','-filters'],{encoding:'utf8'});
const skip=!face?'No local test font':!filters.stdout?.includes('drawtext')?'No FFmpeg drawtext':false;
const size={width:640,height:260};
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'title-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const font=join(dir,"face's %{n}, [1].ttf");
  copyFileSync(face,font);
  return {dir,dest:join(dir,'proof.png'),line:{font,size:27,text:'A leaf',x:320,y:20}};
}
function pixels(file){
  const bytes=execFileSync('ffmpeg',['-v','error','-i',file,'-frames:v','1','-f','rawvideo','-pix_fmt','rgba','pipe:1']);
  assert.equal(bytes.length,size.width*size.height*4);
  return bytes;
}
function bounds(buf,y0,y1){
  let left=Infinity,right=-1,top=Infinity,bottom=-1;
  for(let y=y0;y<y1;y++)for(let x=0;x<size.width;x++){
    if(!buf[(y*size.width+x)*4+3])continue;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  assert.ok(left<=right);
  return {left,right,top,bottom};
}

test('renders literal accented punctuation and exact visible ink anchors on transparent pixels',{skip},t=>{
  const {dest,line}=fixture(t);
  const lines=[
    {...line,text:"Café d’été · 50% : [x], '%{n}' \\ ;",align:'left',x:20,shadow:false,color:'#D97845'},
    {...line,text:'Étude',y:100,shadow:false},
    {...line,text:'Quiet',x:615,y:190,align:'right',shadow:false},
  ];
  assert.equal(renderType(lines,dest,size),dest);
  const p=pixels(dest), first=bounds(p,0,80), center=bounds(p,80,180), last=bounds(p,180,260);
  assert.equal(first.left,20);assert.equal(first.top,20);
  assert.ok(Math.abs((center.left+center.right+1)/2-320)<=.5);assert.equal(center.top,100);
  assert.equal(last.right+1,615);assert.equal(last.top,190);
  assert.equal(p[3],0);
  let opaque=0,edge=0;
  for(let i=0;i<80*size.width*4;i+=4){
    if(!p[i+3])continue;
    assert.deepEqual([...p.subarray(i,i+3)],[217,120,69]);
    if(p[i+3]===255)opaque++;else edge++;
  }
  assert.ok(opaque&&edge);
  assert.throws(()=>renderType(lines,dest,size),/exists/);
});
test('FFmpeg expansions stay literal and the default shadow has translucent edges',{skip},t=>{
  const {dest,line,dir}=fixture(t);
  const literal=join(dir,'literal.png'),simple=join(dir,'simple.png');
  renderType([{...line,text:'%{n}',shadow:false}],literal,size);
  renderType([{...line,text:'0',shadow:false}],simple,size);
  renderType([{...line,text:'%{n}'}],dest,size);
  const width=file=>{const b=bounds(pixels(file),0,size.height);return b.right-b.left+1};
  assert.ok(width(literal)>width(simple)*2);
  assert.ok(width(dest)>width(literal));
  const p=pixels(dest);
  assert.ok(p.some((v,i)=>i%4===3&&v>0&&v<255&&p[i-1]===0));
});
test('rejects clipping, unsupported glyphs, malformed font and invalid inputs without a partial PNG',{skip},t=>{
  const {dest,line,dir}=fixture(t);
  const broken=join(dir,'broken.ttf');
  writeFileSync(broken,'invalid');
  for(const override of [
    {size:'14:drawbox'},{size:NaN},{x:'5'},{y:Infinity},{y:-1},{align:'justify'},
    {text:'a\nb'},{text:'a\rb'},{text:' '},{text:'x\u0000'},{color:'#000000:alpha=1'},
    {shadow:1},{font:'relative.ttf'},{font:broken},{text:'\u{10FFFF}'},
  ])assert.throws(()=>renderType([{...line,...override}],dest,size));
  for(const override of [{x:2},{y:255},{x:0,align:'left'},{text:'W'.repeat(180)}]) {
    assert.throws(()=>renderType([line,{...line,...override}],dest,size),/clip/);
  }
  assert.throws(()=>renderType([line],dest,{width:2.5,height:5}));
  assert.throws(()=>renderType([line],'relative.png',size));
  assert.equal(existsSync(dest),false);
  assert.equal(readFileSync(broken,'utf8'),'invalid');
});

test('private review card is standalone and refuses malformed sections or overwrites',{skip},t=>{
  const {dir,dest,line}=fixture(t)
  const input=join(dir,'note.json'), fonts={regular:line.font,bold:line.font,title:line.font}
  const note={title:'Test film',subtitle:'Short review',fonts,sections:[{label:'TEST',lines:['One cue']}]}
  const run=()=>spawnSync(process.execPath,['skills/instagram-edit/scripts/review-card.mjs',input,dest],{encoding:'utf8'})
  writeFileSync(input,JSON.stringify({...note,sections:[]}))
  assert.match(run().stderr,/one to five sections/)
  assert.equal(existsSync(dest),false)
  writeFileSync(input,JSON.stringify(note))
  const result=run()
  assert.equal(result.status,0,result.stderr)
  const before=readFileSync(dest)
  assert.deepEqual([before.readUInt32BE(16),before.readUInt32BE(20)],[1250,1820])
  assert.match(run().stderr,/EEXIST/)
  assert.deepEqual(readFileSync(dest),before)
})
