// Compare named rectangles in two aligned display-referred stills or movie frames.
// Usage: node compare-regions.mjs /path/to/local-plan.json > report.json
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import assert from 'node:assert/strict'
if(!process.argv[2])throw new Error('Provide a JSON array of local comparisons. See references/photographic-review.md.')
const dir=dirname(resolve(process.argv[2]))
const plan=JSON.parse(readFileSync(process.argv[2],'utf8'))
assert(Array.isArray(plan)&&plan.length>0)
function readFrame(path,t){
 const file=resolve(dir,path)
 const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,color_transfer:stream_side_data=rotation','-of','json',file])).streams[0]
 assert(meta&&!['arib-std-b67','smpte2084'].includes(meta.color_transfer),'Tone-map to the intended SDR output first')
 const w=meta.width,h=meta.height
 assert(!meta.side_data_list?.some(d=>d.rotation),'Apply rotation before measuring')
 const bytes=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','3',...(t?['-ss',String(t)]:[]),'-i',file,'-map','0:v:0','-frames:v','1','-vf','scale=in_range=auto:out_range=pc,format=rgb24','-f','rawvideo','pipe:1'],{maxBuffer:3*w*h+4096})
 assert.equal(bytes.length,3*w*h)
 return {w,h,bytes}
}
const round=x=>Math.round(x*1000)/1000
function stats({w,h,bytes:b},rect){
 const [x0,y0,n,m]=rect
 assert(rect.every(Number.isInteger)&&x0>=0&&y0>=0&&n>1&&m>1&&x0+n<=w&&y0+m<=h)
 let lo=0,hi=0,s=0,dev=0,sat=0,edge=0,red=0,green=0,blue=0
 let bins=new Uint32Array(256),last=new Float32Array(n)
 for(let y=0;y<m;y++){
  let prev=0
  for(let x=0;x<n;x++){
   const i=3*((y0+y)*w+x+x0),r=b[i],g=b[i+1],a=b[i+2],v=.2126*r+.7152*g+.0722*a
   s+=v;dev+=v*v;red+=r;green+=g;blue+=a
   sat+=Math.max(r,g,a)-Math.min(r,g,a)
   lo+=v<4;hi+=v>251;bins[Math.round(v)]++
   if(x)edge+=Math.abs(v-prev)
   if(y)edge+=Math.abs(v-last[x])
   last[x]=v;prev=v
  }
 }
 const N=m*n
 function pct(t){let total=0;for(let i=0;i<256;i++){total+=bins[i];if(total>=N*t)return i}}
 return {luma:round(s/N),p05:pct(.05),p95:pct(.95),spread:round(Math.sqrt(Math.max(0,dev/N-(s/N)**2))),chroma:round(sat/N),rgb:[red,green,blue].map(k=>round(k/N)),adjacent:round(edge/(2*N-m-n)),darkPct:round(100*lo/N),brightPct:round(100*hi/N)}
}
const results=[]
for(let q of plan){
 const a=readFrame(q.before,q.beforeSeconds??q.seconds??0),b=readFrame(q.after,q.afterSeconds??q.seconds??0)
 assert(a.w===b.w&&a.h===b.h,'Match framing and dimensions before comparison')
 for(let [name,rect] of Object.entries(q.regions)){
  const before=stats(a,rect),after=stats(b,rect)
  let total=0
  for(let y=rect[1];y<rect[1]+rect[3];y++){
   const start=3*(y*a.w+rect[0]);for(let i=start;i<start+rect[2]*3;i++)total+=Math.abs(a.bytes[i]-b.bytes[i])
  }
  results.push({shot:q.shot,region:name,rect,before,after,meanAbsRGBChange:round(total/(rect[2]*rect[3]*3))})
 }
}
console.log(JSON.stringify(results,null,2))
