// Integer-rate, straight-cut SDR timelines. All paths supplied by the caller are
// absolute local filenames. Only generated relative names enter the edit pack.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { motionFilters } from './motion.mjs'

const local = ['-protocol_whitelist', 'file']
const formats = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,mp3,wav,aac,flac,aiff,ogg,caf,image2'
const image = ['-f', 'image2', '-pattern_type', 'none']
const meta = ['-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1', '-movie_timescale', 48000, '-movflags', '+faststart']
const positive = x => Number.isSafeInteger(x) && x > 0
const nonnegative = x => Number.isSafeInteger(x) && x >= 0
const label = x => String(x ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim()
const check = (ok, why) => { if (!ok) throw new Error(why) }

function run(tool, args, cwd, maxBuffer = 32 * 1024 * 1024) {
  const p = spawnSync(tool, ['-v', 'error', ...args], { cwd, maxBuffer })
  if (p.error?.code === 'ENOENT') throw new Error('Install FFmpeg and ffprobe and put both on PATH')
  if (p.error) throw p.error
  const errors = p.stderr.toString().trim()
  if (p.status || p.signal || errors) throw new Error(tool + ' failed. ' + (errors || p.signal || p.status))
  return p.stdout
}
const ff = (args, cwd, limit) => run('ffmpeg', ['-nostdin', '-xerror', '-n', '-filter_threads', 2, '-filter_complex_threads', 3, ...args], cwd, limit)
const input = (file, still = false) => [...local, '-format_whitelist', formats, ...(still ? image : []), '-i', file]
function probe(file, count = false, still = false) {
  const out = run('ffprobe', ['-of', 'json', '-show_streams', ...(count ? ['-count_frames'] : []), ...input(file, still)])
  return JSON.parse(out).streams
}
const sound = streams => streams.find(s => s.codec_type === 'audio' && s.codec_name && s.codec_name !== 'unknown')
const picture = streams => streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic)

function inspect(file, what, audioOnly = false) {
  check(typeof file === 'string' && isAbsolute(file), what + ' needs an absolute local file path')
  check(fs.statSync(file, { throwIfNoEntry: false })?.isFile(), what + ' file is missing or unreadable')
  const still = /\.(png|jpe?g)$/i.test(file)
  const streams = probe(file, false, still)
  const a = sound(streams)
  if (audioOnly) {
    check(a, 'The mix has no readable audio track')
    return { file, a }
  }
  const v = picture(streams)
  check(v && (!still || ['png', 'mjpeg'].includes(v.codec_name)), what + ' needs a movie, JPEG or PNG')
  const hdr = v.side_data_list?.some(s => /dovi|hdr|mastering display|content light/i.test(s.side_data_type))
  const allowed = (tag, values) => !tag || tag === 'unknown' || values.includes(tag)
  check(!hdr && allowed(v.color_transfer, ['bt709', 'iec61966-2-1', 'smpte170m']) &&
    allowed(v.color_primaries, ['bt709', 'smpte170m', 'bt470bg']) &&
    allowed(v.color_space, ['bt709', 'rgb', 'gbr', 'smpte170m', 'bt470bg']),
    what + ' needs normalized SDR. Convert HDR or wide-gamut footage to sRGB or Rec. 709 first.')
  return { file, v, a, still }
}

function controls(values = {}, what) {
  const bounds = { brightness:[0,-1,1], contrast:[1,0,3], saturation:[1,0,3], sharpness:[0,0,1] }
  check(values && typeof values === 'object' && !Array.isArray(values), what + ' corrections must be an object')
  for (const key of Object.keys(values)) check(Object.hasOwn(bounds,key), what + ' has unsupported correction ' + key)
  const result = {}
  for (const [key, [neutral,min,max]] of Object.entries(bounds)) {
    const value = Object.hasOwn(values,key) ? values[key] : neutral
    check(Number.isFinite(value) && value >= min && value <= max, what + ' ' + key + ' must be between ' + min + ' and ' + max)
    result[key] = value
  }
  return result
}

