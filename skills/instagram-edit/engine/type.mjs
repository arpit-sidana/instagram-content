// Optional FFmpeg drawtext support. This module does no probing or rendering
// until called. Coordinates refer to the visible ink, with y measured from top.
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join } from 'node:path';

function check(test, message) {
  if (!test) throw Error(message);
}

function validate(line, width, height) {
  const {font,text,size,x,y,align='center',color='#FFFFFF',shadow=true} = line ?? {};
  check(typeof font === 'string' && isAbsolute(font) && /\.(?:ttf|otf)$/i.test(font)
    && statSync(font,{throwIfNoEntry:false})?.isFile(), 'Expected an absolute path to a local TTF or OTF font.');
  check(typeof text === 'string' && text.trim() && !/[\x00-\x1f\x7f-\x9f\u2028\u2029\ud800-\udfff]/u.test(text),
    'Text must be one nonempty line of valid Unicode.');
  check(Number.isFinite(size) && size >= 1 && size <= 1024, 'Font size must be between 1 and 1024 pixels.');
  check(Number.isFinite(x) && x >= 0 && x <= width && Number.isFinite(y) && y >= 0 && y < height,
    'Text anchor must be on the canvas.');
  check(['left','center','right'].includes(align), 'Unknown text alignment.');
  check(typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color), 'Expected a #RRGGBB color.');
  check(typeof shadow === 'boolean', 'Shadow must be boolean.');
  return {font,text,size,x,y,align,shadow,rgb:Buffer.from(color.slice(1),'hex')};
}

// FreeType can draw missing-character boxes without returning an error. Check
// the font's Unicode cmap (BMP format 4 or full-repertoire format 12) first.
function unicodeMap(font) {
  const invalid = 'Unsupported or malformed font. Use a Unicode TTF or OTF with outlines.';
  try {
    const tables = new Map();
    check(font.readUInt32BE(0) === 0x10000 || ['OTTO','true'].includes(font.toString('ascii',0,4)),invalid);
    for (let i=0; i<font.readUInt16BE(4); i++) {
      const p=12+16*i, offset=font.readUInt32BE(p+8), length=font.readUInt32BE(p+12);
      check(offset+length<=font.length,invalid);
      tables.set(font.toString('ascii',p,p+4),font.subarray(offset,offset+length));
    }
    check(tables.get('head')?.readUInt32BE(12)===0x5f0f3cf5 &&
      (tables.has('glyf') || tables.has('CFF ') || tables.has('CFF2')),invalid);
    const count=tables.get('maxp').readUInt16BE(4);
    const map=tables.get('cmap'), maps=new Set();
    for (let i=0; i<map.readUInt16BE(2); i++) {
      const p=4+8*i, platform=map.readUInt16BE(p), encoding=map.readUInt16BE(p+2);
      if (platform===0 || (platform===3 && [1,10].includes(encoding))) maps.add(map.readUInt32BE(p+4));
    }
    const lookup=[];
    for (const offset of maps) {
      const format=map.readUInt16BE(offset);
      if (format===4) {
        const table=map.subarray(offset,offset+map.readUInt16BE(offset+2));
        const n=table.readUInt16BE(6)/2;
        check(Number.isInteger(n) && 16+8*n<=table.length,invalid);
        lookup.push(code=>{
          if (code>65535) return 0;
          for (let i=0; i<n; i++) {
            if (code>table.readUInt16BE(14+2*i)) continue;
            const start=table.readUInt16BE(16+2*n+2*i);
            if (code<start) return 0;
            const delta=table.readInt16BE(16+4*n+2*i);
            const p=16+6*n+2*i, step=table.readUInt16BE(p);
            if (!step) return (code+delta)&65535;
            const glyph=table.readUInt16BE(p+step+2*(code-start));
            return glyph ? (glyph+delta)&65535 : 0;
          }
          return 0;
        });
      } else if (format===12) {
        const table=map.subarray(offset,offset+map.readUInt32BE(offset+4));
        const groups=table.readUInt32BE(12);
        check(16+12*groups<=table.length,invalid);
        lookup.push(code=>{
          for (let i=0; i<groups; i++) {
            const p=16+12*i, start=table.readUInt32BE(p);
            if (code<start) break;
            if (code<=table.readUInt32BE(p+4)) return table.readUInt32BE(p+8)+code-start;
          }
          return 0;
        });
      }
    }
    check(lookup.length,invalid);
    return code=>lookup.some(fn=>{
      const glyph=fn(code);
      return glyph>0 && glyph<count;
    });
  } catch { throw Error(invalid); }
}

function ffmpeg(cwd,args,limit,input) {
  const result=spawnSync('ffmpeg',['-nostdin','-v','error','-xerror','-filter_threads','1',...args],
    {cwd,input,maxBuffer:Math.max(1024*1024,limit)});
  if (result.error?.code==='ENOENT') throw Error('Text overlays require FFmpeg with drawtext on PATH.');
  if (result.error) throw result.error;
  const error=result.stderr.toString().trim();
  if (result.status!==0 || error) throw Error('FFmpeg text rendering failed. Check drawtext support. '+error);
  return result.stdout;
}

