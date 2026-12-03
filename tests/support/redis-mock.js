const values = new Map();

const redis = {
  status: 'ready',
  async connect() { this.status = 'ready'; return 'OK'; },
  async set(key, value, expiryMode, seconds) {
    values.set(key, { value, expiresAt: expiryMode === 'EX' ? Date.now() + Number(seconds) * 1000 : null });
    return 'OK';
  },
  async get(key) {
    const entry = values.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) { values.delete(key); return null; }
    return entry.value;
  },
  async del(key) { return values.delete(key) ? 1 : 0; },
  async flushdb() { values.clear(); return 'OK'; },
  async ping() { return 'PONG'; },
  async quit() { this.status = 'end'; return 'OK'; },
};

module.exports = redis;
