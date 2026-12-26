// Exchange the clean, straight-cut picture and the separate mix. PNG layers
// stay in the staging folder with their original timing sheet for refinement.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const check = (ok, message) => { if (!ok) throw new Error(message) }
const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }
const escape = value => String(value).replace(/[\u0000-\u001f\ud800-\udfff\ufffe\uffff]/gu,' ')
  .replace(/[&<>"']/g, c => entities[c])

function localFile(dir, file) {
  check(file && !isAbsolute(file) && !/^(?:[a-z]+:|\\)/i.test(file), 'Expected a relative path inside the pack')
  const path = fs.realpathSync(resolve(dir, file))
  const rel = relative(dir, path)
  check(rel !== '..' && !rel.startsWith('..'+sep) && !isAbsolute(rel) && fs.statSync(path).isFile(),
    'File outside the staging pack: ' + file)
  return path
}

function media(path) {
  const probe = execFileSync('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file', '-format_whitelist', 'mov',
    '-count_frames', '-of', 'json', '-show_streams', path], {encoding:'utf8', stdio:['ignore','pipe','pipe']})
  const { streams } = JSON.parse(probe)
  check(streams.length === 1 && +streams[0].start_time === 0, basename(path) + ' must have one stream beginning at zero')
  return streams[0]
}

function readPack(dir, fps) {
  const rows = fs.readFileSync(localFile(dir, 'Timing.tsv'), 'utf8').replace(/^\uFEFF/, '')
    .split(/\r?\n/).filter(line => line.trim()).map(line => line.split('\t'))
  const header = (rows.shift() ?? []).map(x=>x.trim())
  for (const key of ['Layer', 'File', 'Start frame', 'End frame exclusive'])
    check(header.includes(key) && header.indexOf(key) === header.lastIndexOf(key), 'Expected one Timing.tsv column named ' + key)
  const clips = []
  let frames = 0, width, height, mix
  for (const row of rows) {
    const field = key => row[header.indexOf(key)]?.trim() ?? ''
    const kind = field('Layer'), file = field('File')
    if (kind === 'Overlay') continue
    check(kind === 'Picture' || kind === 'Audio', 'Unknown timing layer ' + kind)
    const start = field('Start frame'), end = field('End frame exclusive')
    check([start,end].every(s => /^\d+$/.test(s) && Number.isSafeInteger(+s)) && +end > +start, 'Invalid frame range for ' + file)
    if (kind === 'Audio') {
      check(!mix && +start === 0, 'Expected one full mix starting at zero')
      mix = { file, frames:+end }
      continue
    }
    check(+start === frames, 'Picture cuts must be continuous from frame zero at ' + file)
    check(/\.mp4$/i.test(file), 'Expected a clean MP4 picture clip: ' + file)
    const path = localFile(dir, file)
    const v = media(path)
    const [num, den] = v.avg_frame_rate.split('/').map(Number)
    const count = +end - frames
    check(v.codec_type === 'video' && v.width && v.height && num/den === fps, file + ' has the wrong video format or frame rate')
    check(+v.nb_read_frames === count && Math.abs(+v.duration * fps - count) < .1, file + ' length differs from Timing.tsv')
    check(!['smpte2084','arib-std-b67'].includes(v.color_transfer) && v.color_primaries !== 'bt2020',
      file + ' must be normalized to Rec. 709 SDR')
    if (!clips.length) { width = v.width; height = v.height }
    check(width === v.width && height === v.height, 'Inconsistent canvas for ' + file)
    clips.push({ path, id:'r'+(clips.length+2), name:field('Description') || basename(file), start:frames, count })
    frames = +end
  }
  check(clips.length, 'Timing.tsv contains no picture clips')
  if (!mix) {
    // Older packs sometimes list only picture rows and keep the mix at the root.
    const candidates = fs.readdirSync(dir).filter(f => !f.startsWith('.') && /\.m4a$/i.test(f))
    check(candidates.length <= 1, 'Specify the correct mix in Timing.tsv')
    if (candidates.length) mix = {file:candidates[0], frames}
  }
  if (mix) {
    check(mix.frames === frames && /\.m4a$/i.test(mix.file), 'Expected a full-length M4A mix')
    const path = localFile(dir, mix.file)
    const a = media(path)
    check(a.codec_type === 'audio' && a.codec_name === 'aac' && [1,2].includes(a.channels) &&
      [44100,48000].includes(+a.sample_rate) && Math.abs(+a.duration*fps - frames) < .1, 'Check the mix length and AAC format')
    mix = { path, id:'r'+(clips.length+2), channels:a.channels, rate:+a.sample_rate }
  }
  return { clips, frames, width, height, mix }
}

/** Write a fresh FCPXML 1.9 after the local pack reaches its final location. */
export function exportTimeline(stageDir, fps, name, dest) {
  check([24,25,30,60].includes(fps), 'Choose 24, 25, 30 or 60 fps')
  check(/\.fcpxml$/i.test(dest) && !fs.existsSync(dest), 'Choose a fresh .fcpxml file')
  const dir = fs.realpathSync(stageDir)
  const {clips, frames, width, height, mix} = readPack(dir, fps)
  // Express media starts, durations and sequence offsets in the same rational
  // timebase. Rounded decimal seconds can accumulate a frame over many cuts.
  const time = n => n === 0 ? '0s' : n + '/' + fps + 's'
  const title = escape(name || basename(dir))
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE fcpxml>',
    '<fcpxml version="1.9">',
    '  <resources>',
    '    <format id="r1" frameDuration="' + time(1) + '" width="' + width + '" height="' + height + '" colorSpace="1-1-1 (Rec. 709)"/>'
  ]
  for (const asset of mix ? [...clips, mix] : clips) {
    const tracks = asset === mix ? 'hasAudio="1" audioSources="1" audioChannels="' + mix.channels + '" audioRate="' + mix.rate + '"'
      : 'hasVideo="1" videoSources="1" format="r1"'
    xml.push('    <asset id="' + asset.id + '" name="' + escape(basename(asset.path)) +
      '" start="0s" duration="' + time(asset.count ?? frames) + '" ' + tracks + '>',
      '      <media-rep kind="original-media" src="' + escape(pathToFileURL(asset.path).href) + '"/>',
      '    </asset>')
  }
  xml.push('  </resources>', '  <library>', '    <event name="' + title + '">', '      <project name="' + title + '">',
    '        <sequence format="r1" duration="' + time(frames) + '" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">',
    '          <spine>')
  for (const c of clips) {
    const shot = '            <asset-clip ref="' + c.id + '" name="' + escape(c.name) +
      '" offset="' + time(c.start) + '" start="0s" duration="' + time(c.count) + '"'
    if (c.start === 0 && mix) {
      // One connected audio clip spanning the whole edit, not a new edit at each shot.
      xml.push(shot + '>',
        '              <asset-clip ref="' + mix.id + '" name="' + escape(basename(mix.path)) +
        '" lane="-1" offset="0s" start="0s" duration="' + time(frames) + '"/>',
        '            </asset-clip>')
    } else xml.push(shot + '/>')
  }
  xml.push('          </spine>', '        </sequence>', '      </project>', '    </event>', '  </library>', '</fcpxml>', '')
  fs.mkdirSync(dirname(dest), {recursive:true, mode:0o700})
  fs.writeFileSync(dest, xml.join('\n'), {flag:'wx', mode:0o600})
  return { fps, width, height, frames, cuts:clips.slice(1).map(c => c.start), audio:!!mix }
}
