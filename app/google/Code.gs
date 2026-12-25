/**
 * Last Trees of Maldives: the part that runs on Google.
 *
 *   phone  ->  doPost  ->  Submissions tab + private Drive folder
 *   you    ->  dashboard (Admin.html)  ->  Trees tab  ->  one commit to GitHub  ->  the app
 *
 * Nothing a stranger sends reaches the app until you approve it. Email addresses never leave the Sheet.
 * How to set it up is in README.md, next to this file.
 */

var REPO = 'Kenaa/Trees-of-Maldives';
var DATA = 'data/trees.json';

var TABS = {
  Submissions: ['id', 'received', 'state', 'result', 'kind', 'treeId', 'status', 'date', 'reason', 'place', 'ward', 'island',
    'lat', 'lng', 'species', 'speciesText', 'notes', 'privateLand', 'name', 'email', 'people', 'consent', 'photos', 'lang', 'osm', 'written'],
  Trees: ['id', 'hidden', 'status', 'verified', 'species', 'calledLocally', 'nameEn', 'nameDv', 'placeEn', 'placeDv', 'ward', 'island',
    'lat', 'lng', 'privateLand', 'girthCm', 'heightM', 'ageYears', 'notesEn', 'notesDv', 'photos', 'history', 'recorded', 'credit', 'sources', 'osm'],
  Log: ['when', 'who', 'what']
};

var STATUSES = ['standing', 'lost', 'cutback', 'threatened', 'relocated'];
var REASONS = ['unknown', 'road-widening', 'construction', 'maintenance', 'powerlines', 'storm', 'disease', 'safety', 'relocated'];
var WARDS = ['henveiru', 'galolhu', 'maafannu', 'machchangolhi', 'villimale', 'hulhumale'];

var MAX_PHOTOS = 5;
var MAX_FULL = 4 * 1024 * 1024;
var MAX_THUMB = 600 * 1024;
var PER_HOUR = 120;
var MAX_PENDING = 500;

/* ---------- what the phone talks to ---------- */

function doPost(e) {
  try {
    return json_(receive_(JSON.parse((e && e.postData && e.postData.contents) || '{}')));
  } catch (err) {
    // The phone keeps the record and tries again later.
    console.error(err);
    return json_({ ok: false, retry: true, error: 'try-again' });
  }
}

function doGet() {
  if (!isAdmin_()) return json_({ ok: true, service: 'last-trees-of-maldives' });
  return HtmlService.createHtmlOutputFromFile('Admin')
    .setTitle('Last Trees: to review')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function receive_(body) {
  // People never see this field, so whatever fills it in is a program. It gets an ordinary answer.
  if (body.website) return { ok: true };
  var record = clean_(body);
  if (record.error) return { ok: false, error: record.error };
  if (find_('Submissions', record.id)) return { ok: true };

  var cache = CacheService.getScriptCache();
  var hour = 'n' + Math.floor(Date.now() / 3600000);
  var sofar = Number(cache.get(hour) || 0);
  if (sofar >= PER_HOUR || pending_() >= MAX_PENDING) return { ok: false, retry: true, error: 'busy' };

  var photos = readPhotos_(body.photos);
  if (photos === null) return { ok: false, error: 'photoType' };
  if (photos.length && !record.people) return { ok: false, error: 'people' };

  var saved = [];
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    // The same record can arrive twice when the first answer was lost on the way.
    if (find_('Submissions', record.id)) return { ok: true };
    photos.forEach(function (photo, i) {
      saved.push({ full: savePhoto_(photo.full, record.id + '-' + (i + 1)), small: savePhoto_(photo.thumb, record.id + '-' + (i + 1) + '-s') });
    });
    record.photos = JSON.stringify(saved);
    record.received = now_();
    record.state = 'new';
    append_('Submissions', record);
    SpreadsheetApp.flush();
  } catch (err) {
    saved.forEach(function (p) { trash_(p.full); trash_(p.small); });
    throw err;
  } finally {
    lock.releaseLock();
  }
  cache.put(hour, String(sofar + 1), 3700);
  tell_();
  return { ok: true };
}

