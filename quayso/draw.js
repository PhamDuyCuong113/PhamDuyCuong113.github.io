const $ = selector => document.querySelector(selector)
const isControl = location.hash === '#control'
const port = createRoomPort(isControl)
addEventListener('hashchange', () => {
  if (isControl !== (location.hash === '#control')) location.reload()
})
if (isControl) controlScreen()
else drawScreen()
port.mount()

function controlScreen() {
  document.title = 'Điều khiển quay số'
  $('main').replaceChildren($('#panel').content.cloneNode(true))
  const submit = $('.spin')
  const cancel = $('#cancel')
  const editor = $('#editor')
  const count = $('#count')
  const save = $('#save')
  let state, editRevision, editSession, saving = false
  let revision
  function expand(open) {
    editor.hidden = !open
    count.readOnly = open
    submit.setAttribute('aria-expanded', String(open))
    if (!open) submit.focus()
  }
  function lock() {
    submit.disabled = cancel.disabled = save.disabled = true
    for (const button of $('#queue').querySelectorAll('button')) button.disabled = true
  }
  lock()
  function disconnect() {
    lock()
    if (port.remote || !state) {
      $('#scope').textContent = ''
      $('#pending').hidden = true
      $('#queue').replaceChildren()
      if (!editor.hidden) expand(false)
      $('#rows').replaceChildren()
      $('.result small').textContent = 'Lượt quay số tiếp theo'
    }
    $('strong').textContent = port.remote ? 'Đang kết nối…' : 'Chưa kết nối'
    $('p').textContent = port.remote ? '' : $('#pair') ? 'Nhập mã phòng từ máy tính hoặc mở trang quay số ở tab khác.' : 'Hãy mở trang quay số trong một tab khác của cùng trình duyệt.'
  }
  let session, timeout, lastSeen = Date.now()
  function connect() {
    port.postMessage({type: 'connect'})
  }
  function send(action, index, values) {
    lock()
    saving = action === 'set'
    port.postMessage({type: 'command', session, action, index, revision, values})
    clearTimeout(timeout)
    timeout = setTimeout(disconnect, 4000)
  }
  port.onmessage = ({data}) => {
    if (data.type === 'leaving' && session === data.session) {
      session = revision = undefined
      disconnect()
      connect()
      return
    }
    if (data.type === 'reset') {
      state = undefined
      saving = false
      session = revision = undefined
      clearTimeout(timeout)
      disconnect()
      return
    }
    if (data.type !== 'state' && data.type !== 'pulse') return
    if (!port.remote && session && data.session !== session) return
    lastSeen = Date.now()
    if (data.type === 'pulse') {
      if (!session) connect()
      return
    }
    if (port.remote && session !== data.session) revision = undefined
    session = data.session
    clearTimeout(timeout)
    $('#scope').textContent = data.scope
    state = data
    $('main > p').textContent = editor.hidden ? data.message : ''
    if (!editor.hidden) {
      const stale = editSession !== session || editRevision !== data.revision
      if (saving && data.saved) expand(false)
      else $('#issue').textContent = stale ? 'Lượt quay đã thay đổi. Hãy đóng và mở lại bảng.' : data.message
    }
    saving = false
    const queue = data.queue
    $('.result small').textContent = 'Lượt quay số tiếp theo · ' + data.round
    $('strong').textContent = queue[0]?.round === data.round ? queue[0].value : 'Ngẫu nhiên'
    if (revision !== data.revision && data.end >= data.round)
      count.value = data.end - data.round + 1
    submit.disabled = save.disabled = cancel.disabled = data.locked
    if (!editor.hidden && (editRevision !== data.revision || editSession !== session)) save.disabled = true
    $('#pending').hidden = !queue.length
    if (revision !== data.revision) {
      revision = data.revision
      $('#pending h2').textContent = 'Danh sách đã đặt (' + queue.length + ' lượt)'
      $('#queue').replaceChildren(...queue.map(({round, value}, i) => {
        const row = document.createElement('li')
        const number = document.createElement('span')
        number.textContent = value
        const remove = document.createElement('button')
        remove.textContent = 'Xóa'
        remove.setAttribute('aria-label', 'Xóa lượt ' + round)
        remove.onclick = () => send('remove', i)
        row.append('Lượt ' + round, number, remove)
        return row
      }))
    }
    for (const button of $('#queue').querySelectorAll('button')) button.disabled = data.locked
  }
  $('#plan').onsubmit = event => {
    event.preventDefault()
    if (!editor.hidden) return expand(false)
    if (!state || state.locked) return
    $('main > p').textContent = ''
    editRevision = revision
    editSession = session
    const planned = new Map(state.queue.map(item => [item.round, item.value]))
    const end = state.round + count.valueAsNumber - 1
    const omitted = state.queue.filter(item => item.round > end).length
    $('#issue').textContent = omitted ? 'Khi lưu, ' + omitted + ' lượt đặt sau lần ' + end + ' sẽ bị xóa.' : ''
    const rows = $('#rows')
    rows.replaceChildren()
    for (let round = state.round; round <= end; round++) {
      const label = document.createElement('label')
      const input = document.createElement('input')
      input.type = 'number'
      input.placeholder = 'Ngẫu nhiên'
      input.value = planned.get(round) ?? ''
      label.append('Lần ' + round, input)
      rows.append(label)
    }
    save.disabled = false
    expand(true)
    rows.scrollTop = 0
    rows.querySelector('input').focus({preventScroll:true})
    const top = submit.getBoundingClientRect().top
    if (editor.getBoundingClientRect().bottom > innerHeight && top > 20) window.scrollBy(0, top - 20)
  }
  $('#close').onclick = $('#discard').onclick = () => expand(false)
  $('#rounds').onsubmit = event => {
    event.preventDefault()
    if (save.disabled || editRevision !== revision || editSession !== session) return
    const values = Array.from($('#rows').querySelectorAll('input'), input =>
      input.value === '' ? null : input.valueAsNumber)
    send('set', null, values)
  }
  cancel.onclick = () => send('cancel')
  timeout = setTimeout(disconnect, 4000)
  connect()
  setInterval(() => {
    if (!port.remote && Date.now() - lastSeen > 6500) {
      session = revision = undefined
      disconnect()
      connect()
    }
  }, 2000)
}