function mask(line,cwd,face,width) {
  writeFileSync(join(cwd,'line.txt'),line.text,'utf8');
  const pad=Math.ceil(line.size)+8;
  const w=width+pad*2, h=pad*4;
  // Only bounded numbers and controlled filenames enter the filter. A line
  // wider than the scratch area is moved offscreen so truncation cannot pass.
  const graph='color=black:s='+w+'x'+h+',format=rgb24,drawtext=fontfile='+face+
    ':textfile=line.txt:expansion=none:fontcolor=white:fontsize='+line.size+
    ":x='if(gt(text_w,"+(width+pad)+"),w,"+pad+")':y="+pad+',format=gray';
  const bytes=ffmpeg(cwd,['-f','lavfi','-i',graph,'-frames:v','1','-threads','1',
    '-f','rawvideo','-pix_fmt','gray','pipe:1'],w*h);
  check(bytes.length===w*h,'Incomplete text raster.');
  let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(bytes[y*w+x]){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  check(right>=left && left>0 && top>0 && right<w-1 && bottom<h-1,
    'Text would clip or the font produced no visible glyphs.');
  return {bytes,stride:w,left,top,w:right-left+1,h:bottom-top+1};
}

// Two box passes per axis produce a soft triangular shadow at title scale.
function blur(src,w,h,r) {
  const tmp=Buffer.alloc(src.length), d=2*r+1;
  for(let pass=0;pass<2;pass++) {
    for(let y=0;y<h;y++) {
      let sum=0;
      for(let x=-r;x<w;x++){
        if(x+r<w)sum+=src[y*w+x+r];
        if(x>r)sum-=src[y*w+x-r-1];
        if(x>=0)tmp[y*w+x]=Math.round(sum/d);
      }
    }
    for(let x=0;x<w;x++) {
      let sum=0;
      for(let y=-r;y<h;y++){
        if(y+r<h)sum+=tmp[(y+r)*w+x];
        if(y>r)sum-=tmp[(y-r-1)*w+x];
        if(y>=0)src[y*w+x]=Math.round(sum/d);
      }
    }
  }
}

function composite(canvas,width,height,ink,line) {
  const x=Math.round(line.x-ink.w*({left:0,center:.5,right:1}[line.align])),y=Math.round(line.y);
  const r=line.shadow?Math.max(1,Math.round(line.size*.026)):0;
  const margin=2*r, offset=line.shadow?Math.max(1,Math.round(line.size*.045)):0;
  check(x-margin>=0 && x+ink.w+margin<=width && y+offset-margin>=0 && y+ink.h+offset+margin<=height,
    'Text or shadow would clip the canvas. Move the anchor or reduce the font size.');
  // Straight alpha keeps edge colors intact when the PNG is placed over a new background.
  function over(i,alpha,color) {
    if (!alpha) return;
    const behind=canvas[i+3]*(1-alpha/255), total=alpha+behind;
    for(let c=0;c<3;c++)canvas[i+c]=Math.round((color[c]*alpha+canvas[i+c]*behind)/total);
    canvas[i+3]=Math.round(total);
  }
  if(r) {
    const w=ink.w+2*margin,h=ink.h+2*margin,alpha=Buffer.alloc(w*h),black=[0,0,0];
    for(let j=0;j<ink.h;j++) {
      const start=(ink.top+j)*ink.stride+ink.left;
      ink.bytes.copy(alpha,(j+margin)*w+margin,start,start+ink.w);
    }
    blur(alpha,w,h,r);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)
      over(4*((y+offset-margin+j)*width+x-margin+i),Math.round(alpha[j*w+i]*.48),black);
  }
  for(let j=0;j<ink.h;j++)for(let i=0;i<ink.w;i++)
    over(4*((y+j)*width+x+i),ink.bytes[(ink.top+j)*ink.stride+ink.left+i],line.rgb);
}

/** Render UTF-8 lines to a new transparent PNG. size is {width,height} in pixels. */
export function renderType(lines,dest,size) {
  const {width,height}=size??{};
  check(typeof dest==='string' && isAbsolute(dest) && /\.png$/i.test(dest),'Expected an absolute PNG destination.');
  check(!lstatSync(dest,{throwIfNoEntry:false}),'Destination already exists.');
  check([width,height].every(n=>Number.isSafeInteger(n)&&n>0&&n<=8192) && width*height<=33554432,
    'Use positive whole pixel dimensions up to 8192 per side and 32 megapixels.');
  check(Array.isArray(lines)&&lines.length,'Expected at least one text line.');
  const layers=lines.map(line=>validate(line,width,height));
  const canvas=Buffer.alloc(width*height*4), fonts=new Map();
  const cwd=mkdtempSync(join(tmpdir(),'overlay-'));
  try {
    for(const [i,line] of layers.entries()) {
      try {
        if(!fonts.has(line.font)) {
          const data=readFileSync(line.font);
          const face='face'+fonts.size+extname(line.font).toLowerCase();
          const supports=unicodeMap(data);
          writeFileSync(join(cwd,face),data,{flag:'wx'});
          fonts.set(line.font,{face,supports});
        }
        const {face,supports}=fonts.get(line.font);
        for(const char of new Set(line.text)) {
          const code=char.codePointAt(0);
          check(supports(code),'Font lacks glyph U+'+code.toString(16).toUpperCase().padStart(4,'0')+'.');
        }
        composite(canvas,width,height,mask(line,cwd,face,width),line);
      } catch(err) { throw Error('Line '+(i+1)+'. '+err.message,{cause:err}); }
    }
    const png=ffmpeg(cwd,['-f','rawvideo','-pix_fmt','rgba','-s:v',width+'x'+height,'-i','pipe:0',
      '-frames:v','1','-threads','1','-c:v','png','-f','image2pipe','pipe:1'],canvas.length+1048576,canvas);
    check(png.length>32 && png.toString('ascii',1,4)==='PNG','Incomplete overlay.');
    mkdirSync(dirname(dest),{recursive:true});
    writeFileSync(dest,png,{flag:'wx'});
    return dest;
  } finally { rmSync(cwd,{recursive:true,force:true}); }
}
