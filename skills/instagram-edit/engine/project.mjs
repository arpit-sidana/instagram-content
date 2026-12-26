import fs from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {LOOKS,renderPhoto,writeLooks,applyLook} from './grade.mjs'
import {renderTimeline} from './timeline.mjs'
import {generateReview} from './review.mjs'
import {verify} from './check.mjs'
import {exportTimeline} from './interchange.mjs'
import {renderType} from './type.mjs'
import {tagSRGB} from './grade-srgb.mjs'

export const json=filename=>JSON.parse(fs.readFileSync(filename,'utf8'))
const save=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
const check=(test,why)=>{if(!test)throw Error(why)}
const nonempty=v=>typeof v==='string'&&v.trim().length>0
const defaults={photo:{width:1080,height:1350},video:{width:1080,height:1920}}
function keysOf(list){
  check(Array.isArray(list)&&list.every(k=>LOOKS.some(l=>l.key===k)),'Expected an array of supported look keys')
  return [...new Set(['natural',...list])]
}
function sizeOf(item){
  const size=item.size??defaults[item.kind]
  check([size.width,size.height].every(n=>Number.isInteger(n)&&n>=16&&n%2===0&&n<=8192),'Use even dimensions from 16 through 8192 pixels')
  return {width:size.width,height:size.height}
}

// Paths are relative to the private project file. An absolute mounted volume
// is fine too. File names and the private brief stay out of the review page.
export function plan(filename){
  const input=json(filename),base=dirname(resolve(filename))
  check(input.version===1,'Expected project schema version 1')
  check(nonempty(input.title)&&nonempty(input.edition),'Title and edition must be nonempty strings')
  check(Array.isArray(input.items)&&input.items.length,'Add at least one item')
  const ids=new Set()
  const resolveLocal=s=>{
    check(nonempty(s)&&!/^\w+:/.test(s),'Use a local file path')
    const f=fs.realpathSync(resolve(base,s))
    check(fs.statSync(f).isFile(),'Expected a file at '+s)
    return f
  }
  const layer=v=>({...v,file:resolveLocal(v.file)})
  function titles(lines){
    check(Array.isArray(lines)&&lines.length,'Use one or more text lines')
    return lines.map(l=>({...l,font:resolveLocal(l.font)}))
  }
  const items=input.items.map(raw=>{
    const item={...raw}
    check(typeof item.id==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(item.id)&&!ids.has(item.id.toLowerCase()),'Use unique short file-safe item IDs')
    ids.add(item.id.toLowerCase())
    check(nonempty(item.name)&&Object.hasOwn(defaults,item.kind),'Each item needs a name and photo or video kind')
    for(const field of ['group','caption','alt'])check(item[field]===undefined||typeof item[field]==='string',field+' must be text')
    item.size=sizeOf(item)
    item.looks=keysOf(item.looks??input.looks??['alpine','mist','summer'])
    if(item.kind==='photo'){
      check(item.file||item.panels?.length,'A photo needs a file or panels')
      if(item.file)item.file=resolveLocal(item.file)
      if(item.panels)item.panels=item.panels.map(layer)
      check(!(item.lines&&item.overlay),'Choose a PNG overlay or generated text for a photo')
      if(item.overlay)item.overlay=resolveLocal(item.overlay)
      if(item.lines)item.lines=titles(item.lines)
    }else{
      item.fps??=30
      check([24,25,30,60].includes(item.fps),'Choose 24, 25, 30 or 60 fps')
      check(Array.isArray(item.clips)&&item.clips.length,'Add at least one clip')
      item.clips=item.clips.map(layer)
      let total=0
      for(const c of item.clips){
        check(Number.isSafeInteger(c.frames)&&c.frames>0,'Clip lengths are positive frame counts')
        total+=c.frames
      }
      item.coverFrame??=0
      item.protectFrames??=0
      check(Number.isInteger(item.coverFrame)&&item.coverFrame>=0&&item.coverFrame<total,'Cover frame outside timeline')
      check(Number.isInteger(item.protectFrames)&&item.protectFrames>=0&&item.protectFrames<=total,'Invalid protected prefix')
      if(item.audio!=null&&item.audio!=='source')item.audio=resolveLocal(item.audio)
      item.overlays=(item.overlays??[]).map(o=>{
        check(!(o.file&&o.lines),'Use either a title image or lines per overlay')
        return o.lines?{...o,lines:titles(o.lines)}:layer(o)
      })
    }
    return item
  })
  return {title:input.title,edition:input.edition,keys:[...new Set(items.flatMap(m=>m.looks))],items}
}

