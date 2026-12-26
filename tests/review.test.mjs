// node --test tests/review.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,existsSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import vm from 'node:vm';
import {generateReview,collect} from '../skills/instagram-edit/engine/review.mjs';

function fixture(t) {
  const area = mkdtempSync(join(tmpdir(),'review-test-'));
  t.after(()=>rmSync(area,{recursive:true,force:true}));
  const out = join(area,'renders'), dest = join(area,'chosen');
  const catalog = {
    title:'Studio </script><b>proof</b>',edition:'draft-b',
    looks:[
      {key:'natural',name:'Natural',family:'Base',detail:'Original light'},
      {key:'satin',name:'Satin',family:'Soft',detail:'Pale highlights'},
      {key:'ink',name:'Ink',family:'Cool',detail:'Deep shadows'},
    ],
    items:[
      {id:'leaf',group:'Studies',kind:'photo',name:'Leaf',alt:'A folded leaf',caption:'Small folds.',
        files:{natural:'base/a leaf.jpg',satin:'soft/leaf #1.jpg'}},
      {id:'loop',group:'Films',kind:'video',name:'Paper loop',alt:'Rotating paper',caption:'One turn.',
        files:{natural:'base/loop.mp4',satin:'soft/loop.mp4',ink:'cool/loop.mp4'},
        covers:{natural:'base/loop.jpg',ink:'cool/loop.jpg'},
        shots:[{name:'Start',start:0},{name:'Turn',start:2.25}]},
      {id:'fold',group:'Studies',kind:'photo',name:'Fold',alt:'Side view',caption:'A second angle.',
        files:{ink:'cool/fold.png'}},
    ],
  };
  for(const row of catalog.items) for(const file of Object.values({...row.files}).concat(Object.values(row.covers||{}))) {
    mkdirSync(dirname(join(out,file)),{recursive:true});
    writeFileSync(join(out,file),file);
  }
  return {out,dest,catalog,area};
}
const selection = {edition:'draft-b',picks:{leaf:'satin',loop:'ink'}};
const read = path=>readFileSync(path,'utf8');

test('collect uses catalog order, selected covers, defaults and portable metadata without overwriting',t=>{
  const {out,dest,catalog,area}=fixture(t);
  assert.equal(collect(out,catalog,selection,dest),dest);
  assert.equal(read(join(dest,'Media/01.jpg')),'soft/leaf #1.jpg');
  assert.equal(read(join(dest,'Media/02.mp4')),'cool/loop.mp4');
  assert.equal(read(join(dest,'Covers/02.jpg')),'cool/loop.jpg');
  assert.equal(read(join(dest,'Media/03.png')),'cool/fold.png');
  assert.match(read(join(dest,'Captions.txt')),/One turn\./);
  assert.match(read(join(dest,'Alt text.txt')),/A folded leaf/);
  assert.deepEqual(JSON.parse(read(join(dest,'Picks.json'))),selection);
  const index=JSON.parse(read(join(dest,'Index.json')));
  assert.equal(index.items[2].key,'ink');
  assert.deepEqual(index.items[1].shots,catalog.items[1].shots);
  assert.throws(()=>collect(out,catalog,selection,dest),/exists/);
  assert.equal(read(join(dest,'Media/02.mp4')),'cool/loop.mp4');
  const another=join(area,'another');
  collect(out,catalog,{edition:catalog.edition,picks:{loop:'satin'}},another);
  assert.equal(read(join(another,'Media/01.jpg')),'base/a leaf.jpg');
  assert.equal(existsSync(join(another,'Covers')),false);
});
test('reject invalid manifests and per-item look mismatches before writing',t=>{
  const {out,dest,catalog}=fixture(t);
  for(const manifest of [null,{}, {edition:'old',picks:{}},...[[],null,{missing:'ink'},{leaf:'ink'},
    {loop:5},{fold:'natural'},{loop:'../other'},JSON.parse('{"__proto__":"ink"}')].map(picks=>({edition:catalog.edition,picks}))]) {
    assert.throws(()=>collect(out,catalog,manifest,dest));
    assert.equal(existsSync(dest),false);
  }
  const duplicate=structuredClone(catalog);duplicate.items[1].id='leaf';
  assert.throws(()=>generateReview(out,duplicate),/Duplicate/);
  catalog.items[1].shots[0].start=-1;
  assert.throws(()=>generateReview(out,catalog),/shot/);
});
test('paths stay local, including posters, unselected variants and symlinks',t=>{
  const {out,dest,catalog,area}=fixture(t);
  const outside=join(area,'outside.jpg');writeFileSync(outside,'unchanged');
  symlinkSync(outside,join(out,'linked.jpg'));
  symlinkSync(area,join(out,'jump'),'dir');
  for(const path of ['../outside.jpg','sub/../../outside.jpg','..\\outside.jpg','/root.jpg','C:/root.jpg',
    '%2e%2e/outside.jpg','linked.jpg','jump/outside.jpg','//external/image.jpg']) {
    const broken=structuredClone(catalog);broken.items[1].covers.natural=path;
    assert.throws(()=>generateReview(out,broken));
    assert.throws(()=>collect(out,broken,selection,dest));
    assert.equal(existsSync(dest),false);
  }
  assert.throws(()=>collect(out,catalog,selection,join(out,'jump','chosen')),/symlink/i);
  symlinkSync(outside,join(out,'Review.html'));
  assert.throws(()=>generateReview(out,catalog),/symlink/i);
  assert.equal(read(outside),'unchanged');
});

