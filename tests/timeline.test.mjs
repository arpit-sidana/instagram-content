import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderTimeline } from '../skills/instagram-edit/engine/timeline.mjs'

const checkCuts = fileURLToPath(new URL('../skills/instagram-edit/scripts/edits-timeline.mjs', import.meta.url))
const available = ['ffmpeg', 'ffprobe'].every(bin => spawnSync(bin, ['-version']).status === 0)
const size = { width:64, height:64 }
const ff = (...args) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-threads', '2', ...args])
const streams = path => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path])).streams
const packetHash = file => ff('-i', file, '-map', '0:a', '-c:a', 'copy', '-f', 'hash', '-hash', 'sha256', '-').toString()
const still = (path, filter) => ff('-f', 'lavfi', '-i', filter, '-frames:v', '1', '-update', '1', path)
function timelineTest(name, fn) {
  test(name, { skip:available ? false : 'Install ffmpeg and ffprobe to run media tests' }, t => {
    const dir = fs.mkdtempSync(join(tmpdir(), 'timeline-'))
    t.after(() => fs.rmSync(dir, { recursive:true, force:true }))
    const path = name => join(dir, name)
    const build = (item, key = 'movie') => renderTimeline(item, path(key+'.mp4'), path(key), size)
    fn({ path, build, dir })
  })
}

