// API 키 보관.
// 윈도우는 운영체제의 보호 기능(safeStorage)을 쓴다.
// 맥은 인증서 없이 서명한 앱이라 새 버전마다 다른 앱으로 보여, 키체인을 쓰면 매번 "키체인 암호" 창이 뜬다.
// 화면이 안 보이는 분에게는 막다른 길이므로, 맥에서는 이 사용자만 읽을 수 있는(0600) 열쇠 파일로 잠근다.
// 애플 개발자 인증서로 서명하게 되면 safeStorage로 되돌린다.
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
exports.makeBox = ({ dir, safeStorage, platform = process.platform }) => {
  const own = platform === 'darwin'; let key;
  const getKey = () => {
    if (key) return key; const f = path.join(dir(), 'lock.bin');
    try { const k = fs.readFileSync(f); if (k.length === 32) return (key = k); } catch {}
    key = crypto.randomBytes(32); fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(f, key, { mode: 0o600 }); fs.chmodSync(f, 0o600); return key;
  };
  return {
    seal(text) {
      if (!own) { if (!safeStorage.isEncryptionAvailable()) throw new Error('안전하게 저장할 수 없습니다'); return { e: safeStorage.encryptString(text).toString('base64') }; }
      const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
      const body = Buffer.concat([c.update(text, 'utf8'), c.final()]); return { f: Buffer.concat([iv, c.getAuthTag(), body]).toString('base64') };
    },
    open(v) {
      try {
        if (!own) return v?.e ? safeStorage.decryptString(Buffer.from(v.e, 'base64')) : null;
        if (!v?.f) return null; const b = Buffer.from(v.f, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', getKey(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
        return d.update(b.subarray(28), undefined, 'utf8') + d.final('utf8');
      } catch { return null; }
    },
  };
};
