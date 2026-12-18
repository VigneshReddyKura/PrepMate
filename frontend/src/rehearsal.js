import { draftKey } from './interview'

let rehearsal
const owner = () => draftKey(localStorage.getItem('access_token') || '', 'pitch')

export function preparePitch(text) {
  const id = crypto.randomUUID()
  rehearsal = { id, owner: owner(), text, expires: Date.now() + 1800000 }
  return id
}

export function readPitch(id) {
  return id && rehearsal?.id === id && rehearsal.owner && rehearsal.owner === owner() &&
    Date.now() < rehearsal.expires ? rehearsal.text : ''
}
