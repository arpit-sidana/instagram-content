// Embedded by review.mjs after the validated catalog and shared picks helpers.
const {items, looks, title, edition} = catalog;
const $ = id => document.getElementById(id);
const url = path => path.split('/').map(encodeURIComponent).join('/');
const press = (element, value) => element.setAttribute('aria-pressed', String(value));
const store = 'review:' + JSON.stringify([title,edition]);
const dialog = $('dialog');
const item = () => items[index];
const selected = row => picks.get(row.id) ?? defaultKey(catalog,row);
const manifest = () => JSON.stringify({edition,picks:Object.fromEntries(picks)},null,2);
const cover = (row,k) => Object.hasOwn(row.covers,k) ? row.covers[k] : undefined;
const pad = n => String(n).padStart(2,'0');
let index = 0, options = [], key, alternative, player, shot = -1;
let picks = new Map(), persistent = true;

function make(tag, label) {
  const node = document.createElement(tag);
  if (label !== undefined) node.textContent = label;
  return node;
}
function note(text) {
  $('notice').hidden = !text;
  $('notice').textContent = text;
}
function save() {
  try {
    localStorage.setItem(store,manifest());
    persistent = localStorage.getItem(store) === manifest();
  } catch { persistent = false; }
}
try {
  const data = localStorage.getItem(store);
  if (data) picks = validatedPicks(catalog, JSON.parse(data));
} catch { persistent = false; }

function photo(path, alt) {
  const img = make('img');
  img.alt = alt;
  img.src = url(path);
  return img;
}
function update() {
  const row = item(), kept = picks.get(row.id), look = options.find(l => l.key === key);
  $('count').textContent = picks.size + ' of ' + items.length + ' kept';
  $('items').value = String(index);
  for (const [i, node] of Array.from($('items').children).entries()) {
    const entry = items[i];
    node.textContent = pad(i+1) + '   ' + entry.name + (picks.has(entry.id) ? '   ✓' : '');
  }
  for (const [i, button] of Array.from($('choices').children).entries()) {
    press(button,options[i].key === key);
    button.dataset.kept = String(options[i].key === kept);
  }
  for (const [i, button] of Array.from($('shots').children).entries()) press(button,i === shot);
  $('current').textContent = (index+1) + ' / ' + items.length + '   ·   ' + look.name;
  $('look').textContent = look.name;
  $('family').textContent = look.family;
  $('description').textContent = look.detail;
  $('keep').textContent = kept === key ? '✓ Kept · Undo' : 'Keep this look';
  $('toggle').hidden = $('compare').hidden = options.length < 2;
  const other = key === defaultKey(catalog,row) ? alternative : defaultKey(catalog,row);
  $('toggle').textContent = other ? 'View ' + options.find(l => l.key === other).name : '';
  $('toggle').onclick = () => preview(other);
  $('saved').textContent = (kept ? 'Kept for this item · ' + options.find(l=>l.key===kept).name :
    'Preview only. Keep a look to add it to your picks.') +
    (persistent ? '' : ' This tab only. Export picks before closing.');
  $('open').href = url(row.files[key]);
  const poster = cover(row,key);
  $('cover').hidden = !poster;
  if (poster) $('cover').href = url(poster);
  else $('cover').removeAttribute('href');
}