function makeCover(src,dest,spec,index){
  // Frame numbers are relative to the rendered timeline, not the source.
  const data=execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-threads','3',
    '-ss',String(index/spec.fps),'-i',src,'-map','0:v:0','-frames:v','1',
    '-vf','scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=pc,format=yuvj444p',
    '-q:v','1','-c:v','mjpeg','-f','image2pipe','-'],{maxBuffer:spec.width*spec.height*6+65536})
  check(data.length>2,'Failed to extract cover')
  fs.writeFileSync(dest,tagSRGB(data),{flag:'wx'})
}

export function build(projectFile,destination,log=()=>{}){
  const project=plan(projectFile)
  const out=resolve(destination)
  fs.mkdirSync(dirname(out),{recursive:true})
  // The stage contains absolute FCPXML links. Build in the final location,
  // reserving it exclusively so an earlier edition can never be overwritten.
  fs.mkdirSync(out,{mode:0o700})
  try{
    const folder=rel=>{const f=join(out,rel);fs.mkdirSync(f,{recursive:true});return f}
    const colors=folder('Color')
    const looks=writeLooks(colors,project.keys)
    const catalog={version:1,title:project.title,edition:project.edition,looks,items:[]}
    for(const item of project.items){
      log('Rendering '+item.id)
      const {id,name,kind,group,caption,alt,size}=item
      const files={},covers={},shots=[]
      const spec={...size}
      const ext=kind==='video'?'.mp4':'.jpg'
      const addType=(lines,suffix)=>{
        const filename=join(folder('Graphics'),id+'-'+suffix+'.png')
        renderType(lines,filename,size)
        return filename
      }
      for(const key of item.looks){
        folder('Media/'+key)
        files[key]='Media/'+key+'/'+id+ext
        const dest=join(out,files[key])
        if(kind==='photo'){
          if(item.lines&&!item.overlay)item.overlay=addType(item.lines,'title')
          renderPhoto(item,dest,size,key==='natural'?null:join(colors,key+'.cube'))
        }else if(key==='natural'){
            item.overlays.forEach((o,i)=>{if(o.lines)o.file=addType(o.lines,i+1)})
            const dir=join(folder('Edits'),id)
            const cut=renderTimeline(item,dest,dir,size)
            Object.assign(spec,{frames:cut.frames,fps:cut.fps,audio:!!cut.audio})
            for(const c of cut.clips)shots.push({name:c.name,start:c.startFrame/cut.fps})
            fs.writeFileSync(join(dir,'Caption.txt'),(caption??'')+'\n')
            exportTimeline(dir,cut.fps,name,join(dir,'Timeline.fcpxml'))
        }else applyLook(join(out,files.natural),dest,join(colors,key+'.cube'),{protectFrames:item.protectFrames})
        if(kind==='video'){
          folder('Covers/'+key)
          covers[key]='Covers/'+key+'/'+id+'.jpg'
          makeCover(dest,join(out,covers[key]),spec,item.coverFrame)
        }
      }
      catalog.items.push({id,name,kind,group,caption,alt,files,covers,shots,spec})
    }
    save(join(out,'Catalog.json'),catalog)
    log('Decoding media and verifying audio')
    const report=verify(out,catalog)
    save(join(out,'Verification.json'),report)
    generateReview(out,catalog)
    return report
  } catch(error){
    // Only this invocation's newly reserved output is eligible for cleanup.
    fs.rmSync(out,{recursive:true,force:true})
    throw error
  }
}
