// Offline review of finished renders. The catalog supplies paths, the portable
// manifest supplies only an edition and choices keyed by stable item IDs.
import {
  constants, copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

function text(value, field, optional = false) {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || (!optional && !value.trim())) throw Error('Invalid ' + field);
  return value;
}

function entries(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid ' + field);
  return Object.entries(value);
}

function unique(list, field) {
  if (!Array.isArray(list) || !list.length) throw Error('Expected a nonempty list of ' + field + ' values');
  const keys = list.map(row => text(row?.[field], field));
  if (new Set(keys).size !== keys.length) throw Error('Duplicate ' + field);
  return new Set(keys);
}

// Both the gallery and collector use this same validation, including the
// per-item subset of available looks. Never resolve a path from a picks file.
function validatedPicks(catalog, data) {
  if (!data || data.edition !== catalog.edition || !data.picks ||
      typeof data.picks !== 'object' || Array.isArray(data.picks)) {
    throw Error('Expected a picks file for this edition.');
  }
  const items = new Map(catalog.items.map(item => [item.id, item]));
  const pairs = Object.entries(data.picks);
  for (const [id, key] of pairs) {
    if (!items.has(id) || typeof key !== 'string' || !Object.hasOwn(items.get(id).files, key)) {
      throw Error('Unknown item or unavailable look in picks.');
    }
  }
  return new Map(pairs);
}

function defaultKey(catalog, item) {
  if (Object.hasOwn(item.files, 'natural')) return 'natural';
  return catalog.looks.find(look => Object.hasOwn(item.files, look.key)).key;
}

function asset(root, value, kind) {
  const path = text(value, 'asset path');
  const parts = path.split('/');
  if (/[:\\\x00-\x1f]/.test(path) || /%(?:2e|2f|5c|00)/i.test(path) ||
      parts.some(part => !part || part === '.' || part === '..')) {
    throw Error('Expected a relative media path without traversal.');
  }
  const valid = kind === 'photo' ? /\.(?:jpe?g|webp|png|avif|gif|hei[cf])$/i : /\.(?:mp4|mov|m4v|webm)$/i;
  if (!valid.test(path)) throw Error('Unexpected ' + kind + ' extension for ' + path);
  let current = root;
  for (const part of parts) {
    current = join(current, part);
    const info = lstatSync(current);
    if (info.isSymbolicLink()) throw Error('Symlink in media path ' + path);
    if (current === join(root, ...parts) && !info.isFile()) throw Error('Expected a media file ' + path);
  }
  return path;
}

// Whitelist fields so unrelated project metadata stays outside the gallery.
function normalize(root, input) {
  const title = text(input?.title, 'title'), edition = text(input?.edition, 'edition');
  const keys = unique(input.looks, 'key');
  unique(input.items, 'id');
  const looks = input.looks.map(({key,name,family,detail}) => ({
    key, name: text(name,'look name'), family: text(family,'family',true), detail: text(detail,'detail',true),
  }));
  const items = input.items.map(({id,name,group,kind,caption,alt,files,covers={},shots=[]}) => {
    if (!['photo','video'].includes(kind)) throw Error('Unknown media kind for ' + id);
    const paths = entries(files,'files'), posters = entries(covers,'covers');
    if (!paths.length || !Array.isArray(shots)) throw Error('Invalid files or shots for ' + id);
    if (kind !== 'video' && (posters.length || shots.length)) throw Error('Only videos have covers or shots.');
    for (const [key,path] of paths) {
      if (!keys.has(key)) throw Error('Unknown look ' + key);
      asset(root,path,kind);
    }
    for (const [key,path] of posters) {
      if (!Object.hasOwn(files,key)) throw Error('No matching video for cover ' + key);
      asset(root,path,'photo');
    }
    return {
      id, name: text(name,'item name'), group: text(group,'group',true), kind,
      caption: text(caption,'caption',true), alt: text(alt,'alt',true),
      files: Object.fromEntries(paths), covers: Object.fromEntries(posters),
      shots: shots.map(({name,start}) => {
        if (!Number.isFinite(start) || start < 0) throw Error('Invalid shot start for ' + id);
        return {name:text(name,'shot name'), start};
      }),
    };
  });
  return {title,edition,looks,items};
}

/** Write a standalone Review.html beside the rendered files. Returns its path. */
export function generateReview(outDir, catalog) {
  const root = realpathSync(outDir), data = normalize(root, catalog);
  const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
  // Parse as JSON, not an object literal. No catalog value becomes markup.
  const json = JSON.stringify(JSON.stringify(data)).replaceAll('<','\\u003c');
  const js = ['"use strict";', 'const catalog=JSON.parse(' + json + ');',
    validatedPicks.toString(), defaultKey.toString(), read('review.js')].join('\n');
  const html = read('review.html').replace('/*SCRIPT*/', () => js);
  const file = join(root, 'Review.html');
  if (lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink()) throw Error('Review.html is a symlink.');
  const tmp = join(root, '.review-' + randomUUID());
  writeFileSync(tmp, html, {flag:'wx'});
  try { renameSync(tmp, file); }
  catch (err) { rmSync(tmp, {force:true}); throw err; }
  return file;
}

function inside(root, path) {
  const rel = relative(root,path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

/** Collect one render per item into a fresh folder, in catalog order. */
export function collect(outDir, catalog, picks, destDir) {
  const root = realpathSync(outDir), data = normalize(root, catalog);
  const selected = validatedPicks(data, picks);
  const dest = resolve(destDir);
  // Refuse an existing destination, including an empty directory or broken link.
  if (lstatSync(dest,{throwIfNoEntry:false})) throw Error('Destination already exists.');
  let parent = dirname(dest);
  while (!lstatSync(parent,{throwIfNoEntry:false})) parent = dirname(parent);
  if (inside(resolve(outDir),dest) && !inside(root,realpathSync(parent))) {
    throw Error('Destination symlink escapes the export directory.');
  }
  mkdirSync(dirname(dest), {recursive:true});
  mkdirSync(dest);
  try {
    mkdirSync(join(dest,'Media'));
    const files = data.items.map((item,i) => {
      const {id,name,group,kind,caption,alt,shots} = item;
      const key = selected.get(id) ?? defaultKey(data,item);
      const number = String(i+1).padStart(Math.max(2,String(data.items.length).length),'0');
      function copy(folder, path) {
        const file = folder + '/' + number + extname(path).toLowerCase();
        copyFileSync(join(root,path),join(dest,file),constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
        return file;
      }
      const file = copy('Media',item.files[key]);
      let cover;
      if (Object.hasOwn(item.covers,key)) {
        mkdirSync(join(dest,'Covers'),{recursive:true});
        cover = copy('Covers',item.covers[key]);
      }
      return {id,name,group,kind,key,file,cover,caption,alt,shots};
    });
    const write = (file, value) => writeFileSync(join(dest,file),value+'\n',{flag:'wx'});
    const dump = value => JSON.stringify(value,null,2);
    write('Picks.json', dump({edition:data.edition,picks:Object.fromEntries(selected)}));
    write('Index.json', dump({title:data.title,edition:data.edition,items:files}));
    for (const [file,field] of [['Captions.txt','caption'],['Alt text.txt','alt']]) {
      write(file,files.map(row => [row.file,row.group,row.name].filter(Boolean).join('   ·   ')+'\n'+row[field]).join('\n\n'));
    }
  } catch (err) {
    rmSync(dest,{recursive:true,force:true});
    throw err;
  }
  return destDir;
}

export { normalize as normalizeCatalog };
