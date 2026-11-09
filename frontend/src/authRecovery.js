// Recovery grants stay in this tab only. Never store a password or reuse a normal login session.
export const recoveryKey = 'prepmate:recovery-grant'
function valid(grant) {
  const text=(v,min,max)=>typeof v==='string'&&v.length>=min&&v.length<=max
  return !!grant && (text(grant.token_hash,20,1000) && !grant.access_token && !grant.refresh_token || !grant.token_hash && text(grant.access_token,20,10000) && text(grant.refresh_token,10,10000))
}
export function readRecoveryGrant(hash, storage, now = Date.now()) {
  const params = new URLSearchParams((hash || '').replace(/^#/, ''))
  try {
    if (params.has('error') || params.has('error_code')) { storage.removeItem(recoveryKey); return null }
    if (params.get('type') === 'recovery') {
      let grant
      if (params.get('token_hash')) grant = { token_hash: params.get('token_hash') }
      else if (params.get('access_token') && params.get('refresh_token')) grant = { access_token: params.get('access_token'), refresh_token: params.get('refresh_token') }
      if (valid(grant)) {
        const saved = { grant, expires: now + 60 * 60 * 1000 }
        try { storage.setItem(recoveryKey, JSON.stringify(saved)) } catch { /* Memory-only recovery still works. */ }
        return grant
      }
      storage.removeItem(recoveryKey); return null
    }
    if (params.size) { storage.removeItem(recoveryKey); return null }
    const saved = JSON.parse(storage.getItem(recoveryKey))
    if (saved && Number.isFinite(saved.expires) && saved.expires > now && saved.expires <= now + 60 * 60 * 1000 && valid(saved.grant)) return saved.grant
    storage.removeItem(recoveryKey)
  } catch { /* A missing/blocked recovery store never falls back to a normal access token. */ }
  return null
}
