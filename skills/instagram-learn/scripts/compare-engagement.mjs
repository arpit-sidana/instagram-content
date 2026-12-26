#!/usr/bin/env node
// node compare-engagement.mjs observations.json   (or - for standard input)
// {timezone, observations:[{account,id,cohort,format,distribution?,postedAt,collectedAt,...metrics}]}
// Use an audience IANA timezone, ISO timestamps with offsets, and a comparable
// cohort for topic, duration and audience size. All metric fields are optional.
import {readFileSync} from 'node:fs'

const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
const ages = [{hours:24,tolerance:2},{hours:168,tolerance:12}]
const actions = ['shares','sends','saves','likes','comments']
const counts = ['reach','views',...actions]
const metrics = [...counts,'durationSeconds','averageWatchSeconds']
const rates = [...actions.map(field=>field+'PerReach'),'watchDurationRatio']
const fields = ['ageHours',...metrics,...rates]
const check = (ok,message) => { if (!ok) throw Error(message) }
const label = value => typeof value==='string' && value.trim().length>0
function instant(value) {
  const pattern = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/
  check(typeof value==='string' && pattern.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value.slice(0,10)).toISOString().startsWith(value.slice(0,10)), 'Expected a valid ISO timestamp with an offset or Z')
  return Date.parse(value)
}
function summary(rows) {
  const result = {posts:rows.length}
  for (const field of fields) {
    const a = rows.map(r=>r[field]).filter(Number.isFinite).sort((x,y)=>x-y)
    const n = a.length
    result[field] = {n,median:n ? (a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2 : null}
  }
  return result
}
function compare({timezone,observations}) {
  check(label(timezone) && !/^[+-]/.test(timezone),'Specify the audience IANA timezone')
  const clock = new Intl.DateTimeFormat('en-US',{timeZone:timezone,weekday:'short',hour:'2-digit',hourCycle:'h23'})
  check(Array.isArray(observations),'Expected an observations array')
  const posts = new Map(), selected = new Map(), groups = new Map()
  let outside = 0
  for (const [i,row] of observations.entries()) {
    const {account,id,cohort,format,distribution='unknown'} = row ?? {}
    check([account,id,cohort,distribution].every(label) && ['photo','reel','carousel'].includes(format),
      'Row '+(i+1)+' needs account, post id, cohort, format (photo, reel or carousel) and a valid distribution')
    const posted = instant(row.postedAt), collected = instant(row.collectedAt)
    const ageHours = (collected-posted)/3600000
    check(ageHours>=0,'Collection precedes publication on row '+(i+1))
    const key = JSON.stringify([account,id])
    const info = {account,format,cohort,distribution}
    const identity = JSON.stringify([posted,info])
    check(!posts.has(key) || posts.get(key)===identity,'Conflicting post metadata on row '+(i+1))
    posts.set(key,identity)
    const values = {ageHours}
    for (const field of metrics) {
      const x = row[field]
      if (x==null) continue
      check(Number.isFinite(x) && x>=0 && (!counts.includes(field)||Number.isSafeInteger(x)) &&
        (field!=='durationSeconds'||x>0),'Invalid '+field+' on row '+(i+1))
      values[field] = x
    }
    const target = ages.find(a=>Math.abs(ageHours-a.hours)<=a.tolerance)
    if (!target) { outside++; continue }
    const slot = JSON.stringify([key,target.hours]), prev = selected.get(slot)
    const distance = Math.abs(collected-(posted+target.hours*3600000))
    // Never sum cumulative snapshots. Coalesce only complementary values at
    // the exact same instant, otherwise take the closest capture, earlier on ties.
    if (prev && collected===prev.collected) {
      for (const [field,value] of Object.entries(values)) {
        check(prev.values[field]==null || prev.values[field]===value,'Conflicting duplicate '+field+' on row '+(i+1))
        prev.values[field]=value
      }
    } else if (!prev || distance<prev.distance || (distance===prev.distance && collected<prev.collected)) {
      selected.set(slot,{info:{...info,targetHours:target.hours},posted,collected,distance,values})
    }
  }
  for (const {info,posted,values} of selected.values()) {
    const key = JSON.stringify(info)
    if (!groups.has(key)) groups.set(key,{info,rows:[],slots:new Map()})
    const group = groups.get(key)
    const parts = Object.fromEntries(clock.formatToParts(posted).map(p=>[p.type,p.value]))
    const slot = days.indexOf(parts.weekday)*24 + 3*Math.floor(Number(parts.hour)/3)
    for (const field of actions) {
      if (values.reach>0 && values[field]!=null) values[field+'PerReach']=values[field]/values.reach
    }
    if (info.format==='reel' && values.durationSeconds>0 && values.averageWatchSeconds!=null)
      values.watchDurationRatio=values.averageWatchSeconds/values.durationSeconds
    group.rows.push(values)
    if (!group.slots.has(slot)) group.slots.set(slot,[])
    group.slots.get(slot).push(values)
  }
  const hour = n=>String(n).padStart(2,'0')+':00'
  const comparisons = [...groups.values()].map(({info,rows,slots})=>{
    const windows = [...slots].sort(([a],[b])=>a-b).map(([slot,posts])=>({
      weekday:days[Math.floor(slot/24)],start:hour(slot%24),endExclusive:hour(slot%24+3),
      ...summary(posts),smallSample:posts.length<5,
    }))
    const repeated = windows.filter(w=>!w.smallSample)
    const supported = fields.filter(f=>f!=='ageHours' && repeated.filter(w=>w[f].n>=5).length>=2)
    return {...info,baseline:summary(rows),windows,metricsWithRepeatedWindows:supported,
      caution:supported.length ? 'Descriptive only. Check each metric’s n before comparing.' :
        'Insufficient comparable observations. No metric has five posts in each of two windows.'}
  })
  return {timezone,ageWindows:ages,observations:observations.length,uniquePosts:posts.size,
    outsideAgeWindows:outside,duplicateSnapshots:observations.length-outside-selected.size,
    retainedSnapshots:selected.size,comparisons,notes:[
      'Use one snapshot per account, post and age window. Nearest capture wins, with earlier captures preferred on ties.',
      'Each median uses available per-post values. Missing metrics remain unknown. Rates divide by positive reach, never views.',
      'Shares and sends are separate measures. Average watch seconds divided by duration does not establish completion.',
      'Five is a small-sample warning threshold only. Posting time alone cannot explain outcomes. No best time is inferred.',
      ...(comparisons.length?[]:['Insufficient data. No eligible snapshots.']),
    ]}
}

try {
  const args=process.argv.slice(2)
  check(args.length===1,'Usage: node compare-engagement.mjs INPUT.json (or - for stdin)')
  const data=JSON.parse(readFileSync(args[0]==='-'?0:args[0],'utf8').replace(/^\uFEFF/,''))
  console.log(JSON.stringify(compare(data),null,2))
} catch (error) {
  console.error(error.message)
  process.exitCode=1
}