/** Keeps only the fields it knows, at a sensible length. Everything else in the message is dropped. */
function clean_(body) {
  var text = function (key, max) {
    return typeof body[key] === 'string' ? body[key].replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max) : '';
  };
  var one = function (key, list) { return list.indexOf(body[key]) >= 0 ? body[key] : ''; };
  var number = function (key, limit) {
    var n = body[key];
    return typeof n === 'number' && isFinite(n) && Math.abs(n) <= limit ? String(Math.round(n * 1e6) / 1e6) : '';
  };
  var record = {
    id: text('id', 40),
    kind: body.kind === 'change' ? 'change' : 'new',
    treeId: /^[A-Z]{3}-\d{4,6}$/.test(body.treeId) ? body.treeId : '',
    status: one('status', STATUSES),
    date: validDate_(body.date) ? body.date : '',
    reason: one('reason', REASONS),
    place: text('place', 200),
    ward: one('ward', WARDS),
    island: text('island', 80),
    lat: number('lat', 90),
    lng: number('lng', 180),
    species: /^[a-z0-9-]{1,60}$/.test(body.species || '') ? body.species : '',
    speciesText: text('speciesText', 200),
    notes: text('notes', 3000),
    privateLand: body.privateLand === true ? 'yes' : '',
    name: text('name', 80),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email || '') ? text('email', 120) : '',
    people: body.people === true ? 'yes' : '',
    consent: body.consent === true ? 'yes' : '',
    lang: body.lang === 'dv' ? 'dv' : 'en',
    osm: /^[nwr]\d{1,15}$/.test(body.osm || '') ? body.osm : '',
    written: text('written', 30)
  };
  if (!/^[0-9a-f-]{36}$/i.test(record.id) || !record.status) record.error = 'broken';
  else if (!record.consent) record.error = 'consent';
  else if (record.kind === 'change' && !record.treeId) record.error = 'broken';
  else if (record.kind === 'new' && !(record.lat && record.lng) && !record.place) record.error = 'where';
  if (!record.lat || !record.lng) record.lat = record.lng = '';
  return record;
}

function validDate_(date) {
  var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date || '');
  return Boolean(m) && (!m[2] || (m[2] >= '01' && m[2] <= '12')) && (!m[3] || (m[3] >= '01' && m[3] <= '31'));
}

/** Returns the photographs as bytes, or null if any of them is not a JPEG of a sensible size. */
function readPhotos_(list) {
  if (!list) return [];
  if (!Array.isArray(list) || list.length > MAX_PHOTOS) return null;
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var full = jpeg_(list[i] && list[i].full, MAX_FULL);
    var thumb = jpeg_(list[i] && list[i].thumb, MAX_THUMB);
    if (!full || !thumb) return null;
    out.push({ full: full, thumb: thumb });
  }
  return out;
}

function jpeg_(base64, max) {
  if (typeof base64 !== 'string' || base64.length > max * 1.4) return null;
  try {
    return stripJpeg_(Utilities.base64Decode(base64));
  } catch (err) {
    return null;
  }
}

/**
 * Cuts out the hidden parts of a JPEG, where phones write the place and the camera, and anything added after
 * the picture. The picture itself is not touched. Returns null for anything that is not a whole JPEG.
 */
function stripJpeg_(bytes) {
  var at = function (i) { return bytes[i] & 255; };
  if (bytes.length < 4 || at(0) !== 0xff || at(1) !== 0xd8) return null;
  var out = bytes.slice(0, 2);
  var i = 2;
  while (i + 4 <= bytes.length) {
    if (at(i) !== 0xff) return null;
    var marker = at(i + 1);
    var end = i + 2 + at(i + 2) * 256 + at(i + 3);
    // E1 and up are notes left by programs. E2 is kept when it holds the colours, and EE says how they are stored.
    var colours = marker === 0xe2 && at(i + 4) === 0x49 && at(i + 5) === 0x43 && at(i + 6) === 0x43;
    var note = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee && !colours) || marker === 0xfe;
    if (!note) out = out.concat(bytes.slice(i, end));
    i = end;
    if (marker !== 0xda) continue;
    // the picture: runs until a marker that is not a filler (00) or a restart (D0 to D7)
    var start = i;
    while (i + 1 < bytes.length && !(at(i) === 0xff && at(i + 1) !== 0 && at(i + 1) !== 0xff && !(at(i + 1) >= 0xd0 && at(i + 1) <= 0xd7))) i++;
    out = out.concat(bytes.slice(start, i));
    if (i + 1 >= bytes.length) return null;
    if (at(i + 1) === 0xd9) return out.concat(bytes.slice(i, i + 2));
  }
  return null;
}

function savePhoto_(bytes, name) {
  return folder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', name + '.jpg')).getId();
}
function trash_(id) {
  try { if (id) DriveApp.getFileById(id).setTrashed(true); } catch (err) { console.warn(err); }
}