// Keep the requested time and playback intent even between rapid switches
// when the next source has not loaded metadata yet.
function playback() {
  if (player?.tagName !== 'VIDEO') return {time:0, play:false, muted:false};
  const ready = player.readyState >= 1;
  return {
    time: ready ? player.currentTime : player.pendingTime,
    play: ready ? !player.paused && !player.ended : player.pendingPlay,
    muted: player.muted,
  };
}
function stop() {
  if (player?.tagName === 'VIDEO') {
    player.pendingPlay = false;
    player.pause();
  }
}
function seek(video, time) {
  video.pendingTime = time;
  if (video.readyState >= 1 && Number.isFinite(video.duration))
    video.currentTime = Math.min(time,Math.max(0,video.duration-.001));
}
function videoFor(k, state, mini) {
  const row = item(), video = make('video');
  video.preload = mini ? 'auto' : 'metadata';
  video.controls = !mini;
  video.playsInline = true;
  video.muted = mini || state.muted;
  video.setAttribute('aria-label', row.alt || row.name);
  const poster = cover(row,k);
  if (poster) video.poster = url(poster);
  video.pendingTime = state.time;
  video.pendingPlay = !mini && state.play;
  video.addEventListener('loadedmetadata', () => {
    if (!mini && player !== video) return;
    seek(video,video.pendingTime);
    if (video.pendingPlay && !dialog.open) video.play().catch(() => {});
    video.pendingPlay = false;
  }, {once:true});
  video.src = url(row.files[k]);
  return video;
}
function preview(k, initial=false) {
  if (!Object.hasOwn(item().files,k)) return;
  const state = initial ? {time:0,play:false,muted:false} : playback();
  stop();
  key = k;
  if (k !== defaultKey(catalog,item())) alternative = k;
  const row = item();
  player = row.kind === 'video' ? videoFor(k,state,false) : photo(row.files[k],row.alt);
  player.onerror = event => {
    if (event.target === player) note('Unable to open this render. Check that the media folder is beside this gallery.');
  };
  $('stage').replaceChildren(player);
  update();
}
function show(i) {
  index = (i + items.length) % items.length;
  const row = item();
  shot = -1;
  $('name').textContent = row.name;
  $('group').textContent = [row.group,row.kind].filter(Boolean).join(' · ');
  $('caption').textContent = row.caption;
  $('alt').textContent = row.alt;
  options = looks.filter(l => Object.hasOwn(row.files,l.key));
  alternative = options.find(l => l.key !== defaultKey(catalog,row))?.key;
  $('choices').replaceChildren();
  for (const [j,look] of options.entries()) {
    const button = make('button'), tile = make('span');
    button.className = 'look';
    tile.className = 'tile';
    const image = row.kind === 'photo' ? row.files[look.key] : cover(row,look.key);
    if (image) tile.append(photo(image,''));
    else tile.textContent = pad(j+1);
    button.title = (j+1) + ' · ' + look.detail;
    button.append(tile, make('span',look.name));
    button.onclick = () => preview(look.key);
    $('choices').append(button);
  }
  $('timeline').hidden = !row.shots.length;
  $('shots').replaceChildren();
  for (const [j,entry] of row.shots.entries()) {
    const button = make('button', entry.start.toFixed(2) + ' s   ·   ' + entry.name);
    button.onclick = () => {
      stop();
      seek(player,entry.start);
      shot = j;
      update();
    };
    $('shots').append(button);
  }
  preview(selected(row),true);
}

$('compare').onclick = () => {
  stop();
  const state = playback(), movie = item().kind === 'video';
  $('compareTitle').textContent = item().name;
  $('compareNote').textContent = (movie ? 'Paused at ' + state.time.toFixed(2) + ' s. ' : '') +
    'Choose a preview. Your saved pick stays the same.';
  $('sheet').replaceChildren();
  for (const look of options) {
    const button = make('button');
    press(button,key === look.key);
    const sample = movie ? videoFor(look.key,state,true) : photo(item().files[look.key],item().alt);
    button.append(sample,make('span',look.name + (picks.get(item().id) === look.key ? ' ✓' : '')));
    button.onclick = () => { dialog.close(); preview(look.key); };
    $('sheet').append(button);
  }
  dialog.showModal();
};
$('close').onclick = () => dialog.close();
dialog.addEventListener('close', () => { if (!dialog.open) $('sheet').replaceChildren(); });

$('keep').onclick = () => {
  const id = item().id;
  if (picks.get(id) === key) picks.delete(id);
  else picks.set(id,key);
  save();
  update();
  note('');
};
$('export').onclick = () => {
  const link = make('a');
  const href = URL.createObjectURL(new Blob([manifest()], {type:'application/json'}));
  link.download = 'Picks.json';
  link.href = href;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 15000);
  note('Keep Picks.json with this edition to restore your choices.');
};
$('restore').onclick = () => $('import').click();
$('import').onchange = async () => {
  const file = $('import').files[0];
  if (!file) return;
  try {
    const data = JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    picks = validatedPicks(catalog,data);
  } catch {
    note('Choose a valid picks file for this edition. Your existing choices are unchanged.');
    return;
  } finally {
    $('import').value = '';
  }
  save();
  show(index);
  note('Restored ' + picks.size + ' picks.');
};

$('prev').onclick = () => show(index-1);
$('next').onclick = () => show(index+1);
$('items').onchange = () => show(Number($('items').value));
document.addEventListener('keydown',event => {
  if (dialog.open || event.metaKey || event.ctrlKey || event.altKey ||
      ['VIDEO','INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    show(index + (event.key === 'ArrowRight' ? 1 : -1));
  }
  if (/^[1-9]$/.test(event.key) && options[Number(event.key)-1])
    preview(options[Number(event.key)-1].key);
});
document.title = $('title').textContent = title;
$('edition').textContent = 'Private review · ' + edition;
$('prev').disabled = $('next').disabled = items.length < 2;
for (let i=0; i<items.length; i++) {
  const option = make('option');
  option.value = String(i);
  $('items').append(option);
}
show(0);
