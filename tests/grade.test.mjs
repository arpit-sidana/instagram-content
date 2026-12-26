import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LOOKS, writeLooks, renderPhoto, applyLook } from '../skills/instagram-edit/engine/grade.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "grade suite's [tests], "))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  return name => join(dir,name)
}
const ff = (...args) => execFileSync('ffmpeg',['-v','error','-nostdin','-filter_threads','1',...args])
const probe = file => JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',file])).streams
const picture = (file,expr) => {
  ff('-f','lavfi','-i',expr,'-frames:v','1','-threads','1',file)
  return file
}
const rgb = file => ff('-i',file,'-an','-pix_fmt','rgb24','-f','rawvideo','pipe:1')
const pixel = (data,x,y,w=96) => Array.from(data.subarray(3*(w*y+x),3*(w*y+x)+3))
function near(got,expected,delta=8) {
  for (let i=0; i<3; i++) assert(Math.abs(got[i]-expected[i])<=delta,got+' differs from '+expected)
}
function invert(file) {
  const lines = ['LUT_3D_SIZE 2']
  for (const b of [1,0]) for (const g of [1,0]) for (const r of [1,0]) lines.push([r,g,b].join(' '))
  writeFileSync(file,lines.join('\n')+'\n')
  return file
}

test('the seven RGB tables are reproducible and natural needs no table', t => {
  const path = fixture(t)
  assert.deepEqual(LOOKS.map(l=>l.key),['natural','alpine','pools','summer','ember','mist','print','juniper'])
  const selected = writeLooks(path('subset'),['ember','natural','alpine','ember'])
  assert.deepEqual(selected.map(l=>l.key),['natural','ember','alpine'])
  assert.deepEqual(readdirSync(path('subset')).sort(),['alpine.cube','ember.cube'])
  assert.throws(()=>writeLooks(path('subset'),['bad']),RangeError)
  assert.deepEqual(writeLooks(path('full')),LOOKS)
  for (const {key,name} of LOOKS.slice(1)) {
    const lines = readFileSync(path('full/'+key+'.cube'),'utf8').trim().split('\n')
    assert.equal(lines.length,33**3+2)
    assert.equal(lines[0],'TITLE "'+name+'"')
    assert.equal(lines[1],'LUT_3D_SIZE 33')
    assert.equal(lines.at(-1),'1.000000 1.000000 1.000000')
    assert(+lines[34].split(' ')[0]>.7)
  }
  assert.deepEqual(readFileSync(path('subset/alpine.cube')),readFileSync(path('full/alpine.cube')))
})

test('cover anchor, white borders, panels and full canvas transparency', t => {
  const path = fixture(t)
  const split = picture(path('split.png'), 'color=red:s=192x96,drawbox=x=96:w=96:h=96:c=blue:t=fill')
  const green = picture(path('green.png'),'color=lime:s=96x96')
  const overlay = picture(path('overlay.png'),'color=yellow:s=20x20,format=rgba,pad=96:96:8:8:color=black@0')
  const size = {width:96,height:96}
  const out = path('panels.jpg')
  renderPhoto({file:split,x:1,panels:[{file:green,left:52,top:52,width:32,height:32,border:6}],overlay},out,size)
  const [s] = probe(out)
  assert.equal(s.codec_name,'mjpeg')
  assert.equal(s.width,96)
  assert.equal(s.height,96)
  const bytes = readFileSync(out)
  assert(bytes.includes('ICC_PROFILE'))
  assert(bytes.includes('acsp'))
  const raw = rgb(out)
  near(pixel(raw,15,15),[255,255,0])
  near(pixel(raw,38,38),[0,0,255])
  near(pixel(raw,48,66),[255,255,255])
  near(pixel(raw,64,64),[0,255,0])
  const locked = path('locked.jpg')
  renderPhoto({file:split,x:1,zoom:1.5,panels:[
    {file:green,left:52,top:52,width:32,height:32,border:6,lockLook:true}
  ],overlay},locked,size,invert(path('negative.cube')))
  const negative=rgb(locked)
  near(pixel(negative,15,15),[255,255,0])
  near(pixel(negative,38,38),[255,255,0])
  near(pixel(negative,64,64),[0,255,0])
  assert.throws(()=>renderPhoto({file:split,zoom:.95},locked,size),/zoom/)
  const panels = [split,green,split].map((file,i)=>({file,left:0,top:i*32,width:96,height:32,x:i/2}))
  const tall = picture(path('tall.png'),'color=red:s=96x96,drawbox=y=48:w=96:h=48:c=blue:t=fill')
  panels[0] = {...panels[0],file:tall,y:0}
  panels[2] = {...panels[2],file:tall,y:1}
  renderPhoto({panels},out,size)
  const triptych = rgb(out)
  near(pixel(triptych,24,16),[255,0,0])
  near(pixel(triptych,24,48),[0,255,0])
  near(pixel(triptych,24,80),[0,0,255])
  assert.throws(()=>renderPhoto({file:split,overlay:split},out,size),/matching/)
  assert.throws(()=>renderPhoto({file:split,x:2},out,size),/between/)
  assert.deepEqual(rgb(out),triptych)
})

