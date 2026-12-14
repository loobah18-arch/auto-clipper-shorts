import test from 'node:test';
import assert from 'node:assert/strict';
import { isOpenLicense, cleanPhotoCaption, matchPhotosToShots, scorePhotoForLine } from '../src/real_photos.mjs';
import { selectCutawaysForTimeline, drawCutawayPanel } from '../src/engine/cutaway_panel.mjs';

function makeMockCtx() {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy({
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    measureText: (s) => ({ width: String(s || '').length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  }, {
    get(target, prop) { return prop in target ? target[prop] : noop; },
  });
}

test('isOpenLicense strictly allows open licenses and blocks restricted ones', () => {
  assert.equal(isOpenLicense('Public domain'), true);
  assert.equal(isOpenLicense('CC0'), true);
  assert.equal(isOpenLicense('CC BY-SA 4.0'), true);
  assert.equal(isOpenLicense('CC BY 3.0'), true);
  assert.equal(isOpenLicense('Fair use'), false);
  assert.equal(isOpenLicense('CC BY-NC 4.0'), false);
  assert.equal(isOpenLicense('CC BY-ND 2.0'), false);
  assert.equal(isOpenLicense('All rights reserved'), false);
  assert.equal(isOpenLicense(''), false);
});

test('cleanPhotoCaption cleans Wikimedia filenames cleanly', () => {
  assert.equal(
    cleanPhotoCaption('File:Empty_Frames_at_Isabella_Stewart_Gardner_Museum_(cropped).jpg'),
    'Empty Frames at Isabella Stewart Gardner Museum'
  );
  assert.equal(cleanPhotoCaption('File:WantedJohnAnglin.jpg'), 'Wanted John Anglin');
  assert.equal(cleanPhotoCaption('File:SomertonManCode.jpg'), 'Somerton Man Code');
  assert.equal(
    cleanPhotoCaption('File:July_2016_D.B._Cooper_Plane_Ticket_(28379315406).jpg'),
    'D.B. Cooper Plane Ticket'
  );
  assert.equal(cleanPhotoCaption('File:Alcatraz_Island_March_1962.jpg'), 'Alcatraz Island March 1962');
});

test('matchPhotosToShots shows real photos only on matching non-sprint non-bound narration lines', () => {
  const photos = [
    {
      id: 'rp_1',
      caption: 'Empty Frames at Isabella Stewart Gardner Museum',
      credit: 'Wikimedia Commons • Public Domain',
      keywords: ['empty', 'frames', 'isabella', 'gardner', 'museum', 'displayed'],
    },
    {
      id: 'rp_2',
      caption: 'Rembrandt Storm on the Sea of Galilee',
      credit: 'Wikimedia Commons • Public Domain',
      keywords: ['rembrandt', 'storm', 'galilee', 'painting', 'canvas'],
    },
  ];

  const shots = [
    { index: 0, start: 0, line: 'In 1990 fake cops walked into the empty museum frames.' }, // opening hook skipped
    { index: 1, start: 2, line: 'I grabbed my cup of coffee and checked the clock.' }, // unrelated -> no photo
    { index: 2, start: 4, line: 'I ran straight past the empty frames in the hall.' }, // sprint -> no photo
    { index: 3, start: 6, line: 'They bound my wrists near the Rembrandt painting.' }, // bound -> no photo
    { index: 4, start: 8, line: 'Only empty frames still hung on the gallery wall.' }, // matches rp_1!
    { index: 5, start: 10, line: 'The Rembrandt masterpiece was gone for good.' }, // spacing gap (1) -> skipped
    { index: 6, start: 12, line: 'Police searched for the missing Rembrandt canvas.' }, // matches rp_2!
  ];

  assert.ok(scorePhotoForLine(shots[4].line, photos[0]) >= 5);
  const matched = matchPhotosToShots(shots, photos);
  assert.equal(matched.has(0), false);
  assert.equal(matched.has(1), false);
  assert.equal(matched.has(2), false);
  assert.equal(matched.has(3), false);
  assert.equal(matched.get(4)?.id, 'rp_1');
  assert.equal(matched.has(5), false);
  assert.equal(matched.get(6)?.id, 'rp_2');
});

test('selectCutawaysForTimeline prefers real_photo over drawn/Sculta cutaways and renders cleanly', () => {
  const story = {
    caseInfo: { year: 1990 },
    realPhotos: {
      rp_1: { caption: 'Empty Frames', credit: 'Wikimedia Commons • Public Domain' },
    },
    realPhotoByShot: { 2: 'rp_1' },
  };
  const shots = [
    { index: 0, start: 0, line: 'In 1990 it started.' },
    { index: 2, start: 4, line: 'The badge sat beneath empty frames.' },
  ];
  const cuts = selectCutawaysForTimeline(shots, story);
  assert.equal(cuts.get(2)?.kind, 'real_photo');
  assert.equal(cuts.get(2)?.photoId, 'rp_1');

  const ctx = makeMockCtx();
  drawCutawayPanel(ctx, 540, 960, cuts.get(2), { start: 4, duration: 2.5 }, story, 5.0, {}, { rp_1: { width: 800, height: 600 } });
});

test('matchPhotosToShots assigns exact-match ticket photo globally instead of stealing it on plane airstair line', () => {
  const photos = [
    {
      id: 'ticket',
      caption: 'D.B. Cooper Plane Ticket',
      credit: 'Wikimedia Commons • Public domain',
      titleKeywords: ['cooper', 'plane', 'ticket'],
      keywords: ['cooper', 'plane', 'ticket', 'boarding'],
    },
  ];
  const shots = [
    { index: 0, start: 0, line: 'In 1971 a guy hijacked Flight 305.' },
    { index: 4, start: 8, line: 'We kept a weird metal vane from the plane airstair.' },
    { index: 5, start: 10, line: 'We checked the ticket stub still inside the box.' },
  ];
  const matched = matchPhotosToShots(shots, photos);
  assert.equal(matched.has(4), false);
  assert.equal(matched.get(5)?.id, 'ticket');
});

test('cutaway sky_escape ignores flight attendant alone and real_photo avoids wrong case year', () => {
  assert.equal(cleanPhotoCaption('File:Coopermap.png'), 'Cooper Map');
  const story = {
    caseInfo: { year: 1971 },
    realPhotos: {
      cash: { caption: 'Money stolen by D. B. Cooper', credit: 'Wikimedia Commons • Public domain', isMapOrDoc: false, photoYear: '1980' },
      statue: { caption: 'Living statue of D. B. Cooper', credit: 'Wikimedia Commons • CC BY-SA 4.0', isMapOrDoc: false, photoYear: '' },
    },
    realPhotoByShot: { 2: 'cash', 4: 'statue' },
  };
  const shots = [
    { index: 0, start: 0, line: 'In 1971 it happened.' },
    { index: 1, start: 2, line: 'Everyone ignored it except me, the flight attendant.' },
    { index: 2, start: 4, line: 'Bills were found in the sand.' },
    { index: 3, start: 6, line: 'He vanished.' },
    { index: 4, start: 8, line: 'A living statue stands outside.' },
  ];
  const cuts = selectCutawaysForTimeline(shots, story);
  assert.equal(cuts.has(1), false);
  assert.equal(cuts.get(2)?.photoYear, '1980');
  assert.equal(cuts.get(4)?.photoYear, '');

  const vanePhotos = [{ id: 'vane', caption: 'Db Cooper Vane', titleKeywords: ['cooper', 'vane'], keywords: ['cooper', 'vane'] }];
  const cooperCase = { title: '1971 Flight 305 Skyjacker Mystery', wikiTitle: 'D._B._Cooper' };
  const vaneShots = [
    { index: 0, start: 0, line: 'In 1971 it happened.' },
    { index: 1, start: 2, line: 'A man named Dan Cooper hijacked a flight.' },
    { index: 5, start: 10, line: 'Later they found the metal vane in the woods.' },
  ];
  const vaneMatched = matchPhotosToShots(vaneShots, vanePhotos, cooperCase);
  assert.equal(vaneMatched.has(1), false);
  assert.equal(vaneMatched.get(5)?.id, 'vane');
});
