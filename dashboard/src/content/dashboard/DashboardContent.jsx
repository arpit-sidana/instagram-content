import React,{useState,useEffect} from 'react';
import {DataComponent,DataTable,SectionHeader,Dropdown,Button,useDataApp} from '../../data-app-public.jsx';
import {themes,types,initialFilters,filterRows,csv,safeUrl,velocity,refreshRequest} from './research.js';
import './research.css';
const storageKey='instagram-radar-v1';
function readSaved(){try{return JSON.parse(localStorage.getItem(storageKey))||{};}catch{return {};}}
function time(s){return s?new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(s)):'Not available';}
function Link({href,children}){const url=safeUrl(href);return url?<a href={url} target="_blank" rel="noopener noreferrer">{children}</a>:<span>Not available</span>;}
function download(name,text,type){const a=document.createElement('a');const u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
export function DashboardContent(){
 const {queries,snapshot}=useDataApp();
 const all=queries.trends?.rows||[];
 const [filters,setFilters]=useState(()=>({...initialFilters,...readSaved().filters}));
 const [saved,setSaved]=useState(()=>readSaved().saved||[]);
 const [selected,setSelected]=useState(null);
 const [notice,setNotice]=useState('');
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify({filters,saved}));}catch{}},[filters,saved]);
 const rows=filterRows(all,filters,saved);
 const detail=rows.find(r=>r.id===selected)||rows[0];
 const set=(key,value)=>setFilters(f=>({...f,[key]:value}));
 const choices=(key)=>['All',...new Set(all.map(r=>r[key]).filter(Boolean))];
 async function copy(text,message='Copied'){try{await navigator.clipboard.writeText(text);setNotice(message);}catch{setNotice('Clipboard unavailable. Select and copy the text in the detail panel.');}}
 const toggle=id=>setSaved(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);
 const columns=[
 {field:'title',label:'Pattern',renderCell:(value,r)=><div className="pattern-cell"><button className="pattern-name" onClick={()=>setSelected(r.id)}>{value}</button><span>{r.themes.join(' · ')}</span><small>{r.creativeTypes.join(' · ')}</small></div>},
 {field:'status',label:'Evidence',renderCell:(v,r)=><><span className="tag">{v}</span><small className="cell-note">{r.access}</small></>},
 {field:'reportedAt',label:'Reported',renderCell:v=>v?new Date(v).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Unknown'},
 {field:'country',label:'Creator base'},
 {field:'views',label:'Views',renderCell:v=>v==null?'Unknown':v.toLocaleString()},
 {field:'observedAt',label:'Last checked',renderCell:v=>time(v)},
 {field:'mediaUrl',label:'Source links',renderCell:(v,r)=><div className="source-links"><Link href={v}>Open reel</Link><Link href={r.audioUrl}>Open audio</Link><Link href={r.sourceUrl}>Source report</Link></div>},
 {field:'handoff',label:'Edits',renderCell:(v,r)=><div className="source-links"><span>{v}</span><button className="text-button" onClick={()=>copy(r.recipe,'Edit recipe copied')}>Copy recipe</button><button className="text-button" aria-pressed={saved.includes(r.id)} onClick={()=>toggle(r.id)}>{saved.includes(r.id)?'Shortlisted':'Shortlist'}</button></div>}
 ];
 return <article className="radar-page">
 <div className="radar-overview"><div><p className="radar-summary">A working collection of creative patterns to investigate and adapt.</p><p className="radar-scope">{all.length} linked research leads · Independent Instagram metrics unavailable</p></div><div className="radar-actions"><Button onClick={()=>copy(refreshRequest,'Research refresh request copied — run it in Codex')}>Copy refresh request</Button><Button onClick={()=>download('instagram-trends.json',JSON.stringify({exportedAt:new Date().toISOString(),filters,rows},null,2),'application/json')}>Export JSON</Button><Button onClick={()=>download('instagram-trends.csv',csv(rows),'text/csv')}>Export CSV</Button></div></div>
 <div className="radar-freshness-strip"><span><strong>Source report retrieved</strong> {time(snapshot.research?.lastSuccess)}</span><span><strong>Last Instagram attempt</strong> {time(snapshot.research?.lastAttempt)}</span><span className="access-note">Partial coverage · Instagram rate limited</span></div>
 <section className="radar-filters" aria-label="Research filters">
 <Dropdown label="Theme" showLabel value={filters.theme} choices={['All',...themes]} onChange={v=>set('theme',v)}/>
 <Dropdown label="Creative type" showLabel value={filters.type} choices={['All',...types]} onChange={v=>set('type',v)}/>
 <Dropdown label="Creator base" showLabel value={filters.country} choices={[...new Set(['All','US','India','Unknown',...choices('country')])]} onChange={v=>set('country',v)}/>
 <Dropdown label="Self-described identity" showLabel value={filters.identity} choices={['All','Indian','Indian diaspora','Unknown']} onChange={v=>set('identity',v)}/>
 <Dropdown label="Content location" showLabel value={filters.location} choices={choices('location')} onChange={v=>set('location',v)}/>
 <Dropdown label="Language" showLabel value={filters.language} choices={choices('language')} onChange={v=>set('language',v)}/>
 <Dropdown label="Media" showLabel value={filters.mediaType} choices={['All','Reel','Story','Post / carousel']} onChange={v=>set('mediaType',v)}/>
 <Dropdown label="Evidence" showLabel value={filters.status} choices={choices('status')} onChange={v=>set('status',v)}/>
 <Dropdown label="Edits route" showLabel value={filters.handoff} choices={['All','Manual recipe','Verified native template','Saved-source route']} onChange={v=>set('handoff',v)}/>
 <Dropdown label="Reported within" showLabel value={filters.window} choices={['All','7','30']} choiceLabels={{All:'All dates','7':'7 days','30':'30 days'}} onChange={v=>set('window',v)}/>
 <Dropdown label="Observation freshness" showLabel value={filters.freshness} choices={['All','Fresh','Stale']} onChange={v=>set('freshness',v)}/>
 <label className="radar-search">Search<input aria-label="Search research" value={filters.search} onChange={e=>set('search',e.target.value)} placeholder="Hook, audio, creator…"/></label>
 <label className="radar-check"><input type="checkbox" checked={filters.shortlist} onChange={e=>set('shortlist',e.target.checked)}/>Shortlist only</label>
 <Button onClick={()=>setFilters({...initialFilters})}>Reset filters</Button>
 </section>
 <p className="result-count" role="status">{rows.length} of {all.length} patterns · Shortlist stored on this browser only</p>
 <DataComponent id="trend-table" queryId="trends" kind="table" title="Research table" displayRows={rows} sourceRows={rows} description="Source-report leads, not independently measured viral winners. Reported date is the article’s trend date, not the original post date. Click a pattern for its evidence and edit recipe.">
 {rows.length?<DataTable rows={rows} columns={columns} rowKey="id" searchable={false} selectedRowKey={detail?.id} onRowSelect={r=>setSelected(r.id)} rowActionLabel={r=>'Inspect '+r.title} caption="Instagram creative pattern research"/>:<div className="radar-empty"><h3>No patterns match these filters</h3><p>Unknown geography does not establish US or Indian creator coverage. Reset filters or research this segment in the next refresh.</p><Button onClick={()=>setFilters({...initialFilters})}>Show all research</Button></div>}
 </DataComponent>
 {detail&&<section className="radar-detail" aria-label="Selected pattern"><SectionHeader id="pattern-detail-heading" title={detail.title}/><div className="detail-grid"><DataComponent id="pattern-evidence" queryId="trends" kind="custom" title="Evidence and availability" sourceRows={[detail]} displayRows={[detail]} variant="card"><p>{detail.summary}</p><dl><dt>Creator / identity</dt><dd>{detail.creator} / {detail.identity}</dd><dt>Published / upload country</dt><dd>Unknown / {detail.uploadCountry}</dd><dt>Audience geography</dt><dd>{detail.audienceCountry}</dd><dt>Font / filter</dt><dd>{detail.font} / {detail.filter}</dd><dt>Audio</dt><dd>{detail.audio}</dd><dt>Growth</dt><dd>{velocity(detail.observations)==null?'Not measured — two comparable snapshots required':velocity(detail.observations).toFixed(1)+' views/hour'}</dd><dt>Rights / Edits availability</dt><dd>{detail.rights}</dd></dl><p><Link href={detail.mediaUrl}>Original post</Link> · <Link href={detail.sourceUrl}>Evidence source</Link></p><p className="cell-note">{detail.notes}</p></DataComponent><DataComponent id="pattern-recipe" queryId="trends" kind="custom" title="Copyable edit recipe" sourceRows={[detail]} displayRows={[detail]} variant="card"><span className="tag">{detail.handoff}</span><pre className="recipe-text">{detail.recipe}</pre><div className="radar-actions"><Button onClick={()=>copy(detail.recipe,'Edit recipe copied')}>Copy recipe</Button><Button onClick={()=>download(detail.id+'-edit-brief.txt',detail.recipe,'text/plain')}>Download brief</Button><Button onClick={()=>toggle(detail.id)}>{saved.includes(detail.id)?'Remove from shortlist':'Add to shortlist'}</Button></div><p className="cell-note">Open the audio in Instagram to check availability. This recipe is a manual starting point, not an Edits project import.</p></DataComponent></div></section>}
 <section className="research-coverage"><SectionHeader id="coverage-heading" title="Research coverage"/><div className="coverage-grid">{themes.map(theme=><div key={theme}><strong>{theme}</strong><span>{rows.filter(r=>r.themes.includes(theme)).length} relevant leads</span><small>{['Cars','Travel','Product management','Tech'].includes(theme)?'Adaptation potential; niche validation pending':'Source-reported pattern'}</small></div>)}</div><p className="cell-note">Themes include creative adaptation potential. All creator locations and identities are currently unknown. No Stories, native Edits templates, font trends or filter trends have been verified yet. GitHub Pages serves the published research snapshot; refreshing Instagram research requires a new research run and deployment.</p></section>
 <div className="radar-notice" aria-live="polite">{notice}</div>
 </article>;
}
