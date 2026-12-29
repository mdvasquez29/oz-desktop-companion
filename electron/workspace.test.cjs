const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { openWorkspace } = require('./workspace.cjs')
const { valid } = require('./validation.cjs')

test('recording email flow is labeled and never contacts a provider', async t => {
  const {workspace:w} = fixture(t,true,()=>assert.fail('network'))
  await w.answer('My name is Alex')
  assert.match(await w.answer('Hi Oz'),/Hi Alex/)
  await w.answer('My name is Taylor')
  assert.match(await w.answer('Hi Oz'),/Hi Taylor/)
  assert.match(await w.answer('Check connections'),/simulated/)
  assert.match(await w.answer('Check my inbox'),/SIMULATED INBOX/)
  assert.match(await w.answer('Suggest a reply to email 1'),/Not AI-generated/)
  assert.match(await w.answer('Suggest a reply to email 1'),/Taylor/)
  assert.match(await w.answer('Send it'),/no email was sent/)
  await w.answer('Remember that my recording project is called Aurora')
  assert.match(await w.answer('What do you remember about Aurora?'),/Aurora/)
})

test('help describes actual capabilities and the active mode honestly', async t => {
  const {workspace: demo} = fixture(t, true)
  const {workspace: local} = fixture(t, false)
  assert.match(await demo.answer('Oz help'), /fictional/)
  assert.match(await demo.answer('What can you do?'), /Oz dance/)
  assert.match(await local.answer('help'), /Local mode/)
  assert.doesNotMatch(await local.answer('help'), /You’re in Demo mode/)
})

test('color preference recall survives closing and reopening the workspace', async t => {
  const { workspace, file } = fixture(t, false)
  await workspace.answer('Remember that I like purple')
  // Close every SQLite connection before reopening: a real storage restart.
  workspace.close()
  const reopened = openWorkspace(file, false)
  try {
    assert.match(await reopened.answer('What is my favorite color?'), /purple/)
    assert.match(await reopened.answer('What is my favourite colour?'), /purple/)
  } finally { reopened.close() }
})

function fixture(t, demo, provider) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-test-'))
  const file = path.join(directory, 'test.sqlite')
  const workspace = openWorkspace(file, demo, provider)
  t.after(() => {
    try { workspace.close() } catch { /* already closed by restart test */ }
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, {force:true})
    fs.rmdirSync(directory)
  })
  return { workspace, file }
}

test('demo is synthetic and cannot invoke a model or a live account', async t => {
  const { workspace: w } = fixture(t, true, () => assert.fail('unexpected model call'))
  assert.match(await w.answer('Brief me'), /Simulated inbox/)
  assert.match(await w.answer('What is my name?'), /Alex/)
  assert.match(await w.answer('show my calendar'), /Simulated/)
  assert.match(await w.answer('create a calendar event'), /disabled/)
  assert.match(await w.answer('/gemini hi'), /offline/)
  assert.match(await w.answer('/local hi'), /offline/)
  assert.equal(w.tasks.list('tasks').length, 2)
})

test('fresh local profile and explicit single-turn model routing', async t => {
  const calls = []
  const { workspace: w } = fixture(t, false, (...args) => { calls.push(args); return 'stub' })
  assert.equal(w.tasks.list('tasks').length, 0)
  assert.equal(w.notes.list().length, 0)
  assert.match(await w.answer("What's my name?"), /haven't taught/)
  await w.answer('Remember that the gallery is pink')
  await w.answer('What is a mammal?')
  assert.equal(calls.length,0)
  await w.answer('/gemini explain color')
  assert.deepEqual(calls, [['gemini','explain color',undefined]])
})

test('demo seed runs only once; teaching and changes survive reopening', async t => {
  const {workspace: w, file} = fixture(t,true)
  await w.answer('If I say opening night, say Welcome')
  w.tasks.complete(w.tasks.list('tasks')[0].id)
  const next = openWorkspace(file, true)
  try {
    assert.equal(await next.answer('opening night'), 'Welcome')
    assert.equal(next.tasks.list('tasks').length, 1)
    assert.equal(next.notes.list().length, 1)
  } finally { next.close() }
})

test('natural reminder is scheduled and delivered only once', async t => {
  const {workspace: w} = fixture(t,true)
  await w.answer('Hey Oz, remind me in two minutes to check the proof')
  const later = new Date(Date.now()+180000)
  const due = w.tasks.dueReminders(later)
  assert.equal(due.length,1)
  w.tasks.markReminderDelivered(due[0].id)
  assert.equal(w.tasks.dueReminders(later).length,0)
})

test('reject malformed or unknown IPC requests', () => {
  assert.equal(valid('oz:chat',{message:'a'.repeat(4001)}),false)
  assert.equal(valid('oz:tasks:action',{action:'create',title:'a',dueDate:'2026-02-30'}),false)
  assert.equal(valid('oz:notes:action',{action:'delete',id:'*'}),false)
  assert.equal(valid('oz:unknown',{}),false)
  assert.equal(valid('oz:creature-drag',{phase:'move',screenX:Infinity,screenY:0}),false)
})