function drawScreen() {
const session = crypto.randomUUID()
let queue = [], revision = 0, end = 0
setInterval(() => port.postMessage({type:'pulse', session}), 2000)
const presetRounds = new Set()
const historyByMode = { numbers: [], names: [] }
const nextRound = () => historyByMode.numbers.length + 1
function scheduledValue() {
  return queue[0]?.round === nextRound() ? queue[0].value : null
}
let mode = 'numbers'
let busy = false
const result = $('strong')
const error = $('p')
const bell = $('audio')
const storageKey = 'quay-so:v1:' + location.pathname
const fields = ['low', 'high', 'values', 'list', 'duration']
const switches = ['interval', 'exclude', 'sound']
const warning = $('#storageWarning')

// Keep the completed draws and remaining schedule in one snapshot.
function persist() {
  const settings = {}
  for (const id of fields) settings[id] = $('#' + id).value
  for (const id of switches) settings[id] = $('#' + id).checked
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      settings, mode, queue, end, revision, historyByMode, presetRounds: [...presetRounds]
    }))
    warning.hidden = true
  } catch {
    warning.textContent = 'Không thể lưu trên trình duyệt. Thay đổi mới có thể mất khi đóng trang.'
    warning.hidden = false
  }
}

function restore() {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return
    const saved = JSON.parse(raw)
    const { numbers, names } = saved.historyByMode
    if (!Array.isArray(numbers) || !numbers.every(Number.isSafeInteger) ||
        !Array.isArray(names) || !names.every(x => typeof x === 'string') ||
        !Array.isArray(saved.presetRounds) || !saved.presetRounds.every(i =>
          Number.isInteger(i) && i >= 0 && i < numbers.length) ||
        !Array.isArray(saved.queue) || !saved.queue.every(({round, value}, i) =>
          Number.isSafeInteger(value) && Number.isSafeInteger(round) &&
          round > (i ? saved.queue[i-1].round : numbers.length) && round <= saved.end) ||
        !Number.isSafeInteger(saved.end) || !Number.isSafeInteger(saved.revision) ||
        !['names','numbers'].includes(saved.mode) || !saved.settings)
      throw Error('Invalid snapshot')
    for (const id of fields) $('#' + id).value = saved.settings[id]
    for (const id of switches) $('#' + id).checked = saved.settings[id]
    $('#modes label:last-child input').checked = !saved.settings.interval
    historyByMode.numbers = numbers
    historyByMode.names = names
    for (const index of saved.presetRounds) presetRounds.add(index)
    mode = saved.mode
    queue = saved.queue
    end = saved.end
    revision = saved.revision
  } catch {
    warning.textContent = 'Không đọc được dữ liệu đã lưu. Trang đang dùng thiết lập mặc định.'
    warning.hidden = false
  }
}
addEventListener('pagehide', () => port.postMessage({type: 'leaving', session}))
addEventListener('pageshow', e => { if (e.persisted) location.reload() })
addEventListener('storage', e => {
  if (e.key === storageKey && e.storageArea === localStorage) location.reload()
})

