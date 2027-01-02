import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { record, startedAt, today } from './hours'
import { label } from './model'
import { agents, rows } from './sample'
import * as main from './worker'

/** 컴퓨터마다 정한 답을 주는 가짜 orca 명령. 답이 없는 컴퓨터는 꺼진 것으로 본다. */
function fakeOrca(hosts: Record<string, object[]>, environments: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'team-panel-'))
  const cli = join(dir, 'orca')
  writeFileSync(join(dir, 'list.json'), JSON.stringify({ result: { environments: environments.map((id) => ({ id })) } }))
  for (const [id, worktrees] of Object.entries(hosts)) writeFileSync(join(dir, `${id}.json`), JSON.stringify({ result: { worktrees } }))
  writeFileSync(cli, `#!/bin/sh\n[ "$1" = environment ] && exec cat "${dir}/list.json"\nexec cat "${dir}/$4.json"\n`)
  chmodSync(cli, 0o755)
  process.env.ORCA_CLI_COMMAND = cli
}

test('연결된 컴퓨터의 봇을 보이고, 상태와 무관하게 정해진 팀과 차례에 배치한다', async () => {
  fakeOrca({ local: [], office: rows }, ['office', 'off'])
  const worker = await mountWorker(main, { host: mockHost({ results: { 'agents.list': agents } }) })
  const team = await worker.request('team.get')
  assert.equal(team.lead?.name, '총괄 봇')
  assert.equal(team.lead?.workspaceId, 'folder:boss')
  assert.deepEqual(team.groups.map(({ title, members }) => [title, members.map((bot) => bot.name)]), [
    ['기획·설계', ['PM', 'Architect']], ['AI 개발', ['AI Main', 'AI Sub', 'AI Expert']],
    ['서비스 개발', ['Backend', 'Frontend', 'DBA']], ['검증', ['QA']],
    ['지원', ['Junior Codex']], ['그 밖', ['다른 봇']]
  ])
  const [planning, ai] = team.groups
  assert.equal(planning.members[0].task, '설계 검토')
  assert.deepEqual(planning.members[1].workers, ['구조 진단', '사례 추적'])
  assert.equal(ai.members[0].state, 'needs-you')
  assert.equal(ai.members[2].parent, ai.members[0].slug)
  await worker.deactivate()
})

test('업로드한 사진을 기본 팀 사진보다 먼저 쓴다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'team-portrait-'))
  const home = join(dir, '.orca', 'bots', 'pm')
  const row = { ...rows.find((entry) => entry.worktreeId === 'folder:pm'), path: home }
  const uploaded = 'data:image/png;base64,dGVzdA=='
  fakeOrca({ local: [row] }, [])
  mkdirSync(home, { recursive: true })
  const worker = await mountWorker(main)
  try {
    writeFileSync(join(home, 'bot.json'), JSON.stringify({ avatar: uploaded }))
    assert.equal((await worker.request('team.get')).groups[0].members[0].avatar, uploaded)
    writeFileSync(join(home, 'bot.json'), JSON.stringify({ avatar: 'mascot:F1' }))
    assert.ok((await worker.request('team.get')).groups[0].members[0].avatar?.startsWith('data:image/jpeg;base64,'))
  } finally {
    await worker.deactivate()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('모델 id를 읽기 쉬운 이름으로 쓴다', () => {
  assert.equal(label({ model: 'claude-opus-5-6', effort: 'high' }), 'Opus 5.6 · high')
  assert.equal(label({ model: 'claude-haiku-4-5-20251001' }), 'Haiku 4.5')
  assert.equal(label({ model: 'gpt-6.2-sol', effort: 'medium' }), 'GPT-6.2 Sol · medium')
  assert.equal(label({ model: 'new-model' }), 'new-model')
})

test('봇이 하나도 없는데 못 읽은 컴퓨터가 있으면 까닭을 알린다', async () => {
  fakeOrca({ local: [] }, ['off'])
  await assert.rejects(main.readRows())
  fakeOrca({ local: [] }, [])
  assert.deepEqual(await main.readRows(), [])
})

test('도는 워커를 맡긴 봇에 붙인다', () => {
  const working = main.teamAgents(rows).filter((a) => a.working)
  assert.deepEqual(working.map((a) => [a.slug, a.own, a.since, a.title]), [
    ['pm', true, 7, '코드 작업'], ['architect', false, 5, '구조 진단'], ['architect', false, 6, '사례 추적']
  ])
})

test('오늘 일한 시간은 겹치면 한 번만, 어제 몫은 빼고, 끝난 시각까지만 센다', () => {
  const day = new Date(2026, 11, 30).getTime()
  const min = (n: number) => day + n * 60000
  const agent = (key: string, working: boolean, since: number) => ({ slug: 'pm', own: true, key, working, since, title: '' })
  let log = record({}, [agent('a', true, min(-30)), agent('b', true, min(5))], min(10))
  assert.equal(today(log, min(10)).get('pm'), 10 * 60000)
  // a는 12분에 끝났고 b는 사라졌다. 60분에 뒤늦게 봐도 12분까지만 센다.
  log = record(log, [agent('a', false, min(12))], min(60))
  assert.equal(today(log, min(60)).get('pm'), 12 * 60000)
  assert.equal(startedAt(log, 'pm'), null)
  log = record(log, [agent('a', true, min(70))], min(75))
  assert.equal(startedAt(log, 'pm'), min(70))
  assert.equal(today(log, min(75)).get('pm'), 17 * 60000)
  // 75분에 멈췄다 76분에 이어지면 70분부터 하던 일이다.
  const resumed = record(log, [agent('a', true, min(76))], min(80))
  assert.equal(startedAt(resumed, 'pm'), min(70))
  assert.deepEqual(record(log, [], min(24 * 60 + 90)), {})
})
