import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderTimeline } from '../skills/instagram-edit/engine/timeline.mjs'
import { exportTimeline } from '../skills/instagram-edit/engine/interchange.mjs'

const skip = ['ffmpeg','ffprobe'].some(tool=>spawnSync(tool,['-version']).status!==0) && 'Install FFmpeg and ffprobe'
const xmlSkip = skip || (spawnSync('xmllint',['--version']).status !== 0 && 'Install xmllint for the XML round trip')
const ff = (...args)=>execFileSync('ffmpeg',['-nostdin','-v','error',...args])
function fixture(t, sound = true) {
  const dir = fs.mkdtempSync(join(tmpdir(), "clip's & color # 缩略图 %-"))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const pack = join(dir,'kit'), dest = join(dir,'cut.fcpxml')
  const file = join(dir,'shot.png'), audio = join(dir,'original.wav')
  ff('-f','lavfi','-i','testsrc2=size=64x112','-frames:v','1','-update','1',file)
  if (sound) ff('-f','lavfi','-i','sine=frequency=400:sample_rate=48000:duration=1',audio)
  const clips = [3,9,17].map((frames,i)=>({file,frames,name:'A & B <'+i+'> "scene"'}))
  renderTimeline({fps:30,clips,audio:sound ? audio : undefined},join(dir,'movie.mp4'),pack,{width:64,height:112})
  return {dir,pack,dest,sheet:join(pack,'Timing.tsv')}
}

test('FCPXML with reordered timing columns parses and links exact, clean shots and one full-length mix', {skip:xmlSkip}, t=>{
  const {pack,dest,sheet} = fixture(t)
  const old = fs.readFileSync(sheet,'utf8').trimEnd().split('\n')
  const items = old.map(s=>s.split('\t')).map(row=>[row[4],row[3],row[1],row[0],row[2]].join('\t'))
  items.splice(1,0,'Title\t14\tOverlays/01.png\tOverlay\t2')
  fs.writeFileSync(sheet,'\uFEFF'+items.join('\r\n')+'\r\n')
  const title = 'One & two <03> "it’s here" 🍃'
  const info = exportTimeline(pack,30,title,dest)
  assert.deepEqual(info,{fps:30,frames:29,width:64,height:112,cuts:[3,12],audio:true})
  const xpath = expr=>execFileSync('xmllint',['--nonet','--xpath',expr,dest],{encoding:'utf8'}).trim()
  const attr = field=>xpath('string('+field+')')
  assert.equal(attr('/fcpxml/@version'),'1.9')
  assert.equal(attr('//project/@name'),title)
  assert.equal(attr('//format/@frameDuration'),'1/30s')
  assert.equal(attr('//format/@width'),'64')
  assert.equal(attr('//format/@height'),'112')
  assert.match(attr('//format/@colorSpace'),/Rec\. 709/)
  assert.equal(attr('//sequence/@duration'),'29/30s')
  assert.equal(attr('//sequence/@format'),attr('//format/@id'))
  assert.equal(xpath('count(//spine/asset-clip)'),'3')
  assert.equal(xpath('count(//asset/media-rep)'),'4')
  assert.equal(xpath('count(//asset-clip[@lane="-1"])'),'1')
  const starts = ['0s','3/30s','12/30s','0s']
  const durations = ['3/30s','9/30s','17/30s','29/30s']
  for (const [i,file] of ['Clips/01.mp4','Clips/02.mp4','Clips/03.mp4','Audio.m4a'].entries()) {
    const clip = '//spine/asset-clip['+(i+1)+']'
    const path = i===3 ? '//spine/asset-clip[1]/asset-clip[@lane="-1"]' : clip
    const ref = attr(path+'/@ref')
    const asset = '//asset[@id="'+ref+'"]'
    assert.equal(attr(path+'/@offset'),starts[i])
    assert.equal(attr(path+'/@duration'),durations[i])
    assert.equal(attr(asset+'/@duration'),durations[i])
    const url = attr(asset+'/media-rep[@kind="original-media"]/@src')
    assert.equal(fileURLToPath(url),fs.realpathSync(join(pack,file)))
  }
  assert.equal(attr('//spine/asset-clip[1]/@name'),'A & B <0> "scene"')
  assert(!fs.readFileSync(dest,'utf8').includes('.png'))
  assert.throws(()=>exportTimeline(pack,30,title,dest),/fresh/)
})

test('a silent edit has no audio connection and never reads sources outside its pack', {skip}, t=>{
  const {pack,dest,sheet,dir} = fixture(t,false)
  const original = fs.readFileSync(sheet,'utf8')
  const info = exportTimeline(pack,30,'Silent',dest)
  assert.equal(info.audio,false)
  assert(!/lane=|hasAudio=|\.m4a/.test(fs.readFileSync(dest,'utf8')))
  const other = join(dir,'other.fcpxml')
  const fail = (text,re)=>{
    fs.writeFileSync(sheet,text)
    assert.throws(()=>exportTimeline(pack,30,'Bad',other),re)
    assert(!fs.existsSync(other))
  }
  fail(original.replace('Clips/01.mp4','../movie.mp4'),/outside/)
  fail(original.replace('Clips/02.mp4\t3\t12','Clips/02.mp4\t4\t12'),/continuous/)
  fail(original.replace('Clips/03.mp4\t12\t29','Clips/03.mp4\t12\t32'),/length/)
  fail(original.replace('End frame exclusive','End'),/column/)
  fs.writeFileSync(sheet,original)
  assert.throws(()=>exportTimeline(pack,24,'Bad rate',other),/frame rate/)
})
