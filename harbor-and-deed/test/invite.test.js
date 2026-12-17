import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { inviteMatrix, readInvite, setInvite } from '../public/invite.js';

const page = 'https://nlimonopoly.space/h/';
const code = 'R0123456789A';
const invite = '0123456789abcdef'.repeat(2);

test('short private links preserve every bit of both codes, including leading zeroes', () => {
  for (let i=0; i<128; i++) {
    const room = 'R' + (i < 2 ? String(i ? 'F' : '0').repeat(11) : randomBytes(6).toString('hex').slice(1).toUpperCase());
    const key = i < 2 ? (i ? 'f' : '0').repeat(32) : randomBytes(16).toString('hex');
    const url = setInvite(new URL(page+'?v=1&room=OLD&invite=OLD#old'), room, key);
    assert.equal(url.search, '');
    assert.match(url.hash, /^#[a-zA-Z0-9_-]{30}$/);
    assert.deepEqual(readInvite(new URL(url.href)), {code: room, invite: key});
    if (i===0) assert.ok(inviteMatrix(url.href));
  }
});

test('legacy query and hash invitations work without mixing room secrets', () => {
  const old = 'https://nlimonopoly.space/harbor-and-deed/public/?v=1.15.0&';
  for (const prefix of ['', '#', 'room=ABCDEF123456&invite=wrong#']) {
    assert.deepEqual(readInvite(new URL(old + prefix + 'room='+code+'&invite='+invite)), {code, invite});
  }
  const link = setInvite(new URL(page), 'ABCDEF123456', invite);
  assert.deepEqual(readInvite(link), {code:'ABCDEF123456', invite});
  assert.equal(link.search, '');
  assert.deepEqual(readInvite(new URL(old+'invite=wrong#'+code)), {code, invite:''});
});

test('public invites, clearing a room, preview links and malformed data', () => {
  const url = setInvite(new URL(page+'?v=1&kortti=kauppis'), code, '');
  assert.equal(url.href, page+'?kortti=kauppis#'+code);
  assert.deepEqual(readInvite(url), {code, invite:''});
  assert.equal(setInvite(url, '', invite).href, page+'?kortti=kauppis');
  for (const bad of ['!'.repeat(30), 'x'.repeat(30), 'A'.repeat(29), 'A'.repeat(29)+'B']) {
    assert.deepEqual(readInvite(new URL(page+'#'+bad)), {code:'',invite:''});
  }
});