function plan(item, size) {
  const { width, height } = size ?? {}
  check([width, height].every(x => positive(x) && x % 2 === 0), 'Use positive even pixel dimensions')
  const { fps, clips, overlays = [], audio } = item
  check([24, 25, 30, 60].includes(fps), 'Choose 24, 25, 30 or 60 fps')
  check(Array.isArray(clips) && clips.length, 'A timeline needs at least one clip')
  check(Array.isArray(overlays), 'Overlays must be an array')
  const fileName = (n, count) => String(n + 1).padStart(Math.max(2, String(count).length), '0')
  let frames = 0
  const shots = clips.map((c, i) => {
    const what = 'Clip ' + (i + 1)
    check(positive(c?.frames), what + ' needs a positive whole number of frames')
    const { in: offset = 0, x = .5, y = .5 } = c
    check(Number.isFinite(offset) && offset >= 0, what + ' in must be nonnegative seconds')
    check([x,y].every(z => Number.isFinite(z) && z >= 0 && z <= 1), what + ' crop x and y must be between 0 and 1')
    const source = inspect(c.file, what)
    check(!source.still || offset === 0, what + ' is a still and must start at zero')
    const startFrame = frames
    frames += c.frames
    check(Number.isSafeInteger(frames * (48000 / fps)), 'Timeline too long for exact audio timing')
    return { source, offset, x, y, corrections:controls(c.corrections,what), filters:motionFilters(c.masks,c.frames), startFrame, endFrame: frames, name: label(c.name) || what,
      file: 'Clips/' + fileName(i, clips.length) + '.mp4' }
  })
  const titles = overlays.map((o, i) => {
    const what = 'Overlay ' + (i + 1)
    const { startFrame, endFrame, fadeIn = 0, fadeOut = 0 } = o ?? {}
    check(nonnegative(startFrame) && positive(endFrame) && startFrame < endFrame && endFrame <= frames,
      what + ' must occupy a nonempty frame range within the picture')
    check(nonnegative(fadeIn) && nonnegative(fadeOut) && fadeIn + fadeOut < endFrame - startFrame,
      what + ' fades must use whole frames and leave at least one full-opacity frame')
    const source = inspect(o.file, what)
    check(source.still && source.v.codec_name === 'png', what + ' needs a transparent PNG')
    return { source, startFrame, endFrame, fadeIn, fadeOut, name: label(o.name) || what,
      file: 'Overlays/' + fileName(i, overlays.length) + '.png' }
  })
  const mix = audio === 'source' ? 'source' : audio == null ? null : inspect(audio, 'Mix', true)
  return { fps, width, height, frames, shots, titles, mix }
}