function grey(file) {
  const raw = ff('-i', file, '-map', '0:v', '-f', 'rawvideo', '-pix_fmt', 'gray', '-')
  const stride = size.width*size.height
  return Array.from({length:raw.length/stride}, (_,n) => raw[stride*n + stride/2 + size.width/2])
}
function audioPeak(file, from, to) {
  const bytes = ff('-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 's16le', '-')
  let peak = 0
  for (let i = Math.round(from*48000); i < Math.round(to*48000); ++i) peak = Math.max(peak, Math.abs(bytes.readInt16LE(i*2)))
  return peak
}

timelineTest('still JPEG and PNG crops, centered defaults, one-frame cuts and a silent master', ({path, build, dir}) => {
  const wide = path("pan el's %02d.png"), tall = path('tall.jpg')
  still(wide, 'color=gray:s=192x64,drawbox=x=0:y=0:w=64:h=64:color=black:t=fill,drawbox=x=128:y=0:w=64:h=64:color=white:t=fill')
  still(tall, 'color=black:s=64x128,drawbox=x=0:y=64:w=64:h=64:color=white:t=fill')
  const p = build({name:'Study', fps:24, clips:[
    {file:wide, x:0, frames:1, name:'Left\tpanel\nfirst'},
    {file:wide, frames:2}, {file:wide, x:1, frames:3},
    {file:tall, y:0, frames:2}, {file:tall, y:1, frames:2}
  ]})
  assert.equal(p.frames, 10)
  assert.equal(p.audio, null)
  assert.deepEqual(p.cuts, [1,3,6,8])
  assert.equal(streams(path('movie.mp4')).length, 1)
  assert.deepEqual(grey(path('movie.mp4')).map(x => Math.round(x/128)), [0,1,1,2,2,2,0,0,2,2])
  assert.deepEqual(fs.readdirSync(path('movie/Clips')).sort(), ['01.mp4','02.mp4','03.mp4','04.mp4','05.mp4'])
  const sheet = path('movie/Timing.tsv')
  const result = JSON.parse(execFileSync(process.execPath, [checkCuts,sheet,'24']))
  assert.deepEqual(result.cuts, p.cuts)
  assert.equal(result.shots[0].name, 'Left panel first')
  assert(!fs.readFileSync(sheet, 'utf8').includes(dir))
  assert(!fs.existsSync(path('movie/Audio.m4a')))
})

timelineTest('movie in point, resampling to 30 fps, source audio alignment and silence across gaps', ({path, build}) => {
  const movie = path('shot.mp4'), photo = path('image.png')
  ff('-f', 'lavfi', '-i', "color=black:s=64x64:r=24:d=1,drawbox=color=white:t=fill:enable='gte(t,0.5)'",
    '-f', 'lavfi', '-i', "sine=f=440:r=44100:d=1,volume=0:enable='lt(t,0.48)'",
    '-c:v', 'libx264', '-c:a', 'aac', movie)
  still(photo, 'color=black:s=64x64')
  const item = { fps:30, clips:[{file:photo, frames:9}, {file:movie, in:.5, frames:15}, {file:photo, frames:6}] }
  const p = build({...item, audio:'source'})
  assert.equal(p.duration, 1)
  assert.equal(p.audio, 'Audio.m4a')
  const pixels = grey(path('movie.mp4'))
  assert.deepEqual(pixels.map(y => y > 128), Array.from({length:30}, (_, i) => i >= 9 && i < 24))
  assert(audioPeak(path('movie.mp4'), .03,.23) < 10)
  assert(audioPeak(path('movie.mp4'), .33,.43) > 1000)
  assert(audioPeak(path('movie.mp4'), .85,.97) < 10)
  assert.equal(packetHash(path('movie.mp4')), packetHash(path('movie/Audio.m4a')))
  for (const c of p.clips) assert.equal(streams(path('movie/' + c.file)).length, 1)
  build(item, 'silent')
  assert.equal(streams(path('silent.mp4')).length, 1)
})

timelineTest('transparent full-canvas title, exact overlay boundaries and opacity ramps crossing a cut', ({path, build}) => {
  const photo = path('black.png'), title = path('letter.png')
  still(photo, 'color=black:s=64x64')
  still(title, 'color=white:s=16x16,format=rgba,pad=32:32:8:8:color=black@0')
  const p = build({fps:25, clips:[{file:photo,frames:6},{file:photo,frames:9}], overlays:[
    {file:title,startFrame:2,endFrame:10,fadeIn:2,fadeOut:2},
    {file:title,startFrame:11,endFrame:13}
  ]})
  const t = streams(path('movie/Overlays/01.png'))[0]
  assert.deepEqual([t.width,t.height,t.pix_fmt], [64,64,'rgba'])
  assert.equal(p.overlays.length, 2)
  assert(grey(path('movie/Clips/01.mp4')).every(x => x < 5))
  const values = grey(path('movie.mp4'))
  assert.deepEqual(values.map(y=>Math.round(y/128)), [0,0,0,1,2,2,2,2,1,0,0,2,2,0,0])
  assert.match(fs.readFileSync(path('movie/Assembly.txt'),'utf8'), /Fade down from frame 7 to 9/)
})

timelineTest('60 fps, short external WAV padded to duration and finished AAC preserved on reuse', ({path, build}) => {
  const photo = path('still.png'), wave = path('mix.wav')
  still(photo,'color=navy:s=64x64')
  ff('-f', 'lavfi', '-i', 'sine=f=260:r=48000:d=0.1', wave)
  const item = {fps:60,clips:[{file:photo,frames:19}]}
  build({...item,audio:wave})
  const audio = path('movie/Audio.m4a')
  assert.equal(streams(audio)[0].codec_name,'aac')
  assert(audioPeak(audio,0,.06)>1000)
  assert(audioPeak(audio,.2,.3)<10)
  build({...item,audio},'reused')
  assert.equal(packetHash(audio), packetHash(path('reused.mp4')))
})

timelineTest('a feathered exposure mask follows clip-local keyframes after a cut', ({path,build}) => {
  const file=path('flat.png')
  still(file, 'color=0x666666:s=64x64')
  const masks=[{brightness:.22,rx:.21,ry:.23,path:[
    {frame:0,x:.1,y:.5},{frame:4,x:.5,y:.5},{frame:8,x:.9,y:.5}
  ]}]
  build({fps:30,clips:[{file,frames:4},{file,frames:9,masks}]})
  const levels=grey(path('movie.mp4'))
  assert(levels[8]-levels[4]>32)
  assert(Math.abs(levels[12]-levels[0])<5)
  assert.throws(()=>build({fps:30,clips:[{file,frames:8,masks}]},'invalid-mask'),/keyframes/)
})

timelineTest('per-clip SDR corrections affect only their own shot before grading', ({path,build}) => {
  const file = path('flat.png')
  still(file, 'color=0x666666:s=64x64')
  const corrections = {brightness:.2,contrast:1.05,saturation:.9,sharpness:.4}
  build({fps:30,clips:[{file,frames:4},{file,frames:4,corrections},{file,frames:4}]})
  const luma = grey(path('movie.mp4'))
  assert(luma[5] - luma[2] > 35)
  assert(Math.abs(luma[2] - luma[10]) < 3)
  assert.throws(() => build({fps:30,clips:[{file,frames:6,corrections:{sharpness:NaN}}]},'bad'), /sharpness/)
})

timelineTest('rejects invalid timing, local path violations, HDR, opaque titles and short sources without partial exports', ({path, build}) => {
  const s = path('opaque.png'), hdr = path('hdr.mp4'), short = path('short.mp4')
  still(s,'color=black:s=64x64')
  ff('-f','lavfi','-i','color=black:s=64x64:d=1:r=30','-color_trc','smpte2084','-c:v','libx264',hdr)
  ff('-f','lavfi','-i','color=black:s=64x64:d=0.2:r=30','-c:v','libx264',short)
  const base = {fps:30,clips:[{file:s,frames:6}]}
  const bad = (change,re) => assert.throws(() => build({...base,...change}),re)
  bad({fps:29.97}, /fps/)
  bad({clips:[]}, /clip/)
  bad({clips:[{file:s,frames:1.5}]}, /frames/)
  bad({clips:[{file:s,frames:10,x:1.5}]}, /crop/)
  bad({clips:[{file:s,frames:10,in:-1}]}, /nonnegative/)
  bad({clips:[{file:'https://invalid.example/source',frames:1}]}, /absolute local/)
  bad({audio:'relative.wav'}, /absolute local/)
  bad({clips:[{file:hdr,frames:2}]}, /HDR/)
  bad({overlays:[{file:s,startFrame:3,endFrame:7}]}, /range/)
  bad({overlays:[{file:s,startFrame:0,endFrame:6,fadeIn:4,fadeOut:2}]}, /fades/)
  bad({overlays:[{file:s,startFrame:1,endFrame:5}]}, /transparent pixels/)
  bad({clips:[{file:short,in:.1,frames:6}]}, /duration/)
  assert(!fs.existsSync(path('movie.mp4')) && !fs.existsSync(path('movie')))
  build(base)
  const before = fs.readFileSync(path('movie.mp4'))
  assert.throws(()=>build(base), /new destination/)
  assert(fs.readFileSync(path('movie.mp4')).equals(before))
})