/** At most one email every half hour, and never anything a stranger wrote. */
function tell_() {
  try {
    var props = props_();
    if (props.getProperty('MAIL') === 'off' || Date.now() - Number(props.getProperty('LAST_MAIL') || 0) < 30 * 60000) return;
    props.setProperty('LAST_MAIL', String(Date.now()));
    var n = pending_();
    var where = props.getProperty('DASHBOARD_URL');
    MailApp.sendEmail(admins_()[0], 'Last Trees: ' + n + (n === 1 ? ' record' : ' records') + ' to review',
      'Someone sent a tree. ' + (n === 1 ? 'One record is' : n + ' records are') + ' waiting for you.' + (where ? '\n\n' + where : ''));
  } catch (err) {
    console.warn(err);
  }
}

/* ---------- what the dashboard talks to: every one of these checks who is asking ---------- */

function adminOverview() {
  requireAdmin_();
  var trees = read_('Trees');
  var place = {};
  trees.forEach(function (t) { place[t.id] = t.placeEn || t.placeDv; });
  var waiting = read_('Submissions').filter(function (s) { return s.state === 'new'; }).map(function (s) {
    return {
      id: s.id, kind: s.kind, treeId: s.treeId, status: s.status, received: s.received,
      place: s.place || place[s.treeId] || s.island || s.ward, species: s.species, speciesText: s.speciesText,
      photos: list_(s.photos).length
    };
  });
  return {
    fresh: waiting.filter(function (s) { return s.kind === 'new'; }),
    changes: waiting.filter(function (s) { return s.kind === 'change'; }),
    trees: trees.map(function (t) {
      return { id: t.id, hidden: t.hidden === 'yes', status: t.status, verified: t.verified === 'yes', place: t.placeEn || t.placeDv || t.island || t.ward, species: t.species, calledLocally: t.calledLocally };
    }).reverse(),
    behind: Boolean(props_().getProperty('DIRTY')),
    problem: props_().getProperty('PROBLEM') || '',
    species: species_()
  };
}

function adminThumbs(ids) {
  requireAdmin_();
  var known = {};
  read_('Submissions').forEach(function (s) { known[s.id] = list_(s.photos)[0]; });
  var out = {};
  ids.slice(0, 30).forEach(function (id) { if (known[id]) out[id] = picture_(known[id].small || known[id].full); });
  return out;
}

function adminSubmission(id) {
  requireAdmin_();
  var s = find_('Submissions', id);
  if (!s) throw new Error('That record is no longer in the Sheet.');
  var tree = s.treeId ? find_('Trees', s.treeId) : null;
  s.photos = list_(s.photos).map(function (p) { return picture_(p.full); });
  s.nearby = s.lat ? nearby_(Number(s.lat), Number(s.lng), s.id, s.treeId) : [];
  s.tree = tree ? { id: tree.id, status: tree.status, place: tree.placeEn || tree.placeDv, species: tree.species } : null;
  delete s._row;
  return s;
}

/**
 * Approves or rejects one record. `edit` holds the fields as you left them on the review page.
 * The decision is saved in the Sheet first, so it is safe even when GitHub does not answer.
 */
