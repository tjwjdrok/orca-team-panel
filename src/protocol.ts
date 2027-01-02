// 패널과 워커의 약속.
export type State = 'working' | 'needs-you' | 'done' | 'idle'
export type Bot = {
  workspaceId: string
  slug: string
  name: string
  role: string
  parent: string | null
  model?: string
  state: State
  unread: boolean
  /** 마지막으로 움직인 때(ms). 모르면 null. */
  at: number | null
  /** 프로필 그림(data URL). 없으면 null. */
  avatar: string | null
  /** 이번 일을 시작한 때(ms). 일하는 중이 아니거나 모르면 null. */
  since: number | null
  /** 오늘 일한 시간(ms). 워커가 일한 시간도 들어가고, 겹친 시간은 한 번만 센다. */
  today: number
  /** 이 봇이 맡겨서 지금 돌고 있는 워커들의 일 제목. */
  workers: string[]
  /** 봇이 직접 하는 일의 제목. 없으면 null. */
  task: string | null
}
export type Team = { lead: Bot | null; groups: { title: string; members: Bot[] }[] }

declare module 'orca' {
  interface PluginRequests {
    'team.get': { output: Team }
    'team.open': { input: { workspaceId: string }; output: { opened: boolean } }
  }
}
