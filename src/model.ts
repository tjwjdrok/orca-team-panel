import { open, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

// 봇이 마지막으로 답할 때 쓴 모델과 생각 깊이. 세션 기록에서 이 둘만 꺼내고 나머지는 남기지 않는다.
const CHUNK = 1024 * 1024
type Found = { model: string; effort?: string }
const seen = new Map<string, { size: number; found: Found | null }>()
const homes = new Map<string, string>()

/** 기록 한 줄에서 모델을 꺼낸다. Claude는 답마다, Codex는 차례(turn_context)마다 적는다. */
function pick(line: string): Found | null {
  if (!/"type":"(assistant|turn_context)"/.test(line)) return null
  try {
    const row = JSON.parse(line)
    const found = row.type === 'turn_context' ? row.payload : row.type === 'assistant' ? { model: row.message?.model, effort: row.effort } : null
    return found?.model && !found.model.startsWith('<') ? { model: found.model, effort: found.effort } : null
  } catch {
    return null
  }
}

/** 끝에서부터 거슬러 찾는다. 한 번 읽은 곳은 다시 읽지 않는다. */
async function lastModel(path: string): Promise<Found | null> {
  const { size } = await stat(path)
  const before = seen.get(path)
  if (before?.size === size) return before.found
  const floor = before && before.size < size ? before.size : 0
  const file = await open(path)
  try {
    let found: Found | null = null
    let rest = Buffer.alloc(0)
    for (let end = size; end > floor && !found; ) {
      const start = Math.max(floor, end - CHUNK)
      const part = Buffer.alloc(end - start)
      await file.read(part, 0, part.length, start)
      const block = Buffer.concat([part, rest])
      // 맨 앞 줄은 잘렸을 수 있어 다음 덩어리에 붙인다.
      const cut = start > floor ? block.indexOf(10) + 1 : 0
      rest = start > floor && !cut ? block : block.subarray(0, cut)
      if (start === floor || cut) found = block.subarray(cut).toString('utf8').split('\n').reverse().map(pick).find(Boolean) ?? null
      end = start
    }
    found ??= floor ? (before?.found ?? null) : null
    seen.set(path, { size, found })
    return found
  } finally {
    await file.close()
  }
}

async function newest(folder: string, mine: (path: string) => Promise<boolean>): Promise<string | null> {
  const names = await readdir(folder, { recursive: true }).catch(() => [] as string[])
  const files = await Promise.all(names.filter((n) => n.endsWith('.jsonl')).map(async (n) => ({ path: join(folder, n), at: (await stat(join(folder, n))).mtimeMs })))
  for (const { path } of files.sort((a, b) => b.at - a.at)) if (await mine(path)) return path
  return null
}

async function homeOf(path: string): Promise<string> {
  const known = homes.get(path)
  if (known !== undefined) return known
  const file = await open(path)
  try {
    const head = Buffer.alloc(4096)
    const { bytesRead } = await file.read(head, 0, head.length, 0)
    const home = /"cwd":("(?:[^"\\]|\\.)*")/.exec(head.toString('utf8', 0, bytesRead))?.[1]
    homes.set(path, home ? JSON.parse(home) : '')
    return homes.get(path)!
  } finally {
    await file.close()
  }
}

/** claude-opus-5-6 → Opus 5.6, gpt-6.2-sol → GPT-6.2 Sol */
export function label({ model, effort }: Found): string {
  const title = (word: string) => word[0].toUpperCase() + word.slice(1)
  const [, family, version] = /^claude-([a-z]+)-(\d+(?:-\d{1,2})?)(?:-|$)/.exec(model) ?? []
  const gpt = /^gpt-([^-]+)-?(.*)$/.exec(model)
  const name = family ? `${title(family)} ${version.replace('-', '.')}` : gpt ? `GPT-${gpt[1]} ${gpt[2].split('-').filter(Boolean).map(title).join(' ')}`.trim() : model
  return effort ? `${name} · ${effort}` : name
}

/** 이 컴퓨터에 기록이 없는 봇은 빈 글자다. */
export async function modelOf(home: string, agent: string): Promise<string> {
  try {
    const path = agent === 'codex'
      ? await newest(join(homedir(), '.codex', 'sessions'), async (p) => (await homeOf(p)) === home)
      : await newest(join(homedir(), '.claude', 'projects', home.replace(/[^a-zA-Z0-9]/g, '-')), async (p) => !/[\\/]subagents[\\/]/.test(p))
    const found = path ? await lastModel(path) : null
    return found ? label(found) : ''
  } catch {
    return ''
  }
}
