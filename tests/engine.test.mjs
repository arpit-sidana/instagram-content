// Exercise the public CLI from outside the project using only synthetic media.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../skills/instagram-edit/engine/run.mjs', import.meta.url))
const available = ['ffmpeg', 'ffprobe'].every(tool => spawnSync(tool, ['-version']).status === 0)

function workspace(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'engine-test-'))
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }))
  const path = file => join(dir, file)
  const read = file => fs.readFileSync(path(file))
  const json = file => JSON.parse(read(file))
  const write = (file, value) => fs.writeFileSync(path(file), JSON.stringify(value))
  function run(expected, ...args) {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd:dir, encoding:'utf8' })
    assert.ifError(result.error)
    assert.equal(result.status, expected, result.stderr || result.stdout)
    return expected ? result.stderr : result.stdout
  }
  return { path, read, json, write, ok:(...args)=>run(0,...args), fail:(...args)=>run(1,...args) }
}

test('invalid plans fail before reserving a build folder', t => {
  const { path, write, fail } = workspace(t)
  const item = { id:'study', kind:'photo', name:'Study', file:'input.jpg' }
  const project = { version:1, title:'Studies', edition:'one', items:[item] }
  write('bad.json', { ...project, looks:['unavailable'] })
  assert.match(fail('plan','bad.json'), /look/i)
  write('bad.json', { ...project, items:[{ ...item, id:'../outside' }] })
  assert.match(fail('build','bad.json','output'), /item ID/i)
  assert.equal(fs.existsSync(path('output')), false)
})

test('demo builds, verifies and collects the requested looks into a fresh directory',
  { skip:available ? false : 'Requires FFmpeg and ffprobe' }, t => {
    const { path, read, json, write, ok, fail } = workspace(t)
    const project = 'demo set/project.json', dir = 'demo set/review'
    const file = name => dir+'/'+name
    ok('demo','demo set')
    const plan = ok('plan',project)
    assert.match(plan,/card-01 photo 320×400/)
    assert.match(plan,/reel-01 video 270×480 48 frames @ 30 fps/)
    const catalog = json(file('Catalog.json'))
    const [photo,film] = catalog.items
    assert.deepEqual(film.shots.map(s=>s.start),[0,1])
    assert.equal(film.spec.audio,true)
    assert.ok(read(file('Review.html')).includes('Private review'))
    assert.ok(read(file('Edits/'+film.id+'/Timeline.fcpxml')).includes('<fcpxml'))
    const report = json(file('Verification.json'))
    assert.equal(report.files.length,9)
    assert.match(ok('verify',dir),/9 files verified/)

    const picks = { edition:catalog.edition, picks:{[photo.id]:'mist',[film.id]:'ember'} }
    write('picks.json',{...picks,edition:'stale'})
    assert.match(fail('collect',dir,'picks.json','selected'),/edition/i)
    assert.equal(fs.existsSync(path('selected')),false)
    write('picks.json',picks)
    ok('collect',dir,'picks.json','selected')
    assert.deepEqual(json('selected/Picks.json'),picks)
    for(const [output,source] of [['Media/01.jpg',photo.files.mist],['Media/02.mp4',film.files.ember],
      ['Covers/02.jpg',film.covers.ember]]) {
      assert.ok(read('selected/'+output).equals(read(file(source))),output)
    }
    write('picks.json',{...picks,picks:{}})
    assert.match(fail('collect',dir,'picks.json','selected'),/exists/i)
    assert.deepEqual(json('selected/Picks.json'),picks)
    assert.match(fail('build',project,dir),/exists/i)
    assert.deepEqual(json(file('Verification.json')),report)

    // A different but valid JPEG should fail comparison with the original report.
    fs.copyFileSync(path(file(photo.files.mist)),path(file(photo.files.natural)))
    assert.match(fail('verify',dir),/differs from the original/i)
  })
