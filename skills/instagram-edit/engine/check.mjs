// Full-decode checks for the deliverables, independent of a particular project.
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {normalizeCatalog} from './review.mjs'

function sha(file) {
  const fd=fs.openSync(file,'r')
  try {
    const hash=createHash('sha256'), chunk=Buffer.allocUnsafe(1024*1024)
    let n
    while ((n=fs.readSync(fd,chunk,0,chunk.length,null))) hash.update(chunk.subarray(0,n))
    return hash.digest('hex')
  } finally { fs.closeSync(fd) }
}
const inspect = file => JSON.parse(execFileSync('ffprobe', [
  '-v','error','-protocol_whitelist','file','-show_streams','-show_format','-of','json',file
],{encoding:'utf8'}))
const decode = (file,args) => execFileSync('ffmpeg',[
  '-nostdin','-xerror','-v','error','-threads','3','-protocol_whitelist','file','-i',file,...args
],{maxBuffer:16*1024*1024})

function inspectFile(file, expected) {
  const info=inspect(file)
  const streams=info.streams
  const video=streams.filter(s=>s.codec_type==='video')
  const sound=streams.filter(s=>s.codec_type==='audio')
  const {width,height,frames,fps,audio}=expected
  assert.equal(video.length,1,'Expected one picture stream')
  assert.equal(sound.length,audio?1:0,'Unexpected audio track count')
  assert.equal(streams.length,1+sound.length,'Unexpected extra tracks')
  const v=video[0]
  assert(v.width===width&&v.height===height,'Unexpected dimensions')
  assert(!v.side_data_list?.some(s=>s.rotation%360),'Unexpected display rotation')
  assert(!/location-eng|iso6709|gpslatitude|gpslongitude|com\.apple\.quicktime\.location/i.test(JSON.stringify(info)),'Remove location metadata')
  if(fps){
    assert.equal(v.codec_name,'h264')
    assert.equal(v.pix_fmt,'yuv420p')
    assert([v.color_transfer,v.color_space,v.color_primaries].every(t=>t==='bt709'),'Expected Rec. 709 SDR')
    assert.equal(v.avg_frame_rate,fps+'/1')
    assert.equal(Number(v.nb_frames),frames)
    assert(Math.abs(v.duration-frames/fps)<.001 && Math.abs(Number(v.start_time))<.001,'Incorrect presentation time')
    if(audio){
      assert.equal(sound[0].codec_name,'aac')
      assert(Math.abs(sound[0].duration-v.duration)<.04,'Audio and video endpoints differ')
    }
  }else{
    assert.equal(v.codec_name,'mjpeg')
    assert(fs.readFileSync(file).includes(Buffer.from('ICC_PROFILE\0')),'Missing photo color profile')
  }
  const hash = decode(file,['-map','0:v:0','-map','0:a?','-f','streamhash','-hash','sha256','-']).toString()
  return {sha256:sha(file),width,height,frames:frames??1,fps:fps??null,
    video:hash.match(/\d+,v,SHA256=(\w+)/)?.[1],audio:hash.match(/\d+,a,SHA256=(\w+)/)?.[1]??null}
}

export function verify(dir,catalog) {
  const data=normalizeCatalog(dir,catalog)
  const files=[],warnings=[]
  for(const [i,item] of data.items.entries()){
    const spec=catalog.items[i].spec
    assert(spec?.width&&spec.height,'Missing output specification for '+item.id)
    const seen=new Map()
    for(const [fileMap,mode] of [[item.files,'final'],[item.covers,'cover']]){
      const group=[]
      for(const [key,rel] of Object.entries(fileMap)){
        try{
          const entry=inspectFile(path.join(dir,rel),mode==='cover'?{width:spec.width,height:spec.height}:spec)
          assert(entry.video&&!!entry.audio===(mode==='final'&&!!spec.audio),'Missing decoded output')
          if(group.length)assert.equal(entry.audio,group[0].audio,'Audio changed across looks')
          const keyHash=mode+entry.video
          if(seen.has(keyHash))warnings.push(rel+' has the same picture as '+seen.get(keyHash))
          seen.set(keyHash,rel)
          group.push(entry)
          files.push({id:item.id,key,rel,...entry})
        }catch(e){throw Error(rel+' — '+e.message,{cause:e})}
      }
    }
  }
  return {edition:data.edition,files,warnings}
}