test('local corrections leave nearby patches alone and selective chroma spares other hues', t => {
  const path=fixture(t),size={width:96,height:96}
  const grey=picture(path('gray.png'),'color=gray:s=96x96')
  renderPhoto({file:grey,corrections:{masks:[{x:.5,y:.5,rx:.25,ry:.25,brightness:.15,sharpness:.2}] }},path('mask.jpg'),size)
  const region=rgb(path('mask.jpg'))
  near(pixel(region,48,48),[166,166,166])
  near(pixel(region,6,6),[128,128,128])
  const two=picture(path('hues.png'),'color=lime:s=96x96,drawbox=x=48:w=48:h=96:c=blue:t=fill')
  renderPhoto({file:two,corrections:{greens:-1}},path('leaf.jpg'),size)
  const hues=rgb(path('leaf.jpg'))
  near(pixel(hues,12,12),[182,182,182])
  near(pixel(hues,78,12),[0,0,255])
})

test('JPEG LUT grading uses RGB order, preserves dimensions and handles arbitrary path punctuation', t => {
  const path=fixture(t)
  const file=picture(path('image.png'),'color=red:s=96x96')
  const src=path('source.jpg'),out=path('variant.jpg')
  renderPhoto({file},src,{width:96,height:96})
  const lut=invert(path("invert [1],'x.cube"))
  applyLook(src,out,lut)
  near(pixel(rgb(out),45,45),[0,255,255])
  assert(readFileSync(out).includes('ICC_PROFILE'))
  assert.throws(()=>applyLook(src,src,lut),/separate/)
  applyLook(src,out,null)
  assert.deepEqual(readFileSync(out),readFileSync(src))
})

test('CFR grading skips exactly the opening frames, retains audio packets and handles silent video', t => {
  const path=fixture(t)
  const src=path('source.mp4'),out=path('cut.mp4'),silent=path('silent.mp4')
  const lut=invert(path('invert.cube'))
  ff('-f','lavfi','-i','color=red:s=96x128:r=24:d=0.5','-f','lavfi','-i','anullsrc=r=48000:cl=stereo:d=0.5',
    '-c:v','libx264','-threads','1','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac',src)
  applyLook(src,out,lut,{protectFrames:3})
  const [v,a]=probe(out)
  assert.equal(v.nb_read_frames,'12')
  assert.equal(v.avg_frame_rate,'24/1')
  assert.equal(v.color_space,'bt709')
  assert.equal(a.codec_name,'aac')
  const audio = file => ff('-i',file,'-map','0:a:0','-c:a','copy','-f','adts','pipe:1')
  assert.deepEqual(audio(out),audio(src))
  const raw=rgb(out),original=rgb(src)
  for(let f=0; f<12; f++){
    const point=pixel(original,48,f*128+67)
    near(pixel(raw,48,f*128+67),f<3?point:point.map(v=>255-v),12)
  }
  ff('-i',src,'-an','-c:v','copy',silent)
  applyLook(silent,out,lut)
  assert.equal(probe(out).length,1)
  assert.equal(probe(out)[0].nb_read_frames,'12')
  applyLook(silent,out,lut,{protectFrames:12})
  assert.deepEqual(readFileSync(out),readFileSync(silent))
})
