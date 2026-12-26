import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { motionFilters } from '../skills/instagram-edit/engine/motion.mjs'

const w=96, h=72, length=w*h*3/2
const yuv=(lum=126,u=92,v=164)=>Buffer.concat([Buffer.alloc(w*h,lum),Buffer.alloc(w*h/4,u),Buffer.alloc(w*h/4,v)])
function filtered(frame, masks, frames=1, threads=3) {
  const chain = ['tpad=stop_mode=clone:stop='+(frames-1),...motionFilters(masks,frames)]
  const result=execFileSync('ffmpeg',['-nostdin','-v','error','-filter_threads',String(threads),'-f','rawvideo',
    '-pix_fmt','yuv420p','-video_size',w+'x'+h,'-framerate','30','-i','pipe:0',
    '-vf',chain.join(','),'-f','rawvideo','-'],{input:frame,maxBuffer:length*frames+4096})
  assert.equal(result.length,length*frames)
  return result
}
function sample(data, n, x, y) {
  const base=n*length, uv=base+w*h+(y>>1)*(w>>1)+(x>>1)
  return [data[base+y*w+x],data[uv],data[uv+w*h/4]]
}
const mask={x:.5,y:.5,rx:.2,ry:.25}

test('a moving ellipse holds endpoints and interpolates at the clip frame rate after tpad',()=>{
  const path=[{frame:1,x:.25,y:.25},{frame:3,x:.75,y:.25},{frame:5,x:.25,y:.75}]
  const data=filtered(yuv(),[{...mask,path,brightness:.15,saturation:0}],7)
  const centers=[[24,18],[24,18],[48,18],[72,18],[48,36],[24,54],[24,54]]
  for(const [frame,[x,y]] of centers.entries()){
    assert.deepEqual(sample(data,frame,x,y),[159,128,128])
    assert.deepEqual(sample(data,frame,90,68),[126,92,164])
  }
  assert.deepEqual(sample(data,4,72,18),[126,92,164])
  assert.deepEqual(data,filtered(yuv(),[{rx:mask.rx,ry:mask.ry,path,brightness:.15,saturation:0}],7,1))
})

test('outside pixels stay bit-identical on every plane, including right and bottom edges',()=>{
  const raw=Buffer.alloc(length)
  for(let i=0;i<raw.length;i++)raw[i]=(17*i+7)%256
  const data=filtered(raw,[{...mask,brightness:-.14,saturation:1.8}])
  let changes=0
  for(const [offset,width,height] of [[0,w,h],[w*h,w/2,h/2],[w*h*1.25,w/2,h/2]]){
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=offset+y*width+x
      const radius=Math.hypot(((x+.5)/width-mask.x)/mask.rx,((y+.5)/height-mask.y)/mask.ry)
      if(radius>=1)assert.equal(data[i],raw[i],'Unexpected change at sample '+i)
      if(data[i]!==raw[i])changes++
    }
  }
  assert(changes>300)
})

test('soft edges, protected black and white and neutral chroma',()=>{
  const settings={...mask,rx:.25,feather:.5,brightness:.2}
  const out=filtered(yuv(),[settings])
  const luma=x=>sample(out,0,x,36)[0]
  assert.equal(luma(48),170)
  assert.equal(luma(58),170)
  assert(luma(58)>luma(62)&&luma(62)>luma(66)&&luma(66)>luma(70))
  assert.equal(luma(72),126)
  const hard=filtered(yuv(),[{...settings,feather:0}])
  assert.equal(sample(hard,0,70,36)[0],170)
  for(const value of [0,16,235,255]){
    const raw=yuv(value,128,128)
    assert.deepEqual(filtered(raw,[{...settings,saturation:2}]),raw)
  }
  assert.deepEqual(sample(filtered(yuv(),[{...mask,saturation:3}]),0,48,36),[126,20,236])
})

test('empty controls skip geq and invalid values cannot enter filter strings',()=>{
  assert.deepEqual(motionFilters(undefined),[])
  assert.deepEqual(motionFilters([]),[])
  assert.deepEqual(motionFilters([mask],3),[])
  assert.throws(()=>motionFilters(null,3))
  assert.throws(()=>motionFilters([mask],0))
  const key={frame:0,x:.1,y:.5}
  for(const invalid of [
    null,{},[],{...mask,unknown:true},{...mask,x:'1,scale=1:1'},{...mask,y:1.1},
    {...mask,rx:0},{...mask,ry:Infinity},{...mask,feather:NaN},{...mask,brightness:-1.1},
    {...mask,saturation:'2'},{...mask,saturation:4},{...mask,path:[]},
    {...mask,path:[key,key]},{...mask,path:[{...key,frame:1},key]},
    {...mask,path:[{...key,frame:4}]},{...mask,path:[{...key,frame:-1}]},
    {...mask,path:[{...key,frame:1.5}]},{...mask,path:[{...key,x:'bad'}]},
    {...mask,path:[{...key,extra:{}}]}
  ])assert.throws(()=>motionFilters([invalid],4))
})
