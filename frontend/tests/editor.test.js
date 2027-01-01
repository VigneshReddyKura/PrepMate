import test from 'node:test'
import assert from 'node:assert/strict'
import {editKey} from '../src/editor.js'

const press=(key,text,shift=false)=>{
  // | marks the caret, or both ends of a selection.
  const from=text.indexOf('|'),to=text.lastIndexOf('|')
  const clean=text.replaceAll('|','')
  const next=editKey(key,shift,clean,from,to===from?from:to-1)
  return next&&next.text.slice(0,next.from)+'|'+next.text.slice(next.from,next.to)+(next.to>next.from?'|':'')+next.text.slice(next.to)
}

test('Enter keeps the indent, adds one after a colon and removes one after return',()=>{
  assert.equal(press('Enter','def solve(a):|'),'def solve(a):\n    |')
  assert.equal(press('Enter','    for x in a:  # each|'),'    for x in a:  # each\n        |')
  assert.equal(press('Enter','    n = 1|'),'    n = 1\n    |')
  assert.equal(press('Enter','        return n|\nx'),'        return n\n    |\nx')
  assert.equal(press('Enter','n = 1|'),null)
})
test('Tab indents lines and Shift+Tab undoes it',()=>{
  assert.equal(press('Tab','a|b'),'a    |b')
  assert.equal(press('Tab','|a\n\nb|'),'    |a\n\n    b|')
  assert.equal(press('Tab','    |a\n      b|',true),'|a\n  b|')
  assert.equal(press('Tab','  a|',true),'a|')
  assert.equal(press('Tab','x\n|a',true),'x\n|a')
})
test('Backspace in the indent removes one level',()=>{
  assert.equal(press('Backspace','        |n'),'    |n')
  assert.equal(press('Backspace','      |n'),'    |n')
  assert.equal(press('Backspace','  a|'),null)
  assert.equal(press('Backspace','|a'),null)
  assert.equal(press('a','|'),null)
})