function adminDecide(id, approve, edit) {
  requireAdmin_();
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  var treeId;
  try {
    var s = find_('Submissions', id);
    if (!s) throw new Error('That record is no longer in the Sheet.');
    if (s.state !== 'new') throw new Error('That record has already been decided.');
    if (!approve) {
      update_('Submissions', s._row, { state: 'rejected' });
      log_('Rejected ' + id);
      return { published: true, treeId: '' };
    }
    treeId = s.kind === 'change' ? merge_(s, edit || {}) : add_(s, edit || {});
    update_('Submissions', s._row, { state: 'approved', result: treeId });
    log_('Approved ' + id + ' as ' + treeId);
    props_().setProperty('DIRTY', String(Date.now()));
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  var result = tryPublish_('Publish ' + treeId);
  result.treeId = treeId;
  return result;
}

function adminHide(id, hidden) {
  requireAdmin_();
  var tree = find_('Trees', id);
  if (!tree) throw new Error('There is no tree with that number.');
  update_('Trees', tree._row, { hidden: hidden ? 'yes' : '' });
  props_().setProperty('DIRTY', String(Date.now()));
  log_((hidden ? 'Hid ' : 'Showed ') + id);
  return tryPublish_((hidden ? 'Hide ' : 'Show ') + id);
}

function adminPublish() {
  requireAdmin_();
  props_().setProperty('DIRTY', String(Date.now()));
  return tryPublish_('Publish changes');
}

function edited_(s, edit) {
  var pickText = function (key, max) { return typeof edit[key] === 'string' ? edit[key].trim().slice(0, max) : s[key]; };
  var pickOne = function (key, list) { return typeof edit[key] === 'string' ? (list.indexOf(edit[key]) >= 0 ? edit[key] : '') : s[key]; };
  var out = {
    status: pickOne('status', STATUSES) || s.status,
    date: typeof edit.date === 'string' ? edit.date.trim() : s.date,
    reason: pickOne('reason', REASONS),
    place: pickText('place', 200),
    ward: pickOne('ward', WARDS),
    island: pickText('island', 80),
    species: typeof edit.species === 'string' ? edit.species : s.species,
    speciesText: pickText('speciesText', 200),
    notes: pickText('notes', 3000),
    name: pickText('name', 80),
    verified: edit.verified === true ? 'yes' : ''
  };
  if (out.date && !validDate_(out.date)) throw new Error('Write the date as 2026, 2026-07 or 2026-07-08.');
  return out;
}

var thaana_ = function (text) { return /[\u0780-\u07bf]/.test(text); };

function add_(s, edit) {
  var v = edited_(s, edit);
  var id = nextId_(v.island ? 'MDV' : 'MLE');
  append_('Trees', {
    id: id, status: v.status, verified: v.verified, species: v.species, calledLocally: v.species ? '' : v.speciesText,
    placeEn: thaana_(v.place) ? '' : v.place, placeDv: thaana_(v.place) ? v.place : '',
    ward: v.island ? '' : v.ward, island: v.island, lat: s.lat, lng: s.lng, privateLand: s.privateLand,
    notesEn: thaana_(v.notes) ? '' : v.notes, notesDv: thaana_(v.notes) ? v.notes : '',
    photos: JSON.stringify(newPhotos_(id, [], s, v.name)),
    history: JSON.stringify(v.status === 'standing' ? [] : [{ status: v.status, date: v.date, reason: v.reason }]),
    recorded: s.received.slice(0, 10), credit: v.name, osm: s.osm
  });
  return id;
}

/** Adds a report to the tree it is about. Nothing already on record is lost. */
function merge_(s, edit) {
  var tree = find_('Trees', s.treeId);
  if (!tree) throw new Error('There is no tree ' + s.treeId + ' in the Trees tab.');
  var v = edited_(s, edit);
  var changes = { status: v.status, photos: JSON.stringify(list_(tree.photos).concat(newPhotos_(tree.id, list_(tree.photos), s, v.name))) };
  if (v.status !== tree.status || (v.status !== 'standing' && (v.date || v.reason)))
    changes.history = JSON.stringify(list_(tree.history).concat([{ status: v.status, date: v.date, reason: v.reason }]));
  if (v.notes) {
    var key = thaana_(v.notes) ? 'notesDv' : 'notesEn';
    changes[key] = [tree[key], v.notes].filter(Boolean).join('\n\n');
  }
  if (!tree.species && v.species) changes.species = v.species;
  if (!tree.lat && s.lat) { changes.lat = s.lat; changes.lng = s.lng; }
  if (v.verified) changes.verified = 'yes';
  update_('Trees', tree._row, changes);
  return tree.id;
}

function newPhotos_(id, had, s, credit) {
  var last = had.reduce(function (max, p) { var m = /-(\d+)\.jpg$/.exec(p.src); return Math.max(max, m ? Number(m[1]) : 0); }, 0);
  return list_(s.photos).map(function (p, i) {
    var name = 'photos/' + id + '-' + (last + i + 1);
    return { src: name + '.jpg', thumb: name + '-s.jpg', credit: credit, date: s.received.slice(0, 10), full: p.full, small: p.small, waiting: true };
  });
}

function nextId_(prefix) {
  var last = read_('Trees').reduce(function (max, t) { return t.id.indexOf(prefix + '-') === 0 ? Math.max(max, Number(t.id.slice(4)) || 0) : max; }, 0);
  return prefix + '-' + ('000' + (last + 1)).slice(-Math.max(4, String(last + 1).length));
}

function nearby_(lat, lng, submission, treeId) {
  var metres = function (row) {
    if (!row.lat) return Infinity;
    var y = (Number(row.lat) - lat) * 110574;
    var x = (Number(row.lng) - lng) * 111320 * Math.cos(lat * Math.PI / 180);
    return Math.round(Math.sqrt(x * x + y * y));
  };
  var trees = read_('Trees').filter(function (t) { return t.id !== treeId; }).map(function (t) { return { id: t.id, place: t.placeEn || t.placeDv, metres: metres(t) }; });
  var others = read_('Submissions').filter(function (s) { return s.state === 'new' && s.id !== submission; })
    .map(function (s) { return { id: 'Waiting', place: s.place, metres: metres(s) }; });
  return trees.concat(others).filter(function (x) { return x.metres <= 25; }).sort(function (a, b) { return a.metres - b.metres; }).slice(0, 5);
}

/* ---------- putting the register on the site ---------- */

function tryPublish_(message) {
  try {
    publish_(message);
    props_().deleteProperty('PROBLEM');
    return { published: true };
  } catch (err) {
    console.error(err);
    props_().setProperty('PROBLEM', String(err.message || err).slice(0, 400));
    return { published: false, problem: String(err.message || err) };
  }
}

function publish_(message) {
  var guard = CacheService.getScriptCache();
  if (guard.get('publishing')) throw new Error('Another update is still on its way to the site. Try again in a minute.');
  guard.put('publishing', '1', 240);
  try {
    var asked = props_().getProperty('DIRTY');
    var rows = read_('Trees');
    for (var attempt = 1; ; attempt++) {
      try {
        commit_(rows, message);
        break;
      } catch (err) {
        // Someone else changed the repository in the same second. Start again from what is there now.
        if (!err.moved || attempt === 3) throw err;
      }
    }
    markSent_(rows);
    if (props_().getProperty('DIRTY') === asked) props_().deleteProperty('DIRTY');
  } finally {
    guard.remove('publishing');
  }
}

function commit_(rows, message) {
  var props = props_();
  var branch = props.getProperty('BRANCH') || 'main';
  var dir = props.getProperty('SITE_DIR') || 'app/public/';
  var head = github_('get', 'git/ref/heads/' + branch).object.sha;
  var base = github_('get', 'git/commits/' + head).tree.sha;
  var there = github_('get', 'contents/' + dir + DATA + '?ref=' + head, null, 'application/vnd.github.raw+json');

  var known = {};
  rows.forEach(function (t) { known[t.id] = true; });
  var missing = there.trees.filter(function (t) { return !known[t.id]; }).map(function (t) { return t.id; });
  if (missing.length) throw new Error('The Trees tab is missing ' + missing.join(', ') + ', which the site already shows. Nothing was changed. Put the row back, or write yes under "hidden" to take a tree off the site.');

  var shown = rows.filter(function (t) { return t.hidden !== 'yes'; });
  var trees = shown.map(toTree_);
  var next = { version: 1, updated: there.updated, trees: trees };
  var changed = JSON.stringify(next.trees) !== JSON.stringify(there.trees);
  var files = [];
  shown.forEach(function (t) {
    list_(t.photos).forEach(function (p) {
      if (!p.waiting) return;
      files.push({ path: p.src, id: p.full });
      files.push({ path: p.thumb, id: p.small || p.full, small: !p.small });
    });
  });
  if (!changed && !files.length) return;
  next.updated = now_().slice(0, 10);

  var entries = files.map(function (f) {
    return entry_(dir + f.path, github_('post', 'git/blobs', { content: Utilities.base64Encode(photoBytes_(f)), encoding: 'base64' }).sha);
  });
  // photographs of trees that were hidden come off the site too
  var kept = {};
  trees.forEach(function (t) { t.photos.forEach(function (p) { kept[p.src] = kept[p.thumb] = true; }); });
  there.trees.forEach(function (t) {
    t.photos.forEach(function (p) { [p.src, p.thumb].forEach(function (path) { if (!kept[path]) entries.push(entry_(dir + path, null)); }); });
  });
  entries.push(entry_(dir + DATA, github_('post', 'git/blobs', { content: JSON.stringify(next, null, 1) + '\n', encoding: 'utf-8' }).sha));

  var tree = github_('post', 'git/trees', { base_tree: base, tree: entries }).sha;
  var commit = github_('post', 'git/commits', { message: message, tree: tree, parents: [head] }).sha;
  github_('patch', 'git/refs/heads/' + branch, { sha: commit, force: false });
}

function entry_(path, sha) { return { path: path, mode: '100644', type: 'blob', sha: sha }; }

function photoBytes_(f) {
  var file = DriveApp.getFileById(f.id);
  var blob = f.small ? file.getThumbnail() || file.getBlob() : file.getBlob();
  var bytes = stripJpeg_((blob.getContentType() === 'image/jpeg' ? blob : blob.getAs('image/jpeg')).getBytes());
  if (!bytes) throw new Error('The photograph for ' + f.path + ' could not be read.');
  return bytes;
}

/** One row of the Trees tab as the app expects it. A mistake typed into the Sheet stops here, with its place named. */
function toTree_(t) {
  var wrong = function (what) { throw new Error('Trees tab, ' + t.id + ': ' + what + ' Nothing was changed on the site.'); };
  var number = function (key, min, max) {
    if (t[key] === '') return null;
    var n = Number(t[key]);
    if (!isFinite(n) || n < min || n > max) wrong('"' + t[key] + '" cannot be the ' + key + '.');
    return n;
  };
  if (!/^[A-Z]{3}-\d{4,6}$/.test(t.id)) wrong('the number is not written like MLE-0018.');
  if (STATUSES.indexOf(t.status) < 0) wrong('the status "' + t.status + '" is not one of ' + STATUSES.join(', ') + '.');
  if (t.ward && WARDS.indexOf(t.ward) < 0) wrong('the ward "' + t.ward + '" is not one of ' + WARDS.join(', ') + '.');
  var both = function (en, dv) {
    var text = {};
    if (t[en]) text.en = t[en];
    if (t[dv]) text.dv = t[dv];
    return text;
  };
  var out = { id: t.id, status: t.status, verified: t.verified === 'yes', species: t.species || null };
  var optional = function (key, value) { if (value && (typeof value !== 'object' || Object.keys(value).length)) out[key] = value; };
  optional('calledLocally', t.calledLocally);
  optional('name', both('nameEn', 'nameDv'));
  out.place = both('placeEn', 'placeDv');
  optional('ward', t.ward);
  optional('island', t.island);
  out.lat = number('lat', -90, 90);
  out.lng = number('lng', -180, 180);
  if (out.lat === null || out.lng === null) out.lat = out.lng = null;
  optional('privateLand', t.privateLand === 'yes');
  optional('girthCm', number('girthCm', 1, 3000));
  optional('heightM', number('heightM', 0.1, 80));
  optional('ageYears', number('ageYears', 1, 2000));
  optional('notes', both('notesEn', 'notesDv'));
  out.photos = list_(t.photos, wrong).map(function (p) {
    var photo = { src: p.src, thumb: p.thumb };
    if (p.alt) photo.alt = p.alt;
    if (p.credit) photo.credit = p.credit;
    if (p.date) photo.date = p.date;
    return photo;
  });
  out.history = list_(t.history, wrong).map(function (h) { return { status: h.status, date: h.date || '', reason: h.reason || '' }; });
  out.recorded = t.recorded;
  optional('credit', t.credit);
  optional('sources', list_(t.sources, wrong));
  return out;
}

function markSent_(sent) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var done = {};
    sent.forEach(function (t) { if (t.hidden !== 'yes') list_(t.photos).forEach(function (p) { done[p.src] = true; }); });
    read_('Trees').forEach(function (t) {
      var photos = list_(t.photos);
      // a hidden tree's photographs were taken off the site, so they have to go again if it comes back
      var next = photos.map(function (p) {
        var copy = JSON.parse(JSON.stringify(p));
        if (done[p.src]) delete copy.waiting;
        else if (t.hidden === 'yes' && p.full) copy.waiting = true;
        return copy;
      });
      if (JSON.stringify(next) !== JSON.stringify(photos)) update_('Trees', t._row, { photos: JSON.stringify(next) });
    });
  } finally {
    lock.releaseLock();
  }
}

