import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {renderTimeline} from '../skills/instagram-edit/engine/timeline.mjs'
import {prepareResolve} from '../skills/instagram-edit/engine/resolve.mjs'

const skip=['ffmpeg','ffprobe'].some(tool=>spawnSync(tool,['-version']).status!==0)&&'Needs FFmpeg'
function temp(t){
  const dir=fs.mkdtempSync(join(tmpdir(),'internal-edit-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return s=>join(dir,s)
}
const ff=(...args)=>execFileSync('ffmpeg',['-nostdin','-v','error',...args],{maxBuffer:4*1024*1024})
test('local mixed-rate project embeds safe Lua data, title frames and audio handles', {skip},t=>{
  const f=temp(t)
  const still=f('sky.jpg'), title=f('art.png'), mix=f('tone.wav')
  ff('-f','lavfi','-i','color=c=navy:s=64x112','-frames:v',1,'-update',1,still)
  ff('-f','lavfi','-i','color=c=white@0.7:s=64x112,format=rgba','-frames:v',1,'-update',1,title)
  ff('-f','lavfi','-i','sine=frequency=250:duration=11:sample_rate=48000',mix)
  const size={width:64,height:112}
  renderTimeline({fps:30,clips:[{file:still,frames:6}],audio:mix},f('one.mp4'),f('one'),size)
  renderTimeline({fps:24,clips:[{file:still,frames:257}],overlays:[
    {file:title,startFrame:1,endFrame:22,fadeIn:3,fadeOut:5},
    {file:title,startFrame:10,endFrame:24}
  ]},f('two.mp4'),f('two'),size)
  fs.writeFileSync(f('tone.cube'),'LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n')
  const manifest={name:'Edit "draft"',timelines:[{name:'Wide',stage:'one',fps:30},
    {name:'Bird',stage:'two',fps:24,mix:'tone.wav',luts:['tone.cube']}],cards:['sky.jpg']}
  fs.writeFileSync(f('project.json'),JSON.stringify(manifest))
  const result=prepareResolve(f('project.json'),f('build'))
  const lua=fs.readFileSync(result.script,'utf8')
  const render=fs.readFileSync(result.render,'utf8')
  assert.deepEqual(fs.readdirSync(result.masters),[])
  assert.deepEqual(result.timelines.map(t=>[t.file,t.frames,t.fps,!!t.audio]),[['01 Wide',6,30,true],['02 Bird',257,24,true]])
  assert(!/\b(io|os|require|debug|ffi|dofile|loadfile)\b|DeleteRenderJob|CreateProject|LoadProject/.test(render))
  for(const s of ['GetTimelineCount()==#batch.jobs','GetRenderCodecs("mov")','queued.OutputFilename==job.file','project:StartRendering(ids,false)'])assert(render.includes(s))
  assert(!fs.existsSync(result.backup))
  assert(!/\b(io|os|require|debug|ffi|dofile|loadfile)\b|StartRendering|LoadProject|DeleteProject/.test(lua))
  for(const s of ['Edit \\034draft\\034','ProjectLibraryType=="Local"','CreateProject(','SaveProject(','ExportProject(',
    'SetLUT(1,','tone.cube','SetFades(','fadeIn=3','track=3','GetEnd(true)','SetEnd(stop+0.001,true,false)'])assert(lua.includes(s),s)
  for(const [i,rate] of [30,24].entries()){
    const file=result.timelines[i].audio
    const a=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams[0]
    assert.equal(+a.sample_rate,48000)
    assert.equal(+a.duration_ts,([6,257][i]+2)*48000/rate)
    const pcm=ff('-i',file,'-f','s16le','-')
    assert(pcm.subarray(-2*48000/rate*4).every(value=>value===0))
  }
  assert.throws(()=>prepareResolve(f('project.json'),f('build')),/EEXIST/)
  manifest.timelines[1].luts=[]
  fs.writeFileSync(f('project.json'),JSON.stringify(manifest))
  assert.throws(()=>prepareResolve(f('project.json'),f('new')),/LUT path/)
  assert(!fs.existsSync(f('new')))
})
test('reject duplicate timeline names before creating any folder',t=>{
  const f=temp(t)
  fs.writeFileSync(f('config.json'),JSON.stringify({name:'Study',timelines:[{name:'Same'},{name:'same'}]}))
  assert.throws(()=>prepareResolve(f('config.json'),f('project')),/Duplicate/)
  assert(!fs.existsSync(f('project')))
})
