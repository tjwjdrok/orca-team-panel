// 테스트에 쓰는 가짜 작업 공간. `orca worktree ps`가 주는 모양이다.
const row = (slug: string, displayName: string, status: string, agents: object[] = [], unread = false) => ({
  worktreeId: `folder:${slug}`, displayName, path: `/home/me/.orca/bots/${slug}`, status, unread, lastActivityAt: 1798609000000, agents
})
// Architect는 답을 마쳤고 맡긴 워커와 그 아래 워커가 돈다. 봇과 이어지지 않는 세션은 세지 않는다.
export const rows = [
  row('qa', 'QA', 'inactive'), row('dba', 'DBA', 'done'), row('frontend', 'Frontend', 'done', [], true),
  row('backend', 'Backend', 'done'), row('ai-sub', 'AI Sub', 'done'), row('ai-main', 'AI Main', 'permission'),
  row('architect', 'Architect', 'done', [{ paneKey: 'a', parentPaneKey: null, state: 'done', stateStartedAt: 9 }]),
  row('pm', 'PM', 'working', [{ paneKey: 'p', parentPaneKey: null, state: 'working', stateStartedAt: 7 }]),
  row('boss', '총괄 봇', 'working'), row('other', '다른 봇', 'working'),
  row('ai-expert', 'AI Expert', 'working'), row('junior-codex', 'Junior Codex', 'inactive'),
  { worktreeId: 'w1', displayName: '코드 작업', path: '/home/me/code', status: 'working', agents: [
    { paneKey: 'w', parentPaneKey: 'a', state: 'working', stateStartedAt: 5, taskTitle: '구조 진단' },
    { paneKey: 'x', parentPaneKey: 'w', state: 'working', stateStartedAt: 6, taskTitle: '사례 추적' },
    { paneKey: 'd', parentPaneKey: 'p', state: 'done', stateStartedAt: 3, taskTitle: '끝난 일' },
    { paneKey: 'mine', parentPaneKey: null, state: 'working', stateStartedAt: 1 }
  ] }
]
export const agents = {
  agents: [{ terminalId: null, title: '설계 검토', agent: 'claude', state: 'working', stateStartedAt: 1798609000000 }]
}