function github_(method, path, payload, accept) {
  var token = props_().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('There is no GitHub key yet. Add GITHUB_TOKEN under Project Settings, Script properties.');
  var options = {
    method: method,
    headers: { Authorization: 'Bearer ' + token, Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true
  };
  if (payload) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }
  var response = UrlFetchApp.fetch('https://api.github.com/repos/' + (props_().getProperty('REPO') || REPO) + '/' + path, options);
  var code = response.getResponseCode();
  if (code < 300) return JSON.parse(response.getContentText());
  var err = new Error(
    code === 401 ? 'GitHub did not accept the key. It may have run out. Make a new one and put it in GITHUB_TOKEN.'
      : code === 403 || code === 404 ? 'The GitHub key cannot change this repository, or the branch does not exist (' + code + ').'
        : 'GitHub answered ' + code + '. Try again in a few minutes.');
  err.moved = method === 'patch' && (code === 409 || code === 422);
  throw err;
}

/* ---------- first use ---------- */

/** Run this once from the editor. It makes the Sheet and the folder, and copies in the trees already on record. */
function setup() {
  onlyFromEditor_();
  var props = props_();
  if (!props.getProperty('SHEET_ID')) {
    var book = SpreadsheetApp.create('Last Trees of Maldives');
    props.setProperty('SHEET_ID', book.getId());
  }
  if (!props.getProperty('FOLDER_ID')) props.setProperty('FOLDER_ID', DriveApp.createFolder('Last Trees photographs (private)').getId());
  Object.keys(TABS).forEach(makeTab_);
  var file = book_();
  file.getSheets().forEach(function (sheet) { if (!TABS[sheet.getName()] && sheet.getLastRow() === 0) file.deleteSheet(sheet); });
  if (!read_('Trees').length) seed_();
  if (!props.getProperty('ADMINS')) props.setProperty('ADMINS', Session.getEffectiveUser().getEmail());
  console.log('Ready. The Sheet is ' + file.getUrl());
}

