#!/usr/bin/env node
import fs from 'node:fs'
import {resolve,join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {build,plan,json} from './project.mjs'
import {verify} from './check.mjs'
import {collect,generateReview} from './review.mjs'
import {normalizeHLG} from './normalize.mjs'
import {prepareResolve} from './resolve.mjs'
import {exportTimeline} from './interchange.mjs'
import {LOOKS,writeLooks} from './grade.mjs'

const help = `Instagram editing · local commands

  doctor
  init PRIVATE_DIR
  demo PRIVATE_DIR
  plan PROJECT.json
  build PROJECT.json NEW_DIR
  verify BUILD_DIR
  review BUILD_DIR
  collect BUILD_DIR PICKS.json NEW_DIR
  looks NEW_DIR
  hlg SOURCE.mov NEW.mp4 [FPS] [MAX_LONG_EDGE] [IN_SECONDS] [DURATION]
  xml STAGE_DIR FPS NAME NEW.fcpxml
  resolve RESOLVE.json NEW_DIR

Use fresh folders under content/ or exports/ for private work.
The engine makes local renders. It cannot publish or change any social account.`

function need(args,n){
  if(args.length!==n)throw Error('Expected '+n+' arguments.\n'+help)
}
function doctor(){
  for(const tool of ['ffmpeg','ffprobe']){
    const line=execFileSync(tool,['-version'],{encoding:'utf8'}).split('\n')[0]
    console.log(line)
  }
  const installed=flag=>execFileSync('ffmpeg',['-hide_banner',flag],{encoding:'utf8'})
  const filters=installed('-filters'),encoders=installed('-encoders')
  for(const name of ['lut3d','overlay','unsharp','geq','fps','scale','tpad']){
    if(!filters.includes(' '+name+' '))throw Error('Missing FFmpeg filter '+name)
  }
  for(const name of ['libx264','aac','mjpeg','png']){
    if(!encoders.includes(' '+name+' '))throw Error('Missing FFmpeg encoder '+name)
  }
  console.log('Node '+process.versions.node+' · '+LOOKS.length+' looks · drawtext '+(filters.includes(' drawtext ')?'available':'unavailable, supply title PNGs'))
}

function initialize(root,demo){
  fs.mkdirSync(dirname(root),{recursive:true})
  fs.mkdirSync(root,{mode:0o700})
  const media=join(root,'sources')
  fs.mkdirSync(media)
  const project={
    version:1,title:demo?'Studio test':'Untitled trip',edition:'01',
    looks:demo?['mist','ember']:['alpine','summer','mist'],
    brief:{focus:'',change:'',preserve:'',avoid:'',references:[]},
    items:[
      {id:'card-01',name:'Postcard',kind:'photo',group:'Carousel',file:'sources/photo.jpg',
       ...(demo?{size:{width:320,height:400}}:{}),
       corrections:{contrast:1,saturation:1},caption:'',alt:''},
      {id:'reel-01',name:'Short film',kind:'video',fps:30,
       ...(demo?{size:{width:270,height:480}}:{}),
       clips:[{name:'First shot',file:'sources/clip.mp4',in:0,frames:30},
              {name:'Detail',file:'sources/photo.jpg',frames:18}],
       audio:'source',coverFrame:12,caption:'',alt:''}
    ]
  }
  if(demo){
    const ff=args=>execFileSync('ffmpeg',['-hide_banner','-nostdin','-v','error','-n','-filter_threads','2',...args])
    ff(['-f','lavfi','-i','smptebars=s=640x480','-frames:v','1','-q:v','1',join(media,'photo.jpg')])
    ff(['-f','lavfi','-i','testsrc2=size=640x480:rate=30:duration=1.2','-f','lavfi','-i',
      'anullsrc=r=48000:cl=stereo:d=1.2','-c:a','aac','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',
      '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',join(media,'clip.mp4')])
  }
  const file=join(root,'project.json')
  fs.writeFileSync(file,JSON.stringify(project,null,2)+'\n')
  console.log(file)
  return file
}

function runBuild(file,out){
  const report=build(file,out,console.log)
  console.log('Verified '+report.files.length+' renders. '+join(out,'Review.html'))
  for(const warning of report.warnings)console.warn(warning)
}
function main([cmd,...args]){
  if(!cmd||cmd==='--help'||cmd==='help')return console.log(help)
  const at=n=>resolve(args[n])
  const catalog=()=>json(join(at(0),'Catalog.json'))
  switch(cmd){
    case 'doctor':return doctor()
    case 'init':need(args,1);initialize(at(0),false);return
    case 'demo':need(args,1);return runBuild(initialize(at(0),true),join(at(0),'review'))
    case 'plan':{
      need(args,1)
      const p=plan(at(0))
      for(const m of p.items)console.log(m.id,m.kind,m.size.width+'×'+m.size.height,
        m.kind==='video'?m.clips.reduce((n,c)=>n+c.frames,0)+' frames @ '+m.fps+' fps':'',m.looks.join(', '))
      return
    }
    case 'build':need(args,2);return runBuild(at(0),at(1))
    case 'review':need(args,1);return console.log(generateReview(at(0),catalog()))
    case 'verify':{
      need(args,1)
      const current=verify(at(0),catalog()),original=json(join(at(0),'Verification.json'))
      if(JSON.stringify(current)!==JSON.stringify(original))throw Error('Verification report differs from the original build')
      return console.log(current.files.length+' files verified against the original report')
    }
    case 'collect':need(args,3);return console.log(collect(at(0),catalog(),json(at(1)),at(2)))
    case 'looks':need(args,1);fs.mkdirSync(at(0));return console.log(writeLooks(at(0)).map(l=>l.name).join(' · '))
    case 'xml':need(args,4);exportTimeline(at(0),Number(args[1]),args[2],at(3));return console.log(at(3))
    case 'resolve':need(args,2);return console.log(JSON.stringify(prepareResolve(at(0),at(1)),null,2))
    case 'hlg': {
      if(args.length<2||args.length>6)throw Error(help)
      if(fs.lstatSync(at(1),{throwIfNoEntry:false}))throw Error('Choose a new destination for the SDR file')
      const [fps=30,maxSide=1920,offset=0,duration]=args.slice(2).map(Number)
      return console.log(normalizeHLG(at(0),at(1),{fps,maxSide,in:offset,duration}))
    }
    default:throw Error('Unknown command.\n'+help)
  }
}
try {main(process.argv.slice(2))}
catch(e){console.error('Edit failed. '+e.message);process.exitCode=1}