function syncPanel(message = '', saved = false) {
  const range = $('#interval').checked
  const scope = mode === 'names' ? 'Chuyển màn chính sang Quay số để đặt số.'
    : busy ? 'Đang quay, vui lòng đợi…'
    : range ? 'Khoảng hiện tại: ' + $('#low').value + ' đến ' + $('#high').value
    : 'Danh sách hiện tại: ' + $('#values').value
  port.postMessage({type:"state", session, queue, end, round: nextRound(), revision, scope, message, saved, busy, last:historyByMode.numbers.at(-1), locked: busy || mode === 'names'})
}

function title() {
  $('h1 span').textContent = mode === 'names' ? 'Chọn tên ngẫu nhiên'
    : 'Quay số may mắn'
  if (!busy) $('.spin span').textContent = mode === 'names' ? 'Quay tên' : 'Quay số · Lượt ' + nextRound()
  const schedule = $('#scheduleIndicator')
  schedule.hidden = mode !== 'numbers'
  schedule.classList.toggle('ready', queue.length > 0)
  schedule.title = queue.length ? 'Còn ' + queue.length + ' lượt đã đặt' : 'Không có lượt nào đã đặt'
  schedule.setAttribute('aria-label', schedule.title)
  const light = $('#indicator')
  const ready = mode === 'numbers' && scheduledValue() !== null
  light.classList.toggle('ready', ready)
  light.title = ready ? 'Lượt kế tiếp có số đặt trước' : 'Lượt kế tiếp ngẫu nhiên'
  light.setAttribute('aria-label', light.title)
}

port.onmessage = ({data}) => {
    if (data.type === 'connect') return syncPanel()
    if (data.type !== 'command' || data.session !== session) return
    if (busy || mode !== 'numbers') return syncPanel('Chưa thể thay đổi lượt quay.')
    if (data.revision !== revision) return syncPanel('Danh sách đã thay đổi. Hãy kiểm tra lại.')
    if (data.action === 'spin') {
      $('main > form').requestSubmit()
      if (!error.hidden) syncPanel(error.textContent)
      return
    }
    const saving = data.action === 'set'
    if (saving) {
      if (!Array.isArray(data.values) || !data.values.length || data.values.length > 1000)
        return syncPanel('Nhập từ 1 đến 1.000 lượt.')
      const proposed = []
      for (const [i,value] of data.values.entries()) {
        if (value === null) continue
        const round = nextRound() + i
        if (!Number.isSafeInteger(value)) return syncPanel('Lần ' + round + ' cần một số nguyên hợp lệ.')
        proposed.push({round, value})
      }
      const values = proposed.map(item => item.value)
      if ($('#exclude').checked && new Set(values).size !== values.length)
        return syncPanel('Danh sách có số lặp. Hãy bỏ số lặp hoặc tắt “Loại số đã trúng”.')
      const gaps = data.values.length - proposed.length
      try {
        picker(values)
        if (gaps) picker([], values, $('#exclude').checked ? gaps : 1)
      }
      catch (e) { return syncPanel(e.message) }
      queue = proposed
      end = nextRound() + data.values.length - 1
    } else if (data.action === 'cancel') {
      queue = []
      end = 0
    } else if (data.action === 'remove' && Number.isInteger(data.index) && data.index >= 0 && data.index < queue.length) {
      queue.splice(data.index, 1)
    } else return
    revision++
    title()
    error.hidden = true
    persist()
    syncPanel(warning.hidden ? '' : warning.textContent, saving && warning.hidden)
}

function showHistory() {
  const past = historyByMode[mode]
  $('details').hidden = !past.length
  $('summary').textContent = 'Lịch sử quay (' + past.length + ')'
  $('#past').textContent = past.slice().reverse().join(' • ')
}

function configure() {
  const names = mode === 'names'
  $('#names').setAttribute('aria-pressed', names)
  $('#numbers').setAttribute('aria-pressed', !names)
  $('#modes').hidden = names
  $('#bounds').hidden = names || !$('#interval').checked
  $('#custom').hidden = names || $('#interval').checked
  $('#people').hidden = !names
  title()
  $('.result small').textContent = 'Kết quả'
  syncPanel()
  $('#excludeLabel').textContent = names ? 'Loại tên đã trúng' : 'Loại số đã trúng'

  result.className = ''
  result.textContent = '– –'
  error.hidden = true
  $('.sr').textContent = ''
  showHistory()
}
for (const id of ['names','numbers']) {
  $('#'+id).onclick = () => {
    if (mode === id) return
    mode = id
    persist()
    configure()
  }
}
$('#modes').onchange = configure
$('#reset').onclick = () => {
  historyByMode[mode] = []
  if (mode === 'numbers') {
    presetRounds.clear()
    revision++
  }
  $('details').open = false
  persist()
  configure()
}
restore()
configure()
const lastWinner = historyByMode[mode].at(-1)
if (lastWinner !== undefined) display(lastWinner)
$('form').oninput = () => { error.hidden = true; persist(); syncPanel() }

