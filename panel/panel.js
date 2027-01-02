const LABEL = { working: '일하는 중', 'needs-you': '확인 필요', done: '대기 중', idle: '대기 중' }
const $ = (id) => document.getElementById(id)

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

function ago(at) {
  const minutes = Math.floor((Date.now() - at) / 60000)
  if (minutes < 1) return '방금'
  if (minutes < 60) return `${minutes}분 전`
  return minutes < 1440 ? `${Math.floor(minutes / 60)}시간 전` : `${Math.floor(minutes / 1440)}일 전`
}

function length(ms) {
  const minutes = Math.floor(ms / 60000)
  return minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`
}

function lasting(since) {
  const ms = Date.now() - since
  return ms < 60000 ? '방금 시작' : `${length(ms)}째`
}

function stateLine(bot) {
  const parts = [LABEL[bot.state]]
  if (bot.state !== 'working') return bot.at ? [...parts, ago(bot.at)].join(' · ') : parts[0]
  if (bot.since) parts.push(lasting(bot.since))
  if (bot.workers.length) parts.push(`워커 ${bot.workers.length}명`)
  return parts.join(' · ')
}

function card(bot, lead, most) {
  const node = el('button', `card ${bot.state}${lead ? ' lead' : ''}`)
  const face = el('span', 'face')
  if (bot.avatar) {
    const img = el('img')
    img.src = bot.avatar
    img.alt = ''
    img.onerror = () => face.replaceChildren(bot.name[0])
    face.append(img)
  } else face.append(bot.name[0])
  const ring = el('span', 'ring')
  ring.append(face)
  const text = el('span', 'text')
  const work = bot.workers.join(' · ') || bot.task || bot.role
  const name = el('span', 'name', bot.name)
  const model = el('span', 'model muted', bot.model)
  const line = el('span', 'line muted', work)
  const state = el('span', 'state muted', stateLine(bot))
  for (const item of [name, model, line, state]) item.title = item.textContent
  const time = el('span', 'time')
  if (bot.today >= 60000) {
    const bar = el('span', 'bar')
    bar.append(el('i'))
    bar.firstChild.style.width = `${(bot.today / most) * 100}%`
    time.append(el('span', 'today muted', `오늘 ${length(bot.today)}`), bar)
  }
  text.append(name, model, line, state, time)
  node.append(ring, text)
  if (bot.unread) {
    const dot = el('span', 'dot')
    dot.title = '안 읽은 글이 있습니다'
    node.append(dot)
  }
  node.onclick = () => attempt(() => orca.plugin.request('team.open', { workspaceId: bot.workspaceId }), `${bot.name}을(를) 열지 못했습니다`)
  return node
}

function branch(members, most) {
  const ids = new Set(members.map((bot) => bot.slug))
  const children = (slug) => members.filter((bot) => bot.parent === slug)
  function grid(bots) {
    const row = el('div', 'grid')
    for (const bot of bots) {
      const below = children(bot.slug)
      const tile = card(bot, below.length > 0, most)
      if (!below.length) {
        row.append(tile)
        continue
      }
      const subtree = el('div', 'subtree')
      const reports = grid(below)
      reports.classList.add('reports')
      subtree.append(tile, reports)
      row.append(subtree)
    }
    return row
  }
  return grid(members.filter((bot) => !ids.has(bot.parent)))
}

function draw({ lead, groups }) {
  const members = groups.flatMap((group) => group.members)
  const bots = lead ? [lead, ...members] : members
  if (!bots.length) {
    $('count').textContent = ''
    $('team').replaceChildren(el('p', 'muted', '봇이 없습니다. 다른 컴퓨터의 봇을 보려면 그 컴퓨터를 이 Orca에 연결해 주세요.'))
    return
  }
  const working = bots.filter((bot) => bot.state === 'working').length
  const workers = bots.reduce((n, bot) => n + bot.workers.length, 0)
  $('count').textContent = `봇 ${working}명 · 워커 ${workers}명 일하는 중`
  const most = Math.max(...bots.map((bot) => bot.today))
  const tree = el('div', lead ? 'groups connected' : 'groups')
  for (const { title, members } of groups) {
    const group = el('section', 'group')
    const heading = el('h2', '', title)
    group.append(heading)
    if (members.length) group.append(branch(members, most))
    tree.append(group)
  }
  $('team').replaceChildren(...(lead ? [card(lead, true, most), tree] : [tree]))
}

async function attempt(action, failure) {
  try {
    const result = await action()
    $('error').textContent = ''
    return result
  } catch (error) {
    $('error').textContent = `${failure}: ${error.message}`
  }
}

async function refresh() {
  const team = await attempt(() => orca.plugin.request('team.get'), '팀 상태를 읽지 못했습니다')
  if (team) draw(team)
}

// 여러 봇이 한꺼번에 바뀌면 한 번만 다시 읽는다.
let timer
const soon = () => {
  clearTimeout(timer)
  timer = setTimeout(refresh, 400)
}
orca.on('agent.status.changed', soon)
orca.on('workspace.changed', soon)
// 다른 컴퓨터의 봇은 바뀌어도 알림이 오지 않아 자주 다시 읽는다.
setInterval(refresh, 15000)
refresh()
