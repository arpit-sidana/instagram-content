// node engine/resolve.mjs MANIFEST.json NEW_DIR
// The private manifest is {name,timelines:[{name,stage,fps,mix?,luts?}],cards?}.
// Paths resolve from the manifest. Each luts array is in shot order and uses
// null for unchanged shots. LUTs must already be discoverable by Resolve.
// Only the generated Lua contains absolute paths. Keep the media and WAVs in place.
import fs from 'node:fs'
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

function check(ok,msg) { if (!ok) throw Error(msg) }
function name(s) {
  check(typeof s==='string' && s.trim() && !/[\\/:;\x00-\x1f]/.test(s),'Use a nonempty project or timeline name without path separators')
  return s.trim()
}
function local(base,ref,inside=false) {
  check(typeof ref==='string' && ref.trim() && !/^[a-z]+:\/\//i.test(ref),'Expected a local file')
  const path=fs.realpathSync(resolve(base,ref))
  const rel=relative(base,path)
  check(!inside || (!isAbsolute(ref) && !isAbsolute(rel) && !rel.startsWith('..'+sep)), 'Media outside stage')
  check(fs.statSync(path).isFile(),'Expected a media file')
  return path
}
// Use Lua 5.1 string escapes, including fixed-width decimal control characters.
// Neither labels nor paths are interpolated into executable statements.
function lua(x) {
  if (typeof x==='string') return '"'+x.replace(/[\x00-\x1f"\\]/g,c=>'\\'+String(c.charCodeAt(0)).padStart(3,'0'))+'"'
  if (typeof x==='number' && Number.isFinite(x)) return String(x)
  if (Array.isArray(x)) return '{'+x.map(lua).join(',\n')+'}'
  return '{'+Object.entries(x).filter(([,v])=>v!=null).map(([k,v])=>k+'='+lua(v)).join(',')+'}'
}
function streams(file,count=false) {
  return JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file',
    '-format_whitelist','mov,wav,aiff,mp3,aac,flac,image2,png_pipe,jpeg_pipe,matroska,webm',
    ...(count?['-count_frames']:[]),'-show_streams','-of','json',file])).streams
}
function audio(source,file,frames,fps) {
  // Integer rates divide 48 kHz. Resolve can floor media durations on import,
  // so retain two silent frames beyond the intended timeline out point.
  const length=frames*(48000/fps),samples=length+2*(48000/fps)
  execFileSync('ffmpeg',['-nostdin','-n','-v','error','-xerror','-protocol_whitelist','file',
    '-format_whitelist','mov,wav,aiff,mp3,aac,flac,matroska,webm','-i',source,'-map','0:a:0',
    '-af','aresample=48000,atrim=end_sample='+length+',apad=whole_len='+samples+',atrim=end_sample='+samples,
    '-ac','2','-ar','48000','-c:a','pcm_s24le','-map_metadata','-1','-map_chapters','-1',file])
  const [s]=streams(file)
  check(+s.duration_ts===samples && s.channels===2 && +s.sample_rate===48000,'Incorrect WAV handle length')
  return {path:file,name:'Stereo mix',a:0,b:frames,samples}
}
function film(t,base,out,index) {
  const fps=t.fps
  check([24,25,30,60].includes(fps),'Unsupported fps')
  check(typeof t.stage==='string'&&t.stage.trim(),'Missing stage directory')
  const dir=fs.realpathSync(resolve(base,t.stage))
  const lines=fs.readFileSync(local(dir,'Timing.tsv',true),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(s=>s.trim())
  const head=lines.shift()?.split('\t')??[]
  for (const key of ['Layer','File','Start frame','End frame exclusive']) check(head.includes(key),'Missing '+key)
  const p={name:name(t.name),fps,frames:0,video:[],titles:[]}
  let mix
  for(const line of lines){
    const fields=line.split('\t')
    const value=k=>fields[head.indexOf(k)]??''
    const path=local(dir,value('File'),true)
    const a=value('Start frame'),b=value('End frame exclusive')
    check([a,b].every(x=>/^\d+$/.test(x)&&Number.isSafeInteger(+x))&&+a<+b,'Invalid frame range')
    const shot={path,name:value('Description')||value('Layer'),a:+a,b:+b}
    if(value('Layer')==='Picture'){
      const tracks=streams(path,true), v=tracks[0]
      check(tracks.length===1 && v.codec_type==='video' && v.avg_frame_rate===fps+'/1' &&
        +v.nb_read_frames===b-a && +a===p.frames,'Check shot order, rate and length for '+value('File'))
      check(!['arib-std-b67','smpte2084'].includes(v.color_transfer)&&v.color_primaries!=='bt2020','Use normalized SDR clips')
      p.width??=v.width; p.height??=v.height
      check(p.width===v.width&&p.height===v.height,'Mixed canvas sizes in one sequence')
      p.video.push(shot)
      p.frames=+b
    }else if(value('Layer')==='Audio'){
      check(!mix && +a===0,'Expected at most one full length mix')
      mix=shot
    }else{
      check(value('Layer')==='Overlay','Unknown layer')
      const [image]=streams(path)
      check(image.codec_name==='png'&&image.pix_fmt.includes('a'),'Expected a transparent PNG')
      shot.width=image.width; shot.height=image.height
      shot.fadeIn=Number(value('Fade in frames'))
      shot.fadeOut=Number(value('Fade out frames'))
      const keys=[...value('Opacity keyframes').matchAll(/(\d+)% at frame (\d+)/g)].map(m=>[+m[1],+m[2]])
      if(keys.length){
        const full=keys.filter(([alpha])=>alpha===100)
        check(full.length,'No full-opacity keyframe')
        const first=full[0][1],last=full.at(-1)[1]
        shot.a=keys.filter(([alpha,f])=>!alpha&&f<first).at(-1)?.[1]??shot.a
        shot.b=keys.find(([alpha,f])=>!alpha&&f>last)?.[1]??shot.b
        shot.fadeIn=first-shot.a; shot.fadeOut=last<shot.b-1?shot.b-last:0
      }
      p.titles.push(shot)
    }
  }
  check(p.video.length && (!mix||mix.b===p.frames),'Empty timeline or mismatched audio row')
  if(t.luts!=null){
    check(Array.isArray(t.luts)&&t.luts.length===p.video.length,'Supply one LUT path or null per picture')
    t.luts.forEach((lut,i)=>{
      if(lut===null)return
      const file=local(base,lut)
      check(/\.cube$/i.test(file),'Expected .cube LUT')
      p.video[i].lut=file
    })
  }
  const ends=[]
  for(const r of p.titles.sort((a,b)=>a.a-b.a)){
    check(r.width===p.width && r.height===p.height && r.a>=0 && r.b<=p.frames &&
      [r.fadeIn,r.fadeOut].every(x=>Number.isInteger(x)&&x>=0) && r.fadeIn+r.fadeOut<r.b-r.a,'Check title dimensions and timing')
    let track=ends.findIndex(b=>b<=r.a)
    if(track<0)track=ends.length
    ends[track]=r.b
    r.track=track+2
  }
  const src=t.mix!=null ? local(base,t.mix) : mix?.path
  if(src)p.audio=audio(src,join(out,'Mix-'+(index+1)+'.wav'),p.frames,fps)
  return p
}
export function prepareResolve(manifestFile,dest) {
  const base=dirname(resolve(manifestFile)),out=resolve(dest)
  const cfg=JSON.parse(fs.readFileSync(manifestFile,'utf8'))
  check(Array.isArray(cfg.timelines)&&cfg.timelines.length,'Provide timelines')
  const names=cfg.timelines.map(t=>name(t.name).toLowerCase())
  check(new Set(names).size===names.length,'Duplicate timeline names')
  const project=name(cfg.name)
  check(!cfg.cards||Array.isArray(cfg.cards),'Cards must be local paths')
  const cards=(cfg.cards??[]).map(f=>local(base,f))
  fs.mkdirSync(dirname(out),{recursive:true})
  fs.mkdirSync(out,{mode:0o700})
  try{
    const plans=cfg.timelines.map((t,i)=>film(t,base,out,i))
    const backup=join(out,'Backup.drp'),script=join(out,'Create.lua')
    const template=fs.readFileSync(new URL('./resolve-template.lua',import.meta.url),'utf8')
    fs.writeFileSync(script,'local build='+lua({project,backup,plans,cards})+'\n'+template,{flag:'wx',mode:0o600})
    const render=join(out,'Render.lua'), masters=join(out,'Masters')
    fs.mkdirSync(masters,{mode:0o700})
    const jobs=plans.map((p,i)=>({
      name:p.name,file:String(i+1).padStart(2,'0')+' '+p.name,frames:p.frames,
      fps:p.fps,width:p.width,height:p.height,shots:p.video.length,audio:!!p.audio
    }))
    const deliver=fs.readFileSync(new URL('./resolve-render.lua',import.meta.url),'utf8')
    fs.writeFileSync(render,'local batch='+lua({project,masters,jobs})+'\n'+deliver,{flag:'wx',mode:0o600})
    return {script,backup,render,masters,timelines:jobs.map((job,i)=>({...job,audio:plans[i].audio?.path}))}
  }catch(e){
    fs.rmSync(out,{recursive:true,force:true})
    throw e
  }
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length!==4)throw Error('Usage: node engine/resolve.mjs MANIFEST.json NEW_DIR')
  console.log(JSON.stringify(prepareResolve(process.argv[2],process.argv[3]),null,2))
}