// Rejection sampling keeps every index equally likely.
function randomIndex(size) {
  const limit = 2 ** 32 - (2 ** 32 % size)
  const sample = new Uint32Array(1)
  do { crypto.getRandomValues(sample) } while (sample[0] >= limit)
  return sample[0] % size
}

function picker(targets = [], reserved = null, required = 1) {
  const used = new Set($('#exclude').checked ? historyByMode[mode] : [])
  for (const n of targets) if (used.has(n)) throw Error('Số ' + n + ' đã trúng và đang bị loại.')
  if (reserved) {
    for (const n of reserved) used.add(n)
    for (const index of presetRounds) used.add(historyByMode.numbers[index])
  }
  const exhausted = reserved && (reserved.length || presetRounds.size)
    ? 'Không đủ số cho lượt ngẫu nhiên. Hãy mở rộng phạm vi hoặc chỉnh lịch quay.'
    : 'Đã quay hết. Hãy xóa lịch sử hoặc tắt loại trừ để quay tiếp.'
  if (mode === 'numbers' && $('#interval').checked) {
    const a = $('#low').valueAsNumber
    const b = $('#high').valueAsNumber
    if (![a,b].every(Number.isSafeInteger) || a > b)
      throw Error('Nhập hai số nguyên, từ số nhỏ đến số lớn.')
    if (b-a >= 2 ** 32) throw Error('Khoảng số quá lớn. Vui lòng thu hẹp khoảng quay.')
    for (const n of targets) if (n < a || n > b)
      throw Error('Số ' + n + ' nằm ngoài khoảng quay. Hãy chỉnh khoảng hoặc đổi số.')
    // Skip previously drawn values without allocating the entire range.
    const skip = [...used].filter(x => x >= a && x <= b).sort((x,y) => x-y)
    const size = b-a+1-skip.length
    if (size < required) throw Error(exhausted)
    return () => {
      let value = a + randomIndex(size)
      for (const x of skip) {
        if (x > value) break
        value++
      }
      return value
    }
  }
  const names = mode === 'names'
  let items = names ? $('#list').value.split(/[,;\n]/) : $('#values').value.split(/[,;\s]+/)
  items = items.map(x => x.trim()).filter(Boolean)
  if (!items.length) throw Error(names ? 'Hãy nhập tên để quay.' : 'Hãy nhập số để quay.')
  if (!names) {
    if (items.some(x => !/^[+-]?\d+$/.test(x) || !Number.isSafeInteger(Number(x))))
      throw Error('Chỉ nhập số nguyên, cách nhau bằng dấu phẩy hoặc khoảng trắng.')
    items = items.map(Number)
  }
  const pool = [...new Set(items)].filter(x => !used.has(x))
  const eligible = new Set(pool)
  for (const n of targets) if (!eligible.has(n)) throw Error('Số ' + n + ' không có trong danh sách quay.')
  if (pool.length < required) throw Error(exhausted)
  return () => pool[randomIndex(pool.length)]
}

function display(value) {
  result.classList.toggle('long', String(value).length > 5)
  result.textContent = value
}

$('form').onsubmit = event => {
  event.preventDefault()
  if (busy) return
  let pick
  const target = mode === 'numbers' ? scheduledValue() : null
  try {
    pick = mode === 'names' ? picker()
      : target === null ? picker([], queue.map(item => item.value)) : picker([target])
  }
  catch (e) {
    error.textContent = e.message
    error.hidden = false
    return
  }
  error.hidden = true
  busy = $('fieldset').disabled = $('#reset').disabled = true
  syncPanel()
  $('.spin span').textContent = 'Đang quay…'
  $('.sr').textContent = 'Đang quay'
  bell.pause()
  const duration = Number($('#duration').value)*1000
  const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches
  display('…')
  const timer = duration && animate ? setInterval(() => display(pick()), 75) : null
  setTimeout(() => {
    clearInterval(timer)
    const winner = target ?? pick()
    if (target !== null) {
      presetRounds.add(historyByMode.numbers.length)
      queue.shift()
    }
    if (mode === 'numbers') revision++
    historyByMode[mode].push(winner)
    persist()
    busy = $('fieldset').disabled = $('#reset').disabled = false
    configure()
    display(winner)
    $('.sr').textContent = 'Kết quả ' + winner
    if (animate) result.animate([{transform:'scale(.75)'},{transform:'scale(1.1)'},{transform:'scale(1)'}],370)
    if ($('#sound').checked) {
      bell.currentTime = 0
      bell.play().catch(() => {})
    }
  }, duration)
}


}
