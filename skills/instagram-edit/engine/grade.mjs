// Synchronous, local-only grading. Normalize orientation, HDR and wide-gamut
// sources before calling. The comparison LUTs operate on display-referred RGB.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { clamp, hues, smooth } from './grade-looks.mjs'
import { tagSRGB } from './grade-srgb.mjs'

export { LOOKS, writeLooks } from './grade-looks.mjs'

const run = (args, options = {}) => execFileSync('ffmpeg',
  ['-nostdin','-v','error','-xerror','-threads','3','-filter_threads','3', ...args],
  { maxBuffer: 32*1024*1024, ...options })
const bytes = v => Math.round(255*clamp(v))
const jpg = path => /\.jpe?g$/i.test(path)

function pathCheck(file) {
  if (typeof file !== 'string' || !isAbsolute(file)) throw new TypeError('Expected an absolute local path')
}
function num(v, min, max, field, integer = false) {
  if (!Number.isFinite(v) || v < min || v > max || (integer && !Number.isInteger(v))) {
    throw new RangeError(field + ' must be ' + (integer ? 'an integer ' : '') + 'between ' + min + ' and ' + max)
  }
  return v
}
function probe(file) {
  pathCheck(file)
  const streams = JSON.parse(execFileSync('ffprobe', ['-v','error','-protocol_whitelist','file',
    '-show_streams','-of','json',file], { maxBuffer: 4*1024*1024 })).streams
  const v = streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic)
  if (!v) throw new Error('Missing picture stream')
  if (['smpte2084','arib-std-b67'].includes(v.color_transfer) ||
      ['bt2020','smpte431','smpte432'].includes(v.color_primaries)) {
    throw new Error('Convert to SDR and standard gamut before grading')
  }
  return v
}
function output(dest, inputs, build) {
  pathCheck(dest)
  for (const src of inputs) {
    pathCheck(src)
    if (resolve(dest) === resolve(src)) throw new Error('Choose a destination separate from all inputs')
  }
  mkdirSync(dirname(dest), { recursive: true })
  // A fixed LUT basename keeps arbitrary user paths out of filter expressions.
  const cwd = mkdtempSync(join(dirname(dest), '.grade-'))
  try {
    const path = join(cwd, 'result' + extname(dest))
    build(path, cwd)
    renameSync(path, dest)
    return dest
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

function toJPEG(rgb, width, height, path) {
  if (rgb.length !== width*height*3) throw new Error('Unexpected photo dimensions')
  const data = run(['-f','rawvideo','-pixel_format','rgb24','-video_size',width+'x'+height,
    '-i','pipe:0','-frames:v','1','-vf','scale=out_range=pc:out_color_matrix=bt601:flags=accurate_rnd+full_chroma_int',
    '-c:v','mjpeg','-pix_fmt','yuvj444p','-q:v','1','-threads','1','-f','mjpeg','pipe:1'],
    { input: rgb, maxBuffer: rgb.length + 65536 })
  writeFileSync(path, tagSRGB(data))
}

function decode(file, width, height, filters, alpha = false, cwd) {
  const length = width*height*(alpha ? 4 : 3)
  const pixels = run(['-protocol_whitelist','file','-i',file,'-map','0:v:0',
    '-frames:v','1','-vf',filters,'-pix_fmt',alpha ? 'rgba' : 'rgb24','-f','rawvideo','pipe:1'],
    { cwd, maxBuffer: length + 4096 })
  if (pixels.length !== length) throw new Error('Unexpected decoded photo size')
  return pixels
}

function correction(source = {}) {
  const value = (key, def, lo = -1, hi = 1) => num(source[key] ?? def, lo, hi, key)
  return {
    brightness: value('brightness',0), contrast: value('contrast',1,0,3),
    saturation: value('saturation',1,0,3), sharpness: value('sharpness',0,0,1),
    greens: value('greens',0), blues: value('blues',0),
    flowers: value('flowers',0), warmth: value('warmth',0)
  }
}

// Each correction has a soft luminance-preserving hue selection and bounded
// detail enhancement. Sample unsharpened neighbours for every pixel in a pass.
function adjust(data, w, h, controls, mask) {
  const c = correction(controls)
  let cx = 0, cy = 0, rx = w, ry = h, feather = 0
  if (mask) {
    cx = num(mask.x,0,1,'mask.x')*w
    cy = num(mask.y,0,1,'mask.y')*h
    rx = num(mask.rx,Number.EPSILON,1,'mask.rx')*w
    ry = num(mask.ry,Number.EPSILON,1,'mask.ry')*h
    feather = num(mask.feather ?? .5,0,1,'mask.feather')
  }
  const selective = c.greens || c.blues || c.flowers
  if (!selective && !c.brightness && !c.warmth && !c.sharpness && c.contrast === 1 && c.saturation === 1) return
  const src = c.sharpness ? Buffer.from(data) : data
  const luma = i => (.2126*src[i]+.7152*src[i+1]+.0722*src[i+2])/255
  const x0 = Math.max(0,Math.floor(cx-rx)), x1 = Math.min(w,Math.ceil(cx+rx))
  const y0 = Math.max(0,Math.floor(cy-ry)), y1 = Math.min(h,Math.ceil(cy+ry))
  for (let y=y0; y<y1; y++) for (let x=x0; x<x1; x++) {
    let amount = 1
    if (mask) {
      const d = Math.hypot((x+.5-cx)/rx,(y+.5-cy)/ry)
      if (d >= 1) continue
      if (feather) amount = 1-smooth(1-feather,1,d)
    }
    const i = 3*(y*w+x), r=src[i]/255, g=src[i+1]/255, b=src[i+2]/255, v=luma(i)
    let tone = (v-.5)*c.contrast+.5+c.brightness, sat = c.saturation
    if (c.sharpness && x && y && x+1<w && y+1<h) {
      const edge = v - .25*(luma(i-3)+luma(i+3)+luma(i-3*w)+luma(i+3*w))
      tone += c.sharpness*edge/(1+16*edge*edge)
    }
    if (selective) {
      const { skin, leaf, bloom, blue } = hues(r,g,b,v)
      const delta = c.greens*leaf + c.flowers*Math.min(bloom,1) + c.blues*blue
      sat *= Math.max(0, 1 + delta*(1-.82*skin))
    }
    const warmth = .088*c.warmth*4*v*(1-v)
    data[i] = bytes(r+amount*(tone-v+(r-v)*(sat-1)+warmth))
    data[i+1] = bytes(g+amount*(tone-v+(g-v)*(sat-1)))
    data[i+2] = bytes(b+amount*(tone-v+(b-v)*(sat-1)-warmth))
  }
}

/**
 * Place each photo with a cover crop. x and y range from 0 (left/top) to 1
 * (right/bottom). Each panel inherits the base controls unless it supplies
 * corrections of its own. Masks are relative to the individual cropped panel.
 * Borders extend outside each panel and the full-canvas PNG is drawn last.
 */
export function renderPhoto(item, dest, size, cube = null) {
  if (!jpg(dest)) throw new Error('Use a JPEG destination')
  const w = num(size.width,2,16384,'width',true), h = num(size.height,2,16384,'height',true)
  const layers = [...(item.panels ?? [])]
  if (item.file) layers.unshift({ file:item.file, x:item.x, y:item.y, zoom:item.zoom, left:0, top:0, width:w, height:h })
  if (!layers.length) throw new Error('Provide a photo or at least one panel')
  const files = layers.map(l=>l.file)
  if (item.overlay) files.push(item.overlay)
  if (cube) files.push(cube)
  return output(dest, files, (path,cwd) => {
    if (cube) copyFileSync(cube,join(cwd,'look.cube'))
    const canvas = Buffer.alloc(3*w*h,255)
    for (const layer of layers) {
      const left = num(layer.left,0,w-1,'left',true), top = num(layer.top,0,h-1,'top',true)
      const width = num(layer.width,1,w-left,'panel width',true)
      const height = num(layer.height,1,h-top,'panel height',true)
      const border = num(layer.border ?? 0,0,Math.max(w,h),'border',true)
      const x = num(layer.x ?? .5,0,1,'x'), y = num(layer.y ?? .5,0,1,'y')
      const zoom = num(layer.zoom ?? 1,1,16,'zoom')
      if (layer.lockLook !== undefined && typeof layer.lockLook !== 'boolean') throw Error('lockLook must be boolean')
      probe(layer.file)
      const crop = "crop=w='max(1,min(iw,ih*"+width+"/"+height+")/"+zoom+")':h='max(1,min(ih,iw*"+height+"/"+width+")/"+zoom+")':x=(iw-ow)*"+x+":y=(ih-oh)*"+y+":exact=1"
      const scale = 'scale='+width+':'+height+':out_range=pc:flags=lanczos+accurate_rnd+full_chroma_int'
      let pixels = decode(layer.file,width,height,crop+','+scale+',format=rgb24')
      const controls = layer.corrections ?? item.corrections ?? {}
      adjust(pixels, width, height, controls)
      for (const mask of controls.masks ?? []) adjust(pixels,width,height,mask,mask)
      // Work from the source for every look. Composite borders, protected
      // panels and text after grading so they never inherit the scene tint.
      if (cube && !layer.lockLook) {
        pixels = run(['-f','rawvideo','-pixel_format','rgb24','-video_size',width+'x'+height,
          '-i','pipe:0','-frames:v','1','-vf','format=gbrp16le,lut3d=file=look.cube:interp=tetrahedral,format=rgb24',
          '-f','rawvideo','pipe:1'],{cwd,input:pixels,maxBuffer:pixels.length+4096})
        if (pixels.length !== width*height*3) throw Error('Unexpected graded panel dimensions')
      }
      if (border) {
        const l = Math.max(0,left-border), r = Math.min(w,left+width+border)
        for (let row=Math.max(top-border,0); row<Math.min(top+height+border,h); row++) {
          canvas.fill(255,3*(w*row+l),3*(w*row+r))
        }
      }
      for (let row=0; row<height; row++) {
        pixels.copy(canvas,3*((top+row)*w+left),row*width*3,(row+1)*width*3)
      }
    }
    if (item.overlay) {
      const overlay = probe(item.overlay)
      if (overlay.codec_name !== 'png' || overlay.width !== w || overlay.height !== h) {
        throw new Error('Overlay must be a PNG matching the canvas dimensions')
      }
      const rgba = decode(item.overlay,w,h,'format=rgba',true)
      for (let i=0,j=0; i<rgba.length; i+=4,j+=3) {
        const a = rgba[i+3]/255
        if (!a) continue
        for (let k=0; k<3; k++) canvas[j+k] = Math.round(canvas[j+k]*(1-a)+rgba[i+k]*a)
      }
    }
    toJPEG(canvas,w,h,path)
  })
}

function gradeVideo(src, path, cwd, meta, protect, lut) {
  if (meta.color_transfer !== 'bt709' || meta.color_space !== 'bt709' || meta.color_primaries !== 'bt709') {
    throw new Error('Normalize video to tagged BT.709 SDR before applying a look')
  }
  const count = Number(meta.nb_frames)
  if (!Number.isInteger(count) || count < 1 || meta.avg_frame_rate !== meta.r_frame_rate) {
    throw new Error('Supply a constant-frame-rate MP4 with a known frame count')
  }
  if (protect >= count) return copyFileSync(src,path)
  const range = meta.color_range === 'pc' ? 'pc' : 'tv'
  const rgb = 'scale=in_color_matrix=bt709:in_range='+range+':out_range=pc:flags=bicubic+accurate_rnd+full_chroma_int,format=gbrp16le'
  const yuv = 'scale=in_range=pc:out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int,format=yuv420p'
  const grade = [rgb,lut,yuv].join(',')
  const direct = 'scale=in_range='+range+':out_range=tv,format=yuv420p'
  const graph = protect
    ? '[0:v:0]split[orig][fx];[orig]'+direct+'[clean];[fx]'+grade+"[tone];[clean][tone]overlay=enable='gte(n,"+protect+")':format=yuv420[out]"
    : '[0:v:0]'+grade+'[out]'
  run(['-protocol_whitelist','file','-i',src,'-filter_complex_threads','3','-filter_complex',graph,
    '-map','[out]','-map','0:a?','-c:a','copy','-map_metadata','-1','-map_chapters','-1',
    '-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p',
    '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-fps_mode','passthrough','-movflags','+faststart',path], { cwd })
  const result = probe(path)
  if (+result.nb_frames !== count || result.avg_frame_rate !== meta.avg_frame_rate) {
    throw new Error('Video frame count or frame rate changed during grading')
  }
}

/** Pass null for the natural copy. Protected opening frames skip the LUT. */
export function applyLook(src, dest, cube, opts = {}) {
  const still = jpg(src) && jpg(dest)
  if (!still && !(extname(src).toLowerCase() === '.mp4' && extname(dest).toLowerCase() === '.mp4')) {
    throw new Error('Use matching JPEG or MP4 source and destination formats')
  }
  const protect = num(opts.protectFrames ?? 0,0,Number.MAX_SAFE_INTEGER,'protectFrames',true)
  return output(dest, cube == null ? [src] : [src,cube], (path,cwd) => {
    if (cube == null) return copyFileSync(src,path)
    copyFileSync(cube,join(cwd,'look.cube'))
    const lut = 'lut3d=file=look.cube:interp=tetrahedral'
    const stream = probe(src)
    if (!still) return gradeVideo(src,path,cwd,stream,protect,lut)
    const { width, height } = stream
    const rgb = decode(src,width,height,'scale=in_range=pc:out_range=pc,format=gbrp16le,'+lut+',format=rgb24',false,cwd)
    toJPEG(rgb,width,height,path)
  })
}
