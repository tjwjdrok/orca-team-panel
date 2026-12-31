import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { record, startedAt, today } from './hours'
import { agents, processes, workspaces } from './sample'
import * as main from './worker'

test('총괄을 따로 두고, 일하는 봇과 확인이 필요한 봇을 위로 올리고, 봇이 아닌 작업 공간은 뺀다', async () => {
  process.env.ORCA_CLI_COMMAND = '/usr/bin/false'
  const host = mockHost({ results: { 'workspace.list': workspaces, 'agents.list': agents } })
  const worker = await mountWorker(main, { host })
  const team = await worker.request('team.get')
  assert.equal(team.lead?.name, '총괄 봇')
  assert.deepEqual(team.members.map((b) => b.name), ['Architect', 'AI Main', 'PM', 'AI Sub', 'Backend', 'Frontend', 'DBA', 'QA', '다른 봇'])
  assert.equal(team.members[0].task, '설계 검토')
  assert.equal(team.members[1].state, 'needs-you')
  await worker.deactivate()
})

test('도는 워커를 맡긴 봇에 붙인다', () => {
  const working = main.teamAgents(processes).filter((a) => a.working)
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

test('연결된 다른 컴퓨터의 봇도 읽고, 꺼져 있는 컴퓨터는 건너뛴다', async () => {
  const cli = join(mkdtempSync(join(tmpdir(), 'team-panel-')), 'orca')
  const away = JSON.stringify({ result: { worktrees: processes } })
  writeFileSync(cli, `#!/bin/sh
case "$*" in
  "environment list --json") echo '{"result":{"environments":[{"id":"office"},{"id":"off"}]}}' ;;
  *"--environment local --json") echo '{"result":{"worktrees":[]}}' ;;
  *"--environment office --json") echo '${away}' ;;
  *) exit 1 ;;
esac
`)
  chmodSync(cli, 0o755)
  process.env.ORCA_CLI_COMMAND = cli
  assert.deepEqual(await main.readAgents(), main.teamAgents(processes))
})
