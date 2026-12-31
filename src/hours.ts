// 오늘 일한 시간. 봇 자신과 봇이 맡긴 워커가 일한 구간을 남기고, 겹친 시간은 한 번만 센다.
export type Agent = { slug: string; own: boolean; key: string; working: boolean; since: number; title: string }
export type Span = { slug: string; from: number; to: number; live: boolean }
export type Log = Record<string, Span>

const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0)

export function record(log: Log, agents: Agent[], now: number): Log {
  const next: Log = {}
  const byKey = new Map(agents.map((a) => [a.key, a]))
  for (const [id, span] of Object.entries(log)) {
    if (span.to < midnight(now)) continue
    const agent = byKey.get(id.slice(0, id.lastIndexOf('@')))
    // 끝난 시각을 알면 그때까지, 모르면 마지막으로 본 때까지만 센다.
    const to = span.live && agent && !agent.working ? Math.max(span.from, agent.since) : span.to
    next[id] = { ...span, to, live: false }
  }
  for (const a of agents)
    if (a.working) next[`${a.key}@${a.since}`] = { slug: a.slug, from: a.since, to: now, live: true }
  return next
}

export function today(log: Log, now: number): Map<string, number> {
  const totals = new Map<string, number>()
  const reached = new Map<string, number>()
  for (const { slug, from, to } of Object.values(log).sort((a, b) => a.from - b.from)) {
    const start = Math.max(from, reached.get(slug) ?? midnight(now))
    if (to <= start) continue
    totals.set(slug, (totals.get(slug) ?? 0) + to - start)
    reached.set(slug, to)
  }
  return totals
}

/** 지금 하는 일을 시작한 때. 2분 안에 다시 이어진 일은 같은 일로 본다. */
export function startedAt(log: Log, slug: string): number | null {
  const spans = Object.values(log).filter((s) => s.slug === slug).sort((a, b) => b.to - a.to)
  if (!spans.some((s) => s.live)) return null
  return spans.reduce((start, s) => (s.to >= start - 120000 ? Math.min(start, s.from) : start), spans[0].to)
}