function encode(fps, crf) {
  return ['-c:v', 'libx264', '-threads', 4, '-preset', 'fast', '-crf', crf, '-g', 2*fps,
    '-pix_fmt', 'yuv420p', '-r', fps, '-fps_mode', 'cfr', '-colorspace', 'bt709', '-color_range', 'tv',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', ...meta]
}
function verifyPicture(file, p, frames, hasAudio = false) {
  const streams = probe(file, true)
  const v = picture(streams)
  check(v && v.codec_name === 'h264' && v.width === p.width && v.height === p.height &&
    v.pix_fmt === 'yuv420p' && [v.color_space, v.color_primaries, v.color_transfer].every(c=>c === 'bt709') &&
    !v.side_data_list?.some(s => s.rotation % 360) && +v.start_time === 0 &&
    v.avg_frame_rate === p.fps + '/1' && streams.length === (hasAudio ? 2 : 1), 'Unexpected output format')
  check(+v.nb_read_frames === frames && Math.abs(+v.duration * p.fps - frames) < .01,
    'Requested ' + frames + ' frames but decoded ' + v.nb_read_frames + '. Check the source length and in point.')
  if (hasAudio) check(sound(streams)?.codec_name === 'aac', 'Final audio track is missing')
}

function renderShot(c, p, dir) {
  const { width: w, height: h, fps } = p
  const { v, file, still } = c.source
  const n = c.endFrame - c.startFrame
  if (!still && +v.duration > 0) {
    check(c.offset + n/fps <= +v.duration + .0005, 'Requested trim exceeds the source duration')
  }
  // FFmpeg applies display rotation before these filters. Crop in display aspect,
  // with x/y specifying positions within the available horizontal/vertical travel.
  const matrix = v.codec_name === 'mjpeg' || ['bt470bg', 'smpte170m'].includes(v.color_space) ? 'smpte170m' : 'bt709'
  const vf = ['setpts=PTS-STARTPTS', still ? 'trim=end_frame=1' : 'fps=' + fps,
    "crop=w='min(iw,round(ih*" + w + '/' + h + "/sar))':h='min(ih,round(iw*" + h + '/' + w +
      "*sar))':x='round((iw-ow)*" + c.x + ")':y='round((ih-oh)*" + c.y + ")':exact=1",
    'scale=' + w + ':' + h + ':flags=lanczos+accurate_rnd:in_color_matrix=' + matrix + ':out_color_matrix=bt709:out_range=tv',
    'format=yuv420p', 'setsar=1']
  const {brightness, contrast, saturation, sharpness} = c.corrections
  if (brightness || contrast !== 1 || saturation !== 1)
    vf.push('eq=brightness=' + brightness + ':contrast=' + contrast + ':saturation=' + saturation)
  if (sharpness) vf.push('unsharp=5:5:' + sharpness + ':5:5:0')
  if (still) vf.push('tpad=stop_mode=clone:stop=' + (n-1))
  vf.push('settb=1/' + fps, 'setpts=N', ...c.filters)
  const output = join(dir, c.file)
  ff(['-threads', 3, ...(still ? ['-framerate', fps] : ['-ss', c.offset.toFixed(9)]), ...input(file, still),
    '-map', '0:' + v.index, '-an', '-vf', vf.join(','), '-frames:v', n, ...encode(fps, 13), output])
  verifyPicture(output, p, n)
}

function renderTitle(o, p, dir) {
  const { width: w, height: h } = p
  const output = join(dir, o.file)
  const vf = 'format=rgba,scale=' + w + ':' + h + ':flags=lanczos:force_original_aspect_ratio=decrease,' +
    'pad=' + w + ':' + h + ':(ow-iw)/2:(oh-ih)/2:color=black@0,format=rgba,setsar=1'
  ff([...input(o.source.file, true), '-vf', vf, '-map_metadata', '-1', '-frames:v', 1, '-update', 1, output])
  const alpha = ff([...input(output, true), '-vf', 'alphaextract', '-frames:v', 1, '-f', 'rawvideo', 'pipe:1'], dir, w*h + 65536)
  check(alpha.length === w * h && alpha.some(x => x > 0) && alpha.some(x => x < 255),
    'The title must have both visible and transparent pixels')
}

// All supported frame rates divide 48 kHz exactly. Trim/pad each audio segment
// before concatenation so missing sound cannot shift the start of later clips.
function renderMix(p, dir) {
  if (!p.mix) return null
  const sourceMode = p.mix === 'source'
  const parts = sourceMode ? p.shots : [{source:p.mix, offset:0, startFrame:0, endFrame:p.frames}]
  const args = [], chain = []
  let index = 0
  for (const [i, c] of parts.entries()) {
    const samples = (c.endFrame - c.startFrame) * (48000 / p.fps)
    const { file, a } = c.source
    let audio = 'anullsrc=sample_rate=48000:channel_layout=stereo'
    if (a) {
      if (c.offset) args.push('-ss', c.offset.toFixed(9))
      args.push(...input(file))
      audio = '[' + index++ + ':' + a.index + ']aresample=48000:first_pts=0,apad=whole_len=' + samples
    }
    chain.push(audio + ',atrim=end_sample=' + samples + ',aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=N/SR/TB[a' + i + ']')
  }
  if (!index) return null
  const name = 'Audio.m4a', output = join(dir, name)
  const a = p.mix.a
  if (!sourceMode && a.codec_name === 'aac' && +a.sample_rate === 48000 && a.channels === 2 &&
    +a.start_time === 0 && Math.abs(+a.duration - p.frames/p.fps) < .001) {
    ff([...args, '-map', '0:' + a.index, '-c:a', 'copy', ...meta, output])
  } else {
    chain.push(parts.map((_,i) => '[a'+i+']').join('') + 'concat=n=' + parts.length + ':v=0:a=1[mix]')
    ff([...args, '-filter_complex', chain.join(';'), '-map', '[mix]', '-c:a', 'aac', '-b:a', '256k', ...meta, output])
  }
  const track = sound(probe(output))
  check(track && track.codec_name === 'aac' && track.channels === 2 && +track.sample_rate === 48000 &&
    Math.abs(+track.duration - p.frames/p.fps) < .001, 'Audio length differs from the picture')
  return name
}

function composite(p, dir, audio, out) {
  const list = join(dir, 'shots.ffconcat')
  fs.writeFileSync(list, p.shots.map(c => "file '" + c.file + "'\n").join(''))
  // Let the child resolve all relative paths inside the kit. The concat demuxer
  // interprets "#" in absolute parent folders as a URL fragment.
  const args = [...local, '-threads', 3, '-f', 'concat', '-safe', 1, '-i', 'shots.ffconcat']
  const graph = ['[0:v]settb=1/' + p.fps + ',setpts=N[p0]']
  for (const [i, o] of p.titles.entries()) {
    args.push('-framerate', p.fps, ...input(join(dir, o.file), true))
    const last = o.endFrame - o.startFrame - 1
    const filters = ['format=rgba', 'tpad=stop_mode=clone:stop=' + last]
    if (o.fadeIn) filters.push('fade=in:s=0:n=' + o.fadeIn + ':alpha=1')
    if (o.fadeOut) filters.push('fade=out:s=' + (last-o.fadeOut) + ':n=' + o.fadeOut + ':alpha=1')
    filters.push('settb=1/' + p.fps, 'setpts=N+' + o.startFrame, 'scale=iw:ih:out_color_matrix=bt709:out_range=tv', 'format=yuva420p')
    graph.push('[' + (i+1) + ':v]' + filters.join(',') + '[t' + i + ']')
    graph.push('[p' + i + '][t' + i + ']overlay=eof_action=pass:repeatlast=0[p' + (i+1) + ']')
  }
  if (audio) args.push(...input(join(dir, audio)))
  args.push('-filter_complex', graph.join(';'), '-map', '[p' + p.titles.length + ']')
  if (audio) args.push('-map', (p.titles.length+1) + ':a', '-c:a', 'copy')
  ff([...args, ...encode(p.fps, 15), out], dir)
  fs.unlinkSync(list)
}

function assemble(p, dir, audio, out) {
  if (p.shots.length === 1 && !p.titles.length) {
    // Single takes are already at delivery size and rate. Keep every packet.
    const args = input(join(dir, p.shots[0].file))
    if (audio) args.push(...input(join(dir, audio)))
    args.push('-map', '0:v:0')
    if (audio) args.push('-map', '1:a:0')
    ff([...args, '-c', 'copy', ...meta, out])
  } else composite(p, dir, audio, out)
  verifyPicture(out, p, p.frames, !!audio)
  if (audio) {
    const hash = f => ff([...input(f), '-map', '0:a', '-c:a', 'copy', '-f', 'hash', '-hash', 'sha256', 'pipe:1'])
    check(hash(out).equals(hash(join(dir, audio))), 'Staged and final AAC audio differ')
  }
}

function timing(p, dir, name, audio) {
  const seconds = f => (f/p.fps).toFixed(6)
  const rows = [['Layer','File','Start frame','End frame exclusive','Description','Start seconds','End seconds',
    'Frame count','Fade in frames','Fade out frames']]
  const row = (layer, c) => rows.push([layer, c.file, c.startFrame, c.endFrame, c.name, seconds(c.startFrame),
    seconds(c.endFrame), c.endFrame-c.startFrame, c.fadeIn ?? '', c.fadeOut ?? ''])
  for (const c of p.shots) row('Picture', c)
  if (audio) row('Audio', {file:audio, startFrame:0, endFrame:p.frames, name:'Stereo mix'})
  for (const o of p.titles) row('Overlay', o)
  fs.writeFileSync(join(dir, 'Timing.tsv'), rows.map(r => r.join('\t')).join('\n') + '\n')
  const notes = [label(name) || 'Timeline',
    p.width + ' × ' + p.height + '   ·   ' + p.fps + ' fps   ·   Rec. 709 SDR',
    p.frames + ' frames   ·   ' + seconds(p.frames) + ' seconds', '',
    'Add the silent clips in numerical order. Keep each at full length and original speed. Use straight cuts.',
    audio ? 'Align Audio.m4a with frame zero. Keep it at its original volume.' : 'This edit is silent.',
    'Timing.tsv starts at frame zero. Each end is the first frame after that item.']
  if (p.titles.length) {
    notes.push('', 'Center the transparent PNGs at full canvas size. Add them in this order, with later layers on top.')
    for (const o of p.titles) {
      notes.push(o.file + '   ·   ' + seconds(o.startFrame) + '–' + seconds(o.endFrame) + ' seconds')
      if (o.fadeIn) notes.push('Fade up from frame ' + o.startFrame + ' to ' + (o.startFrame + o.fadeIn) + '.')
      if (o.fadeOut) notes.push('Fade down from frame ' + (o.endFrame - 1 - o.fadeOut) + ' to ' + (o.endFrame - 1) + '.')
    }
  }
  fs.writeFileSync(join(dir, 'Assembly.txt'), notes.join('\n') + '\n')
}

/** Render a fresh MP4 and a private, layered import kit. Never overwrite a previous edit. */
export function renderTimeline(item, dest, stageDir, size) {
  check(isAbsolute(dest) && /\.mp4$/i.test(dest) && isAbsolute(stageDir), 'Expected absolute MP4 and staging paths')
  check(!fs.existsSync(dest) && !fs.existsSync(stageDir), 'Choose a new destination and staging folder')
  check(resolve(dest) !== resolve(stageDir) && !resolve(dest).startsWith(resolve(stageDir) + sep), 'Keep the master outside the staging folder')
  const p = plan(item, size)
  for (const parent of [dirname(dest), dirname(stageDir)]) fs.mkdirSync(parent, { recursive: true, mode: 0o700 })
  const dir = fs.mkdtempSync(join(dirname(stageDir), '.timeline-'))
  try {
    fs.mkdirSync(join(dir, 'Clips'))
    if (p.titles.length) fs.mkdirSync(join(dir, 'Overlays'))
    for (const c of [...p.shots, ...p.titles]) {
      try { (c.fadeIn == null ? renderShot : renderTitle)(c, p, dir) }
      catch (error) { throw new Error(c.file + ' (' + c.name + ') — ' + error.message, {cause:error}) }
    }
    const audio = renderMix(p, dir)
    const out = join(dir, 'master.mp4')
    assemble(p, dir, audio, out)
    timing(p, dir, item.name, audio)
    fs.copyFileSync(out, dest, fs.constants.COPYFILE_EXCL)
    try {
      fs.unlinkSync(out)
      fs.renameSync(dir, stageDir)
    } catch (error) { fs.unlinkSync(dest); throw error }
    const publicCut = ({source, ...cut}) => cut
    return { fps:p.fps, frames:p.frames, duration:p.frames/p.fps, cuts:p.shots.slice(1).map(c => c.startFrame),
      audio, clips:p.shots.map(publicCut), overlays:p.titles.map(publicCut) }
  } finally { fs.rmSync(dir, {recursive:true, force:true}) }
}
