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
  const wide = lead || bot.state === 'working'
  const node = el('button', `card ${bot.state}${wide ? ' wide' : ''}${lead ? ' lead' : ''}`)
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
  text.append(el('div', 'name', bot.name), ...(bot.workers.length ? bot.workers : [bot.task || bot.role]).map((t) => el('div', 'line muted', t)))
  text.append(el('div', 'state muted', stateLine(bot)))
  if (bot.today >= 60000) {
    const bar = el('div', 'bar')
    bar.append(el('i'))
    bar.firstChild.style.width = `${(bot.today / most) * 100}%`
    text.append(el('div', 'today muted', `오늘 ${length(bot.today)}`), bar)
  }
  node.append(ring, text)
  if (bot.unread) {
    const dot = el('span', 'dot')
    dot.title = '안 읽은 글이 있습니다'
    node.append(dot)
  }
  node.onclick = () => attempt(() => orca.plugin.request('team.open', { workspaceId: bot.workspaceId }), `${bot.name}을(를) 열지 못했습니다`)
  return node
}

function draw({ lead, members }) {
  const working = members.filter((b) => b.state === 'working').length
  const workers = [lead, ...members].reduce((n, b) => n + (b?.workers.length ?? 0), 0)
  $('count').textContent = `봇 ${working}명 · 워커 ${workers}명 일하는 중`
  // 막대는 오늘 가장 오래 일한 팀원을 꽉 찬 것으로 본다.
  const most = Math.max(...members.map((b) => b.today))
  const parts = []
  if (lead) parts.push(card(lead, true, Math.max(most, lead.today)))
  const grid = el('div', 'grid')
  grid.append(...members.map((b) => card(b, false, most)))
  parts.push(el('h2', '', '팀원'), grid)
  if (!lead && !members.length) parts.splice(0, parts.length, el('p', 'muted', '봇이 없습니다. 다른 컴퓨터의 봇을 보려면 그 컴퓨터를 이 Orca에 연결해 주세요.'))
  $('team').replaceChildren(...parts)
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
