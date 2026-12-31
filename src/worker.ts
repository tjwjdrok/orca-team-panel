import { execFile } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { OrcaWorkerApi } from 'orca/worker'
import { type Agent, type Log, record, startedAt, today } from './hours'
import type { Bot, State, Team } from './protocol'
import { LEAD, MEMBERS } from './team'

const BOT_HOME = /[\\/]\.orca[\\/]bots[\\/]([^\\/]+)[\\/]?$/
// Orca 앱의 자원 폴더. 앱이 알려 주지 않으면 기본 설치 위치로 본다.
const resources = () =>
  (process as { resourcesPath?: string }).resourcesPath ||
  (process.platform === 'win32' ? join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Orca', 'resources') : '/Applications/Orca.app/Contents/Resources')
const orcaCli = () => process.env.ORCA_CLI_COMMAND || join(resources(), 'bin', process.platform === 'win32' ? 'orca.exe' : 'orca')
const run = promisify(execFile)
const STATES: Record<string, State> = { working: 'working', permission: 'needs-you', done: 'done' }

async function readTeam(orca: OrcaWorkerApi): Promise<Team> {
  const [{ workspaces }, { agents, log, hours }] = await Promise.all([orca.host.call('workspace.list', { includeStatus: true }), readWork(orca)])
  const team = new Map(MEMBERS.map((m) => [m.slug, m]))
  const bots = new Map<string, Bot>()
  await Promise.all(
    workspaces.map(async (w) => {
      const slug = w.kind === 'folder' ? BOT_HOME.exec(w.path)?.[1] : undefined
      if (!slug) return
      const own = STATES[w.status?.state ?? ''] ?? 'idle'
      const busy = agents.filter((a) => a.slug === slug && a.working)
      const workers = busy.filter((a) => !a.own).map((a) => a.title)
      // 워커에게 맡기고 기다리는 봇도 일하는 중이다.
      const state = own !== 'needs-you' && workers.length ? 'working' : own
      bots.set(slug, {
        workspaceId: w.id,
        slug,
        name: w.name,
        role: team.get(slug)?.role ?? '',
        state,
        unread: w.status?.unread ?? false,
        at: w.status?.lastActivityAt ?? null,
        avatar: await avatarOf(w.path, (team.get(slug) ?? LEAD).avatar),
        since: state === 'working' && busy.length ? startedAt(log, slug) : null,
        today: hours.get(slug) ?? 0,
        workers,
        task: own === 'working' && !workers.length ? await currentTask(orca, w.id) : null
      })
    })
  )
  const pick = (slug: string) => {
    const bot = bots.get(slug)
    bots.delete(slug)
    return bot ? [bot] : []
  }
  const listed = MEMBERS.flatMap((m) => pick(m.slug))
  // 총괄은 목록에 없는 봇이다. 나중에 봇이 늘어도 바뀌지 않게 처음 찾은 봇을 적어 둔다.
  const saved = await orca.storage.get('lead')
  const found = bots.get(String(saved)) ?? [...bots.values()][0]
  if (found && found.slug !== saved) await orca.storage.set('lead', found.slug)
  const lead = found ? { ...pick(found.slug)[0], role: LEAD.role } : null
  const members = [...listed, ...bots.values()]
  // 일하는 봇, 확인이 필요한 봇, 나머지 차례. 같은 상태끼리는 정한 순서를 지킨다.
  const rank = (b: Bot) => (b.state === 'working' ? 0 : b.state === 'needs-you' ? 1 : 2)
  return { lead, members: members.sort((a, b) => rank(a) - rank(b)) }
}

/** 봇이 고른 기본 그림. 다른 컴퓨터의 봇은 설정을 읽을 수 없어 목록에 적힌 그림을 쓴다. */
async function avatarOf(home: string, listed: string): Promise<string | null> {
  const chosen = await readFile(join(home, 'bot.json'), 'utf8').then((text) => String(JSON.parse(text).avatar), () => `mascot:${listed}`)
  const id = /^mascot:([A-Z][0-9])$/.exec(chosen)?.[1]
  return id ? picture(id) : null
}

const pictures = new Map<string, string>()

/** 설치된 Orca 앱에 든 봇 그림. 없으면 패널이 이름 첫 글자를 보인다. */
async function picture(id: string): Promise<string | null> {
  try {
    if (!pictures.has(id)) {
      const folder = join(resources(), 'app.asar.unpacked', 'out', 'renderer', 'assets')
      const file = (await readdir(folder)).find((f) => f.startsWith(`${id}-`) && f.endsWith('.webp') && !/-(rim|cut)-/.test(f))
      if (!file) return null
      pictures.set(id, `data:image/webp;base64,${(await readFile(join(folder, file))).toString('base64')}`)
    }
    return pictures.get(id) ?? null
  } catch {
    return null
  }
}

/** 봇과, 봇이 맡긴 워커들. 워커는 부모를 따라 올라가 맡긴 봇을 찾는다. */
export function teamAgents(rows: any[]): Agent[] {
  const all = new Map<string, { agent: any; slug?: string }>()
  for (const row of rows)
    for (const agent of row.agents ?? []) all.set(agent.paneKey, { agent, slug: BOT_HOME.exec(row.path)?.[1] })
  return [...all.values()].flatMap((start) => {
    let node: typeof start | undefined = start
    const seen = new Set<unknown>()
    while (node && !node.slug && !seen.has(node)) {
      seen.add(node)
      node = all.get(node.agent.parentPaneKey)
    }
    const { agent } = start
    return node?.slug
      ? [{ slug: node.slug, own: node === start, key: agent.paneKey, working: agent.state === 'working', since: agent.stateStartedAt, title: agent.taskTitle ?? '코드 작업' }]
      : []
  })
}

async function ask(...args: string[]): Promise<any> {
  const { stdout } = await run(orcaCli(), [...args, '--json'], { timeout: 8000, maxBuffer: 32 * 1024 * 1024, windowsHide: true })
  return JSON.parse(stdout).result
}

/** 이 컴퓨터와, 여기 연결해 둔 다른 컴퓨터의 봇과 워커. 꺼져 있는 컴퓨터는 건너뛴다. */
export async function readAgents(): Promise<Agent[]> {
  const { environments } = await ask('environment', 'list')
  const hosts = ['local', ...environments.map((e: { id: string }) => e.id)]
  const answers = await Promise.allSettled(hosts.map((host) => ask('worktree', 'ps', '--environment', host)))
  const read = answers.flatMap((a) => (a.status === 'fulfilled' ? [teamAgents(a.value.worktrees)] : []))
  if (!read.length) throw (answers[0] as PromiseRejectedResult).reason
  return read.flat()
}

type Work = { agents: Agent[]; log: Log; hours: Map<string, number> }
let last: Promise<unknown> = Promise.resolve()

/** 지금 상태를 읽고 오늘 기록에 더한다. 기록이 서로 덮이지 않게 한 번에 하나씩 한다. */
function readWork(orca: OrcaWorkerApi): Promise<Work> {
  const next = last.then(async () => {
    const now = Date.now()
    const log = ((await orca.storage.get('log')) ?? {}) as Log
    try {
      const agents = await readAgents()
      const updated = record(log, agents, now)
      await orca.storage.set('log', updated)
      return { agents, log: updated, hours: today(updated, now) }
    } catch (error) {
      // 읽지 못하면 봇 자신의 상태와 지금까지의 기록만 보여 준다.
      orca.log(`상태를 읽지 못함: ${error}`)
      return { agents: [], log, hours: today(log, now) }
    }
  })
  last = next.catch(() => {})
  return next
}

async function currentTask(orca: OrcaWorkerApi, workspaceId: string): Promise<string | null> {
  try {
    const { agents } = await orca.host.call('agents.list', { workspaceId })
    const agent = agents.find((a) => a.state === 'working')
    return agent?.task?.title ?? agent?.title ?? null
  } catch {
    // 제목을 못 읽어도 상태는 보여 준다.
    return null
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  // 패널이 닫혀 있어도 시간을 남긴다. 잇따라 바뀌면 한 번만 읽는다.
  let soon: Promise<unknown> | null = null
  orca.events.on('agent.status.changed', async () => {
    soon ??= new Promise((done) => setTimeout(done, 1000)).then(() => {
      soon = null
      return readWork(orca)
    })
    await soon
  })
  orca.panels.handle('team.get', () => readTeam(orca))
  orca.panels.handle('team.open', ({ workspaceId }) => orca.host.call('workspace.open', { workspaceId }))
}
