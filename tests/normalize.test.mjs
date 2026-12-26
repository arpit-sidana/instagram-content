import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { normalizeHLG } from '../skills/instagram-edit/engine/normalize.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "HLG [test], '"))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  return name => join(dir,name)
}
const ff = (...args) => execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-filter_threads','1',...args])
const probe = file => JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]))
const flags = (transfer='arib-std-b67',primaries='bt2020') =>
  ['-color_range','tv','-color_trc',transfer,'-color_primaries',primaries,'-colorspace','bt2020nc']
function clip(file, tags, audio=false) {
  ff('-f','lavfi','-i','testsrc2=s=160x90:r=30:d=1',
    ...(audio ? ['-f','lavfi','-i','anullsrc=cl=stereo:r=48000:d=1','-c:a','aac'] : []),
    '-c:v','libx264','-threads','1','-pix_fmt','yuv420p',...tags,
    '-metadata','location=+00.0000+000.0000/','-metadata','title=Private camera test',file)
  return file
}

test('display rendering maps a 10-bit neutral HLG ramp before reducing resolution', t => {
  const path=fixture(t), src=path('ramp.mkv'), dest=path('display.mp4')
  // Quarter, half, three-quarter and full HLG values in 10-bit studio range.
  ff('-f','lavfi','-i','nullsrc=s=384x216:r=30:d=0.2,format=yuv420p10le,geq=lum=64+219*(1+floor(X/96)):cb=512:cr=512',
    '-c:v','ffv1','-threads','1',...flags(),src)
  assert.deepEqual(normalizeHLG(src,dest,{maxSide:192}),{width:192,height:108,frames:6,fps:30,duration:.2,audio:false})
  const [v] = probe(dest).streams
  assert.equal(v.codec_name,'h264')
  assert.equal(v.pix_fmt,'yuv420p')
  assert.equal(v.color_range,'tv')
  assert.deepEqual([v.color_space,v.color_transfer,v.color_primaries],['bt709','bt709','bt709'])
  const raw=ff('-i',dest,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1')
  for(let i=0; i<4; i++){
    const u=(i+1)/4
    const y = u<=.5 ? u*u/3 : (Math.exp((u-.55991073)/.17883277)+.28466892)/12
    const target = 255*(4.1*y/(1+3.3*y))**.48
    const p=3*(192*54+24+i*48)
    for (const value of raw.subarray(p,p+3)) assert(Math.abs(value-target)<5,'Unexpected neutral patch '+i+' value '+value)
  }
})

test('rotation, time selection and audio survive without source tags', t => {
  const path=fixture(t), src=clip(path('base.mp4'),flags(),true)
  const rotated=path('portrait.mov'), dest=path('ready.mp4')
  ff('-i',src,'-map','0','-c','copy','-metadata:s:v:0','rotate=90',rotated)
  assert(probe(rotated).streams[0].side_data_list.some(s=>Math.abs(s.rotation)===90))
  assert(Object.keys(probe(rotated).format.tags).some(k=>k.includes('location')))
  const result=normalizeHLG(rotated,dest,{fps:24,in:.2,duration:.5,maxSide:0})
  assert.deepEqual(result,{width:90,height:160,frames:12,fps:24,duration:.5,audio:true})
  const {streams,format}=probe(dest)
  assert.equal(streams[1].codec_name,'aac')
  assert(Math.abs(+streams[1].duration-.5)<.002)
  assert(!streams[0].side_data_list?.some(s=>s.rotation))
  assert(!/location|gps|Private camera test/i.test(JSON.stringify([format.tags,...streams.map(s=>s.tags)])))
  assert.throws(()=>normalizeHLG(dest,path('twice.mp4')),/HLG/)
  const full=normalizeHLG(src,dest)
  assert.equal(full.width,160)
  assert.equal(full.frames,30)
  const packets = file => ff('-i',file,'-map','0:a','-c:a','copy','-f','adts','pipe:1')
  assert.deepEqual(packets(src),packets(dest))
})

test('rejects unsupported transfer functions and ambiguous metadata without overwriting', t => {
  const path=fixture(t), dest=path('protected.mp4')
  writeFileSync(dest,'unchanged')
  for(const [name,tags] of [['pq',flags('smpte2084')],['unknown',[]],['sdr',flags('bt709')],['mismatch',flags('arib-std-b67','bt709')]]){
    const src=clip(path(name+'.mp4'),tags)
    assert.throws(()=>normalizeHLG(src,dest),/Rec. 2020 HLG/)
  }
  assert.throws(()=>normalizeHLG(dest,dest),/separate/)
  assert.equal(readFileSync(dest,'utf8'),'unchanged')
  assert(!readdirSync(path('')).some(x=>x.startsWith('.hlg-')))
})
