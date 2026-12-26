const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync('frontend/demo/js/core/finance-vault.js', 'utf8');

function vault(storage = new Map(), bridge = null) {
  const context = {
    crypto: webcrypto, TextEncoder, TextDecoder,
    btoa: text => Buffer.from(text, 'binary').toString('base64'),
    atob: text => Buffer.from(text, 'base64').toString('binary'),
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
    },
    window: bridge ? { ToojibeeAndroid: bridge } : {},
  };
  vm.createContext(context);
  vm.runInContext(source + '\nwindow.vault = FinanceVault;', context);
  return { api: context.window.vault, storage };
}


test('new wallets reopen without a password and remain owner-bound', async () => {
  const store = new Map();
  const first = vault(store).api;
  const data = await first.open('TJ-OWNER1');
  data.accounts.push({ id: 1, name: 'Private Cash', balance_toman: 2300 });
  await first.save(data);
  const sealed = store.get('toojibee-finance-v1:TJ-OWNER1');
  assert.doesNotMatch(sealed, /Private Cash|2300/);
  first.lock();
  const again = vault(store).api;
  assert.equal(again.needsPassphrase('TJ-OWNER1'), false);
  assert.equal((await again.open('TJ-OWNER1')).accounts[0].name, 'Private Cash');
  store.set('toojibee-finance-v1:TJ-OTHER22', sealed);
  await assert.rejects(() => again.open('TJ-OTHER22'), /wrong_passphrase/);
});

test('generated web wallets migrate to Android Keystore without a password', async () => {
  const store = new Map();
  const web = vault(store).api;
  const data = await web.open('TJ-OWNER2');
  data.accounts.push({ id: 2, name: 'Savings' });
  await web.save(data);
  web.lock();
  const bridge = {
    financeSeal: (_uid, plain) => Buffer.from(plain).toString('base64'),
    financeOpen: (_uid, cipher) => Buffer.from(cipher, 'base64').toString(),
  };
  const android = vault(store, bridge).api;
  assert.equal(android.needsPassphrase('TJ-OWNER2'), false);
  assert.equal((await android.open('TJ-OWNER2')).accounts[0].name, 'Savings');
  assert.equal(JSON.parse(store.get('toojibee-finance-v1:TJ-OWNER2')).m, 'android');
  android.lock();
  assert.equal((await android.open('TJ-OWNER2')).accounts[0].name, 'Savings');
});

async function legacyPayload(owner) {
  const encoder = new TextEncoder();
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const material = await webcrypto.subtle.importKey('raw', encoder.encode('old-password'), 'PBKDF2', false, ['deriveKey']);
  const key = await webcrypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:210000,hash:'SHA-256'}, material, {name:'AES-GCM',length:256}, false, ['encrypt']);
  const data = vault().api.empty();
  data.accounts.push({id:'old',name:'Old wallet'});
  const cipher = await webcrypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('toojibee-finance-v1:' + owner)}, key, encoder.encode(JSON.stringify(data)));
  return JSON.stringify({v:1,m:'web',s:Buffer.from(salt).toString('base64'),iv:Buffer.from(iv).toString('base64'),c:Buffer.from(cipher).toString('base64')});
}

test('legacy password wallet is retained as an exact archive before a fresh wallet opens', async () => {
  const owner = 'TJ-LEGACY1';
  const raw = await legacyPayload(owner);
  const store = new Map([['toojibee-finance-v1:' + owner, raw]]);
  const api = vault(store).api;
  assert.equal(api.needsPassphrase(owner), false);
  assert.equal((await api.open(owner)).accounts.length, 0);
  const archive = [...store].find(([key]) => key.startsWith('toojibee-finance-v1:' + owner + ':legacy:'));
  assert.equal(archive[1], raw);
  assert.ok(JSON.parse(store.get('toojibee-finance-v1:' + owner)).k);
  api.lock();
  assert.equal((await api.open(owner)).accounts.length, 0);
});

test('an archive write failure leaves the original legacy wallet intact', async () => {
  const owner = 'TJ-LEGACY2';
  const raw = await legacyPayload(owner);
  const store = new Map([['toojibee-finance-v1:' + owner, raw]]);
  store.set = (key, value) => {
    if(key.includes(':legacy:')) throw new Error('storage_full');
    return Map.prototype.set.call(store, key, value);
  };
  await assert.rejects(() => vault(store).api.open(owner), /storage_full/);
  assert.equal(store.get('toojibee-finance-v1:' + owner), raw);
});
