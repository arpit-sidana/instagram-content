// Validate a local, integer-rate straight-cut Meta Edits assembly before staging it.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const [file,rate,observed]=process.argv.slice(2),fps=Number(rate)
assert(file&&Number.isInteger(fps)&&fps>=1&&fps<=120,'Expected Timing.tsv and integer fps, optionally an observed cuts JSON file')
const dir=path.dirname(fs.realpathSync(file))
const [columns,...rows]=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim()).map(line=>line.split('\t'))
for(const name of ['Layer','File','Start frame','End frame exclusive'])assert(columns.includes(name),'Missing '+name)
const pad=n=>String(n).padStart(2,'0')
const tc=n=>pad(Math.floor(n/fps/60))+':'+pad(Math.floor(n/fps)%60)+'.'+pad(n%fps)
const shots=[]
let at=0
for(const row of rows){
 const read=k=>row[columns.indexOf(k)]
 if(read('Layer')!=='Picture')continue
 const base=read('File'),start=read('Start frame'),stop=read('End frame exclusive')
 assert(/^\d+$/.test(start)&&/^\d+$/.test(stop)&&+start===at&&+stop>at,'Unexpected timing at '+base)
 assert(!path.isAbsolute(base)&&/\.(mp4|mov|m4v)$/i.test(base),'Expected a relative movie path')
 const asset=fs.realpathSync(path.resolve(dir,base))
 assert(asset.startsWith(dir+path.sep)&&fs.statSync(asset).isFile(),'Clip outside pack')
 const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file','-select_streams','v:0','-count_frames','-show_entries','stream=width,height,nb_read_frames,avg_frame_rate,duration','-of','json',asset],{encoding:'utf8'})).streams
 assert.equal(streams.length,1,base)
 const v=streams[0],[a,b]=v.avg_frame_rate.split('/').map(Number)
 assert.equal(a/b,fps,base+' fps')
 assert.equal(+v.nb_read_frames,stop-at,base+' length')
 assert(Math.abs(+v.duration*fps-(stop-at))<.1,base+' duration')
 if(shots.length)assert.equal(shots[0].size,v.width+'x'+v.height,base+' canvas')
 shots.push({name:read('Description')||base,file:base,start:at,end:+stop,tc:tc(at),size:v.width+'x'+v.height})
 at=+stop
}
assert(shots.length>0,'No picture rows')
const cuts=shots.slice(1).map(x=>x.start)
if(observed)assert.deepEqual(JSON.parse(fs.readFileSync(observed,'utf8')),cuts,'Native cuts differ from the timing sheet')
console.log(JSON.stringify({fps,frames:at,duration:tc(at),cuts,verifiedAgainstObservedCuts:!!observed,shots},null,2))
