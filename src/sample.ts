// 확인과 테스트에 쓰는 가짜 작업 공간.
const row = (slug: string, name: string, state: string, unread = false) => ({
  id: `folder:${slug}`, kind: 'folder', name, project: 'Bots', path: `/home/me/.orca/bots/${slug}`, branch: null,
  hostId: 'local', status: { state, unread, terminalCount: 0, lastActivityAt: 1798609000000 }
})
export const workspaces = {
  truncated: false,
  workspaces: [
    row('qa', 'QA', 'inactive'), row('dba', 'DBA', 'done'), row('frontend', 'Frontend', 'done', true),
    row('backend', 'Backend', 'done'), row('ai-sub', 'AI Sub', 'done'), row('ai-main', 'AI Main', 'permission'),
    row('architect', 'Architect', 'working'), row('pm', 'PM', 'done', true),
    row('boss', '총괄 봇', 'working'), row('other', '다른 봇', 'done'),
    { id: 'w1', kind: 'worktree', name: '코드 작업', path: '/home/me/code', branch: 'main', hostId: 'local' }
  ]
}
// Architect는 답을 마쳤고 맡긴 워커와 그 아래 워커가 돈다. 봇과 이어지지 않는 세션은 세지 않는다.
export const processes = [
  { path: '/home/me/.orca/bots/architect', agents: [{ paneKey: 'a', parentPaneKey: null, state: 'done', stateStartedAt: 9 }] },
  { path: '/home/me/.orca/bots/pm', agents: [{ paneKey: 'p', parentPaneKey: null, state: 'working', stateStartedAt: 7 }] },
  { path: '/home/me/code', agents: [
    { paneKey: 'w', parentPaneKey: 'a', state: 'working', stateStartedAt: 5, taskTitle: '구조 진단' },
    { paneKey: 'x', parentPaneKey: 'w', state: 'working', stateStartedAt: 6, taskTitle: '사례 추적' },
    { paneKey: 'd', parentPaneKey: 'p', state: 'done', stateStartedAt: 3, taskTitle: '끝난 일' },
    { paneKey: 'mine', parentPaneKey: null, state: 'working', stateStartedAt: 1 }
  ] }
]
export const agents = {
  agents: [{ terminalId: null, title: '설계 검토', agent: 'claude', state: 'working', stateStartedAt: 1798609000000 }]
}