function onlyFromEditor_() {
  var who = Session.getActiveUser().getEmail();
  if (!who || who !== Session.getEffectiveUser().getEmail()) throw new Error('Run this from the script editor.');
}

function makeTab_(name) {
  var book = book_();
  if (book.getSheetByName(name)) return;
  var sheet = book.insertSheet(name);
  // plain text everywhere, so Sheets does not turn a date or a number into something else
  sheet.getRange(1, 1, sheet.getMaxRows(), TABS[name].length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function seed_() {
  var props = props_();
  var site = 'https://raw.githubusercontent.com/' + (props.getProperty('REPO') || REPO) + '/' + (props.getProperty('BRANCH') || 'main') + '/' + (props.getProperty('SITE_DIR') || 'app/public/');
  // a copy in Drive, so a tree can be hidden and shown again without losing its photographs
  var copy = function (path) { return folder_().createFile(UrlFetchApp.fetch(site + path).getBlob().setName(path.replace('photos/', ''))).getId(); };
  JSON.parse(UrlFetchApp.fetch(site + DATA).getContentText()).trees.forEach(function (t) {
    t.photos.forEach(function (p) { p.full = copy(p.src); p.small = copy(p.thumb); });
    append_('Trees', {
      id: t.id, status: t.status, verified: t.verified ? 'yes' : '', species: t.species, calledLocally: t.calledLocally,
      nameEn: (t.name || {}).en, nameDv: (t.name || {}).dv, placeEn: t.place.en, placeDv: t.place.dv, ward: t.ward, island: t.island,
      lat: t.lat, lng: t.lng, privateLand: t.privateLand ? 'yes' : '', girthCm: t.girthCm, heightM: t.heightM, ageYears: t.ageYears,
      notesEn: (t.notes || {}).en, notesDv: (t.notes || {}).dv, photos: JSON.stringify(t.photos), history: JSON.stringify(t.history),
      recorded: t.recorded, credit: t.credit, sources: t.sources ? JSON.stringify(t.sources) : ''
    });
  });
}

/** Optional. Brings the records from the old form's Sheet into Submissions, so you can review them in the dashboard. */
function importOld() {
  onlyFromEditor_();
  var old = SpreadsheetApp.openById(props_().getProperty('OLD_SHEET_ID') || '15WS4SdPekAjyTJK-HVWDtYJSFPi3fs5TbqWBhABFQlg').getSheets()[0];
  var values = old.getDataRange().getValues();
  var head = values.shift();
  var kinds = { 'Standing': 'standing', 'Cut down': 'lost', 'Cut back': 'cutback' };
  var had = {};
  read_('Submissions').forEach(function (s) { had[s.id] = true; });
  var count = 0;
  values.forEach(function (row) {
    var get = function (name) {
      var value = row[head.indexOf(name)];
      if (value instanceof Date) return Utilities.formatDate(value, 'Indian/Maldives', 'yyyy-MM-dd');
      return String(value === undefined || value === null ? '' : value).trim();
    };
    var id = 'old-' + get('Ref');
    if (!get('Ref') || had[id]) return;
    var photos = get('Photos').split('\n').map(function (link) { return (/[-\w]{25,}/.exec(link) || [''])[0]; }).filter(Boolean);
    append_('Submissions', {
      id: id, received: get('Received').slice(0, 10), state: 'new', kind: 'new', status: kinds[get('Recording')] || 'standing',
      date: validDate_(get('Happened when')) ? get('Happened when') : '',
      reason: REASONS.indexOf(get('Happened why')) >= 0 ? get('Happened why') : '',
      place: get('Where'), ward: WARDS.indexOf(get('Ward')) >= 0 ? get('Ward') : '', lat: get('Lat'), lng: get('Lng'),
      species: get('Species'), speciesText: get('Species as named'), notes: get('Notes'), privateLand: get('Private land') ? 'yes' : '',
      name: get('Submitter'), email: get('Email'), people: get('People check') ? 'yes' : '', consent: 'yes',
      photos: JSON.stringify(photos.map(function (file) { return { full: file, small: '' }; })), lang: get('Form language')
    });
    count++;
  });
  console.log(count + ' records brought across. The old Sheet was not changed.');
}

/* ---------- small things ---------- */

function props_() { return PropertiesService.getScriptProperties(); }
function book_() { return SpreadsheetApp.openById(props_().getProperty('SHEET_ID')); }
function folder_() { return DriveApp.getFolderById(props_().getProperty('FOLDER_ID')); }
function now_() { return Utilities.formatDate(new Date(), 'Indian/Maldives', 'yyyy-MM-dd HH:mm'); }
function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
function log_(what) { append_('Log', { when: now_(), who: Session.getActiveUser().getEmail(), what: what }); }
function pending_() { return read_('Submissions').filter(function (s) { return s.state === 'new'; }).length; }

function admins_() { return String(props_().getProperty('ADMINS') || '').toLowerCase().split(/[\s,]+/).filter(Boolean); }
function isAdmin_() {
  var who = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  return Boolean(who) && admins_().indexOf(who) >= 0;
}
function requireAdmin_() { if (!isAdmin_()) throw new Error('Only the people who run this register can do that.'); }

function list_(text, wrong) {
  if (!text) return [];
  try {
    var value = JSON.parse(text);
    if (Array.isArray(value)) return value;
  } catch (err) {
    // handled below
  }
  if (wrong) wrong('photos, history or sources is not written correctly.');
  return [];
}

function picture_(id) {
  try {
    var blob = DriveApp.getFileById(id).getBlob();
    return 'data:' + (/^image\/(jpeg|png|webp)$/.test(blob.getContentType()) ? blob.getContentType() : 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (err) {
    return '';
  }
}

function species_() {
  var cache = CacheService.getScriptCache();
  var had = cache.get('species');
  if (had) return JSON.parse(had);
  try {
    var props = props_();
    var url = 'https://raw.githubusercontent.com/' + (props.getProperty('REPO') || REPO) + '/' + (props.getProperty('BRANCH') || 'main') + '/app/src/data/species.json';
    var list = JSON.parse(UrlFetchApp.fetch(url).getContentText()).map(function (s) { return { id: s.id, en: s.en, sci: s.sci }; });
    cache.put('species', JSON.stringify(list), 21600);
    return list;
  } catch (err) {
    return [];
  }
}

/* A cell that starts with one of these would run as a formula. An invisible character in front stops that. */
var GUARD = '\u200b';
function toCell_(value) {
  var text = value === undefined || value === null ? '' : String(value);
  return /^[=+\-@\t\r']/.test(text) ? GUARD + text : text;
}
function fromCell_(text) { return text.charAt(0) === GUARD ? text.slice(1) : text; }

function read_(name) {
  var sheet = book_().getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getDisplayValues();
  var head = values[0];
  return values.slice(1).map(function (row, i) {
    var record = { _row: i + 2 };
    head.forEach(function (key, c) { if (key) record[key] = fromCell_(row[c]).trim(); });
    return record;
  }).filter(function (record) { return record.id || record.when; });
}
function find_(name, id) { return read_(name).filter(function (r) { return r.id === id; })[0] || null; }

function append_(name, record) {
  var sheet = book_().getSheetByName(name);
  var row = sheet.getLastRow() + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 200);
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  sheet.getRange(row, 1, 1, head.length).setNumberFormat('@').setValues([head.map(function (key) { return toCell_(record[key]); })]);
}
function update_(name, row, changes) {
  var sheet = book_().getSheetByName(name);
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  Object.keys(changes).forEach(function (key) {
    var column = head.indexOf(key) + 1;
    if (column) sheet.getRange(row, column).setNumberFormat('@').setValue(toCell_(changes[key]));
  });
}
