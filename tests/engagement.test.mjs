import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const script=fileURLToPath(new URL('../skills/instagram-learn/scripts/compare-engagement.mjs',import.meta.url))
const base={account:'studio',id:'one',format:'reel',distribution:'organic',cohort:'paper',
  postedAt:'2026-01-06T02:30:00Z',collectedAt:'2026-01-07T02:30:00Z'}
function run(rows,timezone='America/Chicago',invalid=false) {
  const input=JSON.stringify({timezone,observations:rows.map(row=>({...base,...row}))})
  const result=spawnSync(process.execPath,[script,'-'],{input,encoding:'utf8'})
  assert.equal(result.status,invalid?1:0,result.stderr)
  if (!invalid) return JSON.parse(result.stdout)
  assert.equal(result.stdout,'')
}

test('audience-local windows cross midnight and account for daylight saving time',()=>{
  const r=run([{}, {id:'two',postedAt:'2026-07-07T02:30Z',collectedAt:'2026-07-08T02:30Z'}])
  const [group]=r.comparisons
  assert.deepEqual(group.windows.map(w=>[w.weekday,w.start,w.endExclusive]),[['Mon','18:00','21:00'],['Mon','21:00','24:00']])
  assert.match(group.caution,/Insufficient/)
  assert.deepEqual(group.baseline.reach,{n:0,median:null})
})

test('closest unique post-age capture wins and ties prefer earlier snapshots',()=>{
  const r=run([
    {reach:80,collectedAt:'2026-01-07T03:30Z'},
    {reach:75,collectedAt:'2026-01-07T01:30Z'},
    {saves:3,collectedAt:'2026-01-06T19:30-06:00'},
    {reach:190,collectedAt:'2026-01-13T02:30Z'},
    {reach:130,collectedAt:'2026-01-09T02:30Z'},
  ])
  assert.deepEqual([r.uniquePosts,r.duplicateSnapshots,r.retainedSnapshots,r.outsideAgeWindows],[1,2,2,1])
  assert.deepEqual(r.comparisons.map(g=>[g.targetHours,g.baseline.reach.median]),[[24,75],[168,190]])
  assert.equal(r.comparisons[0].baseline.savesPerReach.median,3/75)
})

test('per-post rates preserve zero, missing metrics, separate sends and repeat watches',()=>{
  const {baseline:b}=run([{reach:100,shares:0,sends:4,saves:2,durationSeconds:10,averageWatchSeconds:12},
    {id:'b',reach:400,shares:40,sends:null},{id:'c',views:80,saves:7},{id:'d',reach:0,sends:0}]).comparisons[0]
  assert.deepEqual(b.sharesPerReach,{n:2,median:.05})
  assert.deepEqual(b.sendsPerReach,{n:1,median:.04})
  assert.deepEqual(b.savesPerReach,{n:1,median:.02})
  assert.deepEqual(b.watchDurationRatio,{n:1,median:1.2})
})

test('accounts, formats, distribution and cohorts stay separate, even with overlapping IDs',()=>{
  const r=run([{}, {account:'studio-two'},{id:'b',format:'carousel'},{id:'c',distribution:'boosted'},{id:'d',cohort:'metal'}])
  assert.equal(r.comparisons.length,5)
  assert.ok(r.comparisons.every(g=>g.baseline.posts===1&&g.windows[0].smallSample))
  assert.match(run([]).notes.at(-1),/Insufficient/)
})

test('single photos use their own baseline and exclude replies with unreported reach from rates',()=>{
  const r=run([{format:'photo',reach:100,likes:15,comments:0},
    {format:'photo',id:'two',reach:200,likes:10,comments:4},
    {format:'photo',id:'three',views:300,comments:10},
    {format:'carousel',id:'four',reach:100,likes:44}])
  assert.equal(r.comparisons.length,2)
  const {baseline:b}=r.comparisons.find(g=>g.format==='photo')
  assert.equal(b.posts,3)
  assert.deepEqual(b.likesPerReach,{n:2,median:.1})
  assert.deepEqual(b.commentsPerReach,{n:2,median:.01})
  assert.deepEqual(b.watchDurationRatio,{n:0,median:null})
})

test('the documented synthetic example runs with the same three separate formats',()=>{
  const doc=readFileSync(new URL('../skills/instagram-learn/SKILL.md',import.meta.url),'utf8')
  const input=doc.match(/```json\n([\s\S]*?)\n```/)[1]
  const p=spawnSync(process.execPath,[script,'-'],{input,encoding:'utf8'})
  assert.equal(p.status,0,p.stderr)
  const {comparisons}=JSON.parse(p.stdout)
  assert.deepEqual(comparisons.map(g=>[g.format,g.targetHours]),[['photo',24],['carousel',168],['reel',24]])
  assert.ok(comparisons.every(g=>g.caution.startsWith('Insufficient')))
})

test('invalid offsets, dates, denominators and conflicting duplicates fail closed',()=>{
  for(const row of [{postedAt:'2026-01-06T02:30'},{postedAt:'2026-02-30T01:00Z'},
    {collectedAt:'2026-01-01T03:00Z'},{reach:-1},{shares:1.5},{durationSeconds:0},{cohort:''}]){
    run([row],'UTC',true)
  }
  run([{}],'Invalid/Zone',true)
  run([{reach:5},{reach:6}],'UTC',true)
  run([{}, {format:'carousel'}],'UTC',true)
})

test('a repeated reach window does not imply adequate share-rate evidence',()=>{
  const rows=Array.from({length:10},(_,i)=>({id:'sample-'+i,reach:80+i,
    ...(i<5?{shares:3}:{postedAt:'2026-01-06T08:30Z',collectedAt:'2026-01-07T08:30Z'})}))
  const group=run(rows).comparisons[0]
  assert.deepEqual(group.metricsWithRepeatedWindows,['reach'])
  assert.match(group.caution,/Descriptive only/)
  assert.equal(group.windows[1].sharesPerReach.n,0)
})
