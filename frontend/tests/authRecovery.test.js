import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readRecoveryGrant, recoveryKey } from '../src/authRecovery.js'
const store=()=>{const data=new Map();return {setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)||null,removeItem:k=>data.delete(k)}}
test('recovery grant refreshes in one tab and expires after an hour',()=>{
 const storage=store(),grant={token_hash:'x'.repeat(30)}
 assert.deepEqual(readRecoveryGrant('#type=recovery&token_hash='+grant.token_hash,storage,100),grant)
 assert.deepEqual(readRecoveryGrant('',storage,200),grant)
 assert.equal(readRecoveryGrant('',storage,3600101),null)
})
test('normal sign-in fragments and provider errors clear old recovery grants',()=>{
 for(const hash of ['#access_token='+ 'x'.repeat(30)+'&type=signup','#error_code=otp_expired','#type=recovery&token_hash=short']){
  const storage=store();storage.setItem(recoveryKey,JSON.stringify({grant:{token_hash:'x'.repeat(30)},expires:1000}))
  assert.equal(readRecoveryGrant(hash,storage,100),null);assert.equal(storage.getItem(recoveryKey),null)
 }
})
test('implicit recovery requires both tokens and recovery type',()=>{
 const storage=store(),a='a'.repeat(30),r='r'.repeat(30)
 assert.deepEqual(readRecoveryGrant(`#type=recovery&access_token=${a}&refresh_token=${r}`,storage),{access_token:a,refresh_token:r})
 assert.equal(readRecoveryGrant(`#type=recovery&access_token=${a}`,storage),null)
})
test('blocked tab storage still allows a fresh grant without normal-login fallback',()=>{
 const storage={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}}
 assert.deepEqual(readRecoveryGrant('#type=recovery&token_hash='+'x'.repeat(30),storage),{token_hash:'x'.repeat(30)})
 assert.equal(readRecoveryGrant('',storage),null)
})
