/* Finance cache. Web wallets store their generated unlock secret alongside
   the AES-GCM payload for password-free access. Android uses Keystore. */
const FinanceVault = (function () {
  'use strict';
  const PREFIX = 'toojibee-finance-v1:';
  const ITERATIONS = 210000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let activeUid = null, activeKey = null, activeMode = null, activeSalt = null, activeSecret = null;

  function bytesToB64(bytes) {
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192)
      text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(text);
  }
  function b64ToBytes(text) {
    const raw = atob(text), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }
  function keyName(uid) { return PREFIX + uid; }
  function androidBridge() {
    const bridge = window.ToojibeeAndroid;
    return bridge && typeof bridge.financeSeal === 'function' && typeof bridge.financeOpen === 'function' ? bridge : null;
  }
  function empty() { return { v: 1, currency: 'TOMAN', accounts: [], categories: [], budgets: [], debts: [], transactions: [], pending: [] }; }
  function checkData(data) {
    for (const field of ['recurrences', 'recurrenceHistory', 'cards', 'corrections', 'installmentPlans', 'installmentPayments']) {
      if (data && data.v === 1 && data[field] === undefined) data[field] = [];
      if (!data || !Array.isArray(data[field])) throw new Error('invalid_finance_data');
    }
    if (data && data.v === 1 && data.categories === undefined) data.categories = [];
    if (data && data.v === 1 && data.budgets === undefined) data.budgets = [];
    if (data && data.v === 1 && data.savingsGoals === undefined) data.savingsGoals = [];
    if (data && data.v === 1 && data.savingsMovements === undefined) data.savingsMovements = [];
    if (data && data.v === 1 && data.debts === undefined) data.debts = [];
    if (!data || data.v !== 1 || data.currency !== 'TOMAN' || !Array.isArray(data.accounts)
      || !Array.isArray(data.categories) || !Array.isArray(data.budgets) || !Array.isArray(data.debts)
      || !Array.isArray(data.transactions) || !Array.isArray(data.pending)) throw new Error('invalid_finance_data');
    if (!Array.isArray(data.savingsGoals) || !Array.isArray(data.savingsMovements)) throw new Error('invalid_finance_data');
    return data;
  }
  async function derive(passphrase, salt) {
    if (!crypto || !crypto.subtle) throw new Error('crypto_unavailable');
    if (typeof passphrase !== 'string' || passphrase.length < 8) throw new Error('passphrase_too_short');
    const base = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: ITERATIONS, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  function aad(uid) { return encoder.encode('toojibee-finance-v1:' + uid); }
  let generation = 0, revision = 0;
  function lock() { generation++; activeUid = null; activeKey = null; activeMode = null; activeSalt = null; activeSecret = null; }
  function hasStored(uid) { return !!localStorage.getItem(keyName(uid)); }
  function needsPassphrase(uid) {
    return false;
  }
  async function open(uid, passphrase) {
    if (typeof uid !== 'string' || !uid || uid.length > 100) throw new Error('invalid_owner');
    lock();
    const opened = generation;
    const raw = localStorage.getItem(keyName(uid));
    let sealed = null;
    if (raw) {
      try { sealed = JSON.parse(raw); } catch (e) { throw new Error('invalid_finance_data'); }
      if (!sealed || sealed.v !== 1) throw new Error('invalid_finance_data');
    }
    // Keep a recoverable original before opening a fresh password-free wallet.
    if(sealed && sealed.m === 'web' && !sealed.k && !passphrase){
      localStorage.setItem(keyName(uid) + ':legacy:' + Date.now(), raw);
      sealed = null;
    }
    const bridge = androidBridge();
    const migrateToAndroid = !!bridge && !!sealed && sealed.m === 'web';
    const mode = bridge && !migrateToAndroid ? 'android' : 'web';
    if (sealed && sealed.m !== mode) throw new Error('finance_storage_mode_changed');
    let data;
    if (mode === 'android') {
      if (sealed) {
        const plain = bridge.financeOpen(uid, sealed.c);
        if (!plain) throw new Error('finance_decrypt_failed');
        try { data = checkData(JSON.parse(plain)); } catch (e) { throw new Error('invalid_finance_data'); }
      } else data = empty();
    } else {
      const salt = sealed ? b64ToBytes(sealed.s) : crypto.getRandomValues(new Uint8Array(16));
      const secret = sealed ? (sealed.k || passphrase) : bytesToB64(crypto.getRandomValues(new Uint8Array(32)));
      const key = await derive(secret, salt);
      if (sealed) {
        try {
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(sealed.iv),
            additionalData: aad(uid) }, key, b64ToBytes(sealed.c));
          data = checkData(JSON.parse(decoder.decode(plain)));
        } catch (e) { throw new Error('wrong_passphrase'); }
      } else data = empty();
      if (opened !== generation) throw new Error('finance_locked');
      let selectedKey = key, selectedSalt = salt, selectedSecret = sealed ? sealed.k || null : secret;
      if(sealed && !sealed.k && !bridge){
        selectedSecret = bytesToB64(crypto.getRandomValues(new Uint8Array(32)));
        selectedSalt = crypto.getRandomValues(new Uint8Array(16));
        selectedKey = await derive(selectedSecret, selectedSalt);
      }
      if(opened !== generation) throw new Error('finance_locked');
      activeKey = selectedKey; activeSalt = selectedSalt; activeSecret = selectedSecret;
    }
    activeUid = uid; activeMode = mode;
    if (migrateToAndroid) {
      activeMode = 'android'; activeKey = null; activeSalt = null;
      await save(data); // Replace the old web ciphertext only after successful decryption.
    } else if (!sealed || (mode === 'web' && !sealed.k)) await save(data);
    return data;
  }
  async function save(data) {
    if (!activeUid || !activeMode) throw new Error('finance_locked');
    const generationAtSave = generation, ownerAtSave = activeUid, currentRevision = ++revision;
    checkData(data);
    const plain = JSON.stringify(data);
    let sealed;
    if (activeMode === 'android') {
      const cipher = androidBridge().financeSeal(activeUid, plain);
      if (!cipher) throw new Error('finance_encrypt_failed');
      sealed = { v: 1, m: 'android', c: cipher };
    } else {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv,
        additionalData: aad(activeUid) }, activeKey, encoder.encode(plain));
      sealed = { v: 1, m: 'web', s: bytesToB64(activeSalt), iv: bytesToB64(iv),
        c: bytesToB64(new Uint8Array(cipher)) };
      if(activeSecret) sealed.k = activeSecret;
    }
    if (generation !== generationAtSave) throw new Error('finance_locked');
    if (revision === currentRevision) localStorage.setItem(keyName(ownerAtSave), JSON.stringify(sealed));
  }
  return { open: open, save: save, lock: lock, hasStored: hasStored, needsPassphrase: needsPassphrase,
    isUnlocked: function () { return !!activeUid; }, empty: empty };
})();
