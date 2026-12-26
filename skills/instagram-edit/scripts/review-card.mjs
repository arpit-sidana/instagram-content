// Offline, text-only project reference. Never touches Edits, a timeline or an account.
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {renderType} from '../engine/type.mjs'

const [input,output,...extra] = process.argv.slice(2)
if (!input || !output || extra.length || !/\.png$/i.test(output)) throw Error('Usage: node review-card.mjs NOTE.json NEW.png')
const {title,subtitle,sections,fonts={}} = JSON.parse(readFileSync(input,'utf8'))
if (!Array.isArray(sections) || !sections.length || sections.length>5) throw Error('Expected one to five sections')
const dir='/System/Library/Fonts/Supplemental'
const regular=fonts.regular ?? join(dir,'Arial.ttf')
const bold=fonts.bold ?? join(dir,'Arial Bold.ttf')
const display=fonts.title ?? join(dir,'Georgia.ttf')
const gold='#F8D399', cream='#FFF9EE', mint='#B0D6C9'
const text=[]
function line(value,y,size,font=regular,color=cream) {
  text.push({text:value,x:70,y,size,font,color,align:'left',shadow:false})
}
line('PRIVATE     /     REVIEW ONLY',62,31,bold,gold)
line(title,143,76,display)
line(subtitle,255,36,regular,mint)
for (const [i,section] of sections.entries()) {
  const y=375+Math.floor(i*1320/sections.length)
  if (!Array.isArray(section.lines) || !section.lines.length || section.lines.length>3) throw Error('Expected one to three lines per section')
  line(section.label,y,32,bold,gold)
  section.lines.forEach((s,j)=>line(s,y+58+61*j,45))
}
line('Keep in Media only. Leave off the timeline.',1724,33,regular,mint)
const work=mkdtempSync(join(tmpdir(),'review-card-'))
try {
  const layer=renderType(text,join(work,'type.png'),{width:1180,height:1820})
  const image=execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=0x103A34:s=1250x1820',
    '-i',layer,'-filter_complex','overlay=0:0:format=rgb,drawbox=70:326:1110:2:color=0x678C81:t=fill,drawbox=70:1678:1110:2:color=0x678C81:t=fill',
    '-frames:v','1','-c:v','png','-f','image2pipe','pipe:1'],{maxBuffer:12*1024*1024})
  if(image.length<32 || image.toString('ascii',1,4)!=='PNG') throw Error('No PNG rendered')
  writeFileSync(resolve(output),image,{flag:'wx'})
} finally { rmSync(work,{recursive:true,force:true}) }
