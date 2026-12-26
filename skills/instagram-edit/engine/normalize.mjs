// The input is a Rec. 2020 non-constant-luminance HLG base layer. This is a
// display rendering for SDR delivery, independent of any creative look.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

function inverseHLG(v) {
  return v <= .5 ? v*v/3 : (Math.exp((v-.55991073)/.17883277)+.28466892)/12
}

function displayTable() {
  const lines = ['LUT_3D_SIZE 33']
  for (let k=0; k<=32; k++) for (let j=0; j<=32; j++) for (let i=0; i<=32; i++) {
    const [r,g,b] = [i,j,k].map(n => inverseHLG(n/32))
    const y = .2627*r + .678*g + .0593*b
    const rgb = [
      1.6605*r - .5876*g - .0728*b,
      -.1246*r + 1.1329*g - .0083*b,
      -.0182*r - .1006*g + 1.1187*b
    ]
    const mapped = rgb.map(v => Math.pow(Math.max(0,(.79*v+.21*y)*4.1/(1+3.3*y)),.48))
    lines.push(mapped.map(v => Math.min(1,v).toFixed(5)).join(' '))
  }
  return lines.join('\n')+'\n'
}

const input = file => ['-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm','-i',file]
const check = (ok, msg) => { if (!ok) throw new Error(msg) }
function inspect(file) {
  const data = JSON.parse(execFileSync('ffprobe',
    ['-v','error','-show_streams','-show_format','-of','json',...input(file)],
    { maxBuffer: 8*1024*1024 }))
  const v = data.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic)
  const a = data.streams.find(s => s.codec_type === 'audio')
  check(v,'A video stream is required')
  return { v, a, format: data.format }
}

function dimensions(v, limit) {
  const rotation = v.side_data_list?.find(s => s.rotation != null)?.rotation ?? Number(v.tags?.rotate ?? 0)
  check(rotation%90 === 0,'Expected a right-angle rotation')
  const rotated = Math.abs(rotation)%180 === 90
  const width = rotated ? v.height : v.width, height = rotated ? v.width : v.height
  const scale = limit ? Math.min(1,limit/Math.max(width,height)) : 1
  const even = n => Math.max(2,Math.round(n*scale/2)*2)
  return { width: even(width), height: even(height) }
}

/**
 * Normalize a local HLG movie. in and duration use seconds. maxSide is a cap
 * after autorotation. Set it to zero to preserve the full even raster.
 * Returns output dimensions, fps, frame count, duration and audio presence.
 */
export function normalizeHLG(src, dest, opts = {}) {
  check(isAbsolute(src) && isAbsolute(dest) && /\.mp4$/i.test(dest),'Supply absolute input and MP4 output paths')
  check(resolve(src) !== resolve(dest),'Choose a separate destination for the SDR output')
  const { fps=30, in:start=0, duration, maxSide=1920 } = opts
  check(Number.isSafeInteger(fps) && fps>=1 && fps<=120,'Use a whole frame rate between 1 and 120')
  check(Number.isFinite(start) && start>=0,'The start time must be nonnegative seconds')
  check(duration === undefined || (Number.isFinite(duration) && duration>0),'Duration must be positive seconds')
  check(Number.isSafeInteger(maxSide) && maxSide>=0 && maxSide%2===0,'maxSide must be zero or an even number of pixels')
  const { v, a } = inspect(src)
  check(v.color_transfer === 'arib-std-b67' && v.color_primaries === 'bt2020' && v.color_space === 'bt2020nc',
    'Expected explicitly tagged Rec. 2020 HLG with bt2020nc matrix. Check the source transfer, primaries and matrix.')
  check(['tv','pc'].includes(v.color_range),'Expected a tagged full or limited range HLG source')
  check(!Number.isFinite(+v.duration) || start < +v.duration,'Start is past the end of the source')
  const { width, height } = dimensions(v, maxSide)
  const flags = 'lanczos+accurate_rnd+full_chroma_int'
  // Expand the source range and reconstruct 16-bit RGB at native resolution.
  // Only the second scaler changes the image size, after the display transform.
  const vf = [
    'fps='+fps+':start_time=0',
    'scale=iw:ih:in_color_matrix=bt2020:in_range='+v.color_range+':out_range=pc:flags='+flags,
    'format=gbrp16le',
    'lut3d=file=display.cube:interp=tetrahedral',
    'scale='+width+':'+height+':in_range=pc:out_range=tv:out_color_matrix=bt709:flags='+flags,
    'format=yuv420p',
    'sidedata=mode=delete',
    'setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
  ]
  const audio = !a ? ['-an'] : [
    '-map','0:'+a.index, ...(a.codec_name==='aac' && !start && duration===undefined
      ? ['-c:a','copy'] : ['-c:a','aac','-b:a','256k','-ar','48000'])
  ]
  mkdirSync(dirname(dest), { recursive: true })
  const cwd = mkdtempSync(join(dirname(dest),'.hlg-'))
  try {
    const path = join(cwd,'sdr.mp4')
    writeFileSync(join(cwd,'display.cube'),displayTable())
    execFileSync('ffmpeg', [
      '-nostdin','-v','error','-xerror','-threads','4','-filter_threads','3',
      ...(start ? ['-ss',String(start)] : []), ...input(src),
      ...(duration===undefined ? [] : ['-t',String(duration)]),
      '-map','0:'+v.index, ...audio, '-sn','-dn','-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1',
      '-vf',vf.join(','),'-fps_mode','cfr','-r',String(fps),
      '-c:v','libx264','-preset','veryfast','-crf','15','-threads:v','4','-pix_fmt','yuv420p',
      '-color_range','tv','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
      '-movflags','+faststart',path
    ], { cwd })
    const { v:video, a:sound, format } = inspect(path)
    check(video.codec_name==='h264' && video.pix_fmt==='yuv420p' && video.width===width && video.height===height,
      'Check the normalized video size or codec')
    check(video.color_range==='tv' && [video.color_transfer,video.color_primaries,video.color_space].every(t=>t==='bt709'),
      'The normalized video needs limited-range BT.709 tags')
    check(video.avg_frame_rate===fps+'/1' && Number(video.nb_frames)>0 && Boolean(sound)===Boolean(a),
      'Check normalized frame rate, duration and audio')
    check(!video.side_data_list?.some(s=>s.rotation || /dovi|hdr|mastering display|content light/i.test(s.side_data_type)),
      'Unexpected HDR or rotation metadata in the SDR output')
    check(![format,video,sound].some(s=>Object.keys(s?.tags??{}).some(k=>/location|gps|iso6709/i.test(k))),
      'Unexpected location metadata in the output')
    renameSync(path,dest)
    return { width, height, frames:+video.nb_frames, fps, duration:+video.duration, audio:Boolean(sound) }
  } finally {
    rmSync(cwd,{recursive:true,force:true})
  }
}