// Exercise the generated HTML's actual script. Metadata is deliberately
// deferred, as it is when a new video takes time to load in a browser.
function open(html,{store=new Map(),blocked=false}={}) {
  const elements={},downloads=[],pending=[],blobs=new Map();
  class Node {
    constructor(tag) {
      this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.events={};
      this.open=false;this.paused=true;this.currentTime=0;this.duration=6;this.readyState=0;
      if(tag==='video')pending.push(this);
    }
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(...nodes){this.children=nodes}
    setAttribute(k,v){this[k]=v}
    removeAttribute(k){delete this[k]}
    addEventListener(k,fn){this.events[k]=fn}
    play(){this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
    showModal(){this.open=true}
    close(){this.open=false;this.events.close()}
    remove(){}
    click(){
      if(this.download){downloads.push(blobs.get(this.href));return}
      if(this.tagName==='INPUT'){this.clicked=true;return}
      return this.onclick();
    }
  }
  for(const [,tag,id] of html.matchAll(/<([a-z0-9]+)\b[^>]*?\sid="([^"]+)"/g))elements[id]=new Node(tag);
  const $=id=>elements[id];
  const document=Object.assign(new Node('document'),{body:new Node('body'),getElementById:$,createElement:tag=>new Node(tag)});
  const localStorage={
    getItem(k){if(blocked)throw Error('blocked');return store.get(k)},
    setItem(k,v){if(blocked)throw Error('blocked');store.set(k,v)}
  };
  const sections=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(sections.length,1);
  vm.runInNewContext(sections[0][1],{document,localStorage,Blob,setTimeout:fn=>fn(),
    URL:{createObjectURL(blob){blobs.set('blob:test',blob);return 'blob:test'},revokeObjectURL:id=>blobs.delete(id)}},
    {timeout:2000});
  const flush=()=>{for(const node of pending.splice(0)){node.readyState=1;node.events.loadedmetadata()}};
  const upload=async text=>{$('import').files=[new Blob([text])];await $('import').onchange()};
  const key=key=>document.events.keydown({key,target:document.body,preventDefault(){}});
  return {$,flush,key,upload,store,player:()=>$('stage').children[0],download:async()=>{
    $('export').click();return JSON.parse(await downloads.at(-1).text());
  }};
}

test('embedded offline gallery previews, compares and saves each item independently',async t=>{
  const {out,catalog,dest}=fixture(t);
  const html=read(generateReview(out,catalog));
  assert.ok(!html.includes('</script><b>proof'));
  assert.ok(!html.includes(out));
  assert.ok(!/(?:href|src)=["']https?:/i.test(html));
  const {$,player,key,store,download,flush}=open(html);
  assert.equal($('title').textContent,catalog.title);
  assert.equal($('caption').textContent,'Small folds.');
  assert.equal(player().src,'base/a%20leaf.jpg');
  assert.equal($('choices').children.length,2);
  key('2');assert.equal(player().src,'soft/leaf%20%231.jpg');
  assert.deepEqual((await download()).picks,{});
  $('keep').click();$('toggle').click();assert.equal(player().src,'base/a%20leaf.jpg');
  $('next').click();flush();
  const first=player();first.currentTime=3.75;first.muted=true;await first.play();
  key('2');assert.equal($('cover').hidden,true);
  key('3');flush();assert.equal(player().currentTime,3.75);
  assert.ok(!player().paused&&player().muted&&first.paused);
  assert.equal(player().poster,'cool/loop.jpg');assert.equal($('cover').href,player().poster);
  $('keep').click();$('shots').children[1].click();assert.equal(player().currentTime,2.25);assert.ok(player().paused);
  $('compare').click();flush();assert.ok($('dialog').open);
  assert.equal($('sheet').children.length,3);
  for(const btn of $('sheet').children) {
    const video=btn.children[0];
    assert.equal(video.currentTime,2.25);assert.ok(video.muted&&video.paused);
  }
  $('sheet').children[0].click();flush();assert.equal(player().currentTime,2.25);
  assert.equal(player().src,'base/loop.mp4');
  key('ArrowRight');assert.equal(player().src,'cool/fold.png');assert.equal($('compare').hidden,true);
  $('next').click();assert.equal(player().src,'soft/leaf%20%231.jpg');
  const manifest=await download();assert.deepEqual(manifest,selection);
  collect(out,catalog,manifest,dest);
  assert.equal(read(join(dest,'Covers/02.jpg')),'cool/loop.jpg');
  const again=open(html,{store});assert.equal(again.player().src,player().src);
  again.$('keep').click();assert.deepEqual((await again.download()).picks,{loop:'ink'});
  again.$('prev').click();assert.equal(again.player().src,'cool/fold.png');
});
test('failed storage, invalid restore and outstanding video events keep choices intact',async t=>{
  const {out,catalog}=fixture(t);
  const html=read(generateReview(out,catalog));
  const {$,upload,download,player,flush,store,key}=open(html,{blocked:true});
  $('restore').click();assert.equal($('import').clicked,true);
  await upload(JSON.stringify(selection));assert.equal(player().src,'soft/leaf%20%231.jpg');
  assert.match($('saved').textContent,/tab only/i);assert.equal(store.size,0);
  for(const invalid of ['{','{"edition":"other","picks":{}}','{"edition":"draft-b","picks":{"leaf":"ink"}}']) {
    await upload(invalid);assert.match($('notice').textContent,/unchanged/);assert.deepEqual(await download(),selection);
  }
  $('items').value='1';$('items').onchange();
  $('shots').children[1].click();flush();assert.equal(player().currentTime,2.25);
  await player().play();key('1');$('compare').click();flush();assert.equal(player().paused,true);
  $('close').click();await player().play();key('3');const stale=player();
  $('next').click();flush();assert.equal(stale.paused,true);assert.equal(player().tagName,'IMG');
});
