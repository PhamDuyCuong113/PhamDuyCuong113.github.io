// The draw page owns the schedule. Firebase relays state and one command at a time.
function createRoomPort(phone) {
  const local = new BroadcastChannel('draw:' + location.pathname)
  const storage = 'quayso-qr:' + (phone ? 'phone' : 'host')
  let sdk, db, uid, code, state, online, paired, expiresTimer, latestCommand
  let stop = []
  const port = {
    remote: false, mount,
    postMessage(data) {
      if (!port.remote) local.postMessage(data)
      if (!phone && data.type === 'state') {
        state = data
        if (code && paired) publish()
      }
      if (phone && port.remote && data.type === 'command') transmit(data)
    }
  }
  local.onmessage = event => { if (!port.remote) port.onmessage(event) }
  const deliver = data => port.onmessage({data})
  const status = text => { $('#roomStatus').textContent = text }
  const path = key => sdk.ref(db, 'qrRooms/' + code + (key ? '/' + key : ''))
  let qrTimer, connected = false, qrReady = false
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2,'0')).join('')
  const emulator = ['127.0.0.1','localhost'].includes(location.hostname) && location.port === '18547'

  function mount() {
    if (!emulator && !window.drawFirebaseConfig) return
    const ui = $('#roomUI').content.cloneNode(true)
    if (phone) {
      $('#plan').before(ui)
      $('#plan').before($('#phoneUI').content.cloneNode(true))
      $('#trigger').onclick = () => {
        if (!state || state.locked) return
        transmit({action:'spin',type:'command',revision:state.revision,session:state.session})
      }
    } else {
      const screen = document.createElement('div')
      screen.id = 'drawScreen'
      $('main').before(screen)
      screen.append($('main'))
      const footer = document.createElement('footer')
      footer.id = 'roomFooter'
      footer.append(ui)
      screen.after(footer)
      document.body.classList.add('drawHost')
      const phoneLink = document.createElement('a')
      phoneLink.id = 'phoneLink'
      phoneLink.href = '#roomFooter'
      phoneLink.title = 'Đã kết nối điện thoại'
      phoneLink.setAttribute('aria-label', phoneLink.title)
      phoneLink.hidden = true
      phoneLink.innerHTML = '<svg width="16" height="18" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="1" width="10" height="18" rx="2"/><path d="M6 16h4"/></svg>'
      phoneLink.onclick = e => { e.preventDefault(); footer.scrollIntoView() }
      $('main').append(phoneLink)
    }
    $('#pair').hidden = phone
    $('#pair').onsubmit = e => {e.preventDefault(); start('', false)}
    $('#leave').onclick = leave
    const invitation = phone && sessionStorage.getItem('quayso-invite')
    const saved = sessionStorage.getItem(storage)
    if (invitation) {
      sessionStorage.removeItem('quayso-invite')
      start(invitation, invitation === saved)
    } else if (saved) start(saved, true)
  }

  async function init() {
    const config = window.drawFirebaseConfig
    if (!config && !emulator) throw Error('Firebase chưa được kích hoạt cho trang này.')
    sdk = await import('./firebase-sdk.js')
    const app = sdk.initializeApp(emulator ? {
      projectId:'demo-quayso',apiKey:'demo-key',databaseURL:'https://demo-quayso-default-rtdb.firebaseio.com'
    } : config)
    const auth = sdk.getAuth(app)
    db = sdk.getDatabase(app)
    if (emulator) {
      sdk.connectAuthEmulator(auth,'http://127.0.0.1:19099',{disableWarnings:true})
      sdk.connectDatabaseEmulator(db,'127.0.0.1',19000)
    }
    await auth.authStateReady()
    uid = (auth.currentUser || (await sdk.signInAnonymously(auth)).user).uid
  }
  function reset(message) {
    for (const off of stop) off()
    stop = []
    clearTimeout(expiresTimer)
    code = null
    online = paired = false
    if (!phone) $('#phoneLink').hidden = true
    sessionStorage.removeItem(storage)
    clearTimeout(qrTimer)
    connected = qrReady = false
    $('#invitation').hidden = true
    $('#pair').hidden = phone
    $('#join').disabled = false
    $('#leave').hidden = true
    if (phone) {
      state = null
      port.remote = false
      $('#remoteDraw').hidden = true
      deliver({type:'reset'})
      local.postMessage({type:'connect'})
    }
    status(message)
  }
  async function leave() {
    if (!code) return
    try {
      if (!phone) await sdk.remove(path())
      else if (paired) await sdk.set(path('guest'),false)
    } catch { /* The host may already have closed the room. */ }
    reset('Đã ngắt kết nối.')
  }
  function watch(key, handle) {
    const current = code
    stop.push(sdk.onValue(path(key), snap => {
      if (current === code) handle(snap.val())
    }, () => {
      if (current === code) reset('Phòng đã đóng hoặc thiết bị chưa được cấp quyền.')
    }))
  }
  function publish() {
    const data = {...state, stamp:Date.now(), saved:!!state.saved}
    if (state.saved) state = {...state,saved:false}
    sdk.set(path('state'), JSON.stringify(data)).catch(() => status('Không đồng bộ được phòng. Hãy kiểm tra mạng.'))
  }
  function showHost() {
    $('#phoneLink').hidden = !paired
    $('#invitation').hidden = paired || !connected || !qrReady
    $('#leave').textContent = paired ? 'Ngắt kết nối' : 'Hủy ghép nối'
    status(!connected ? 'Đang kết nối…' : paired ? 'Đã kết nối điện thoại' : 'Quét mã QR bằng camera điện thoại')
  }
  async function host() {
    const current = code
    const room = (await sdk.get(path())).val()
    if (code !== current) return
    if (!room || room.expires <= Date.now() || room.guest === false) return reset('Phòng đã đóng.')
    expiresTimer = setTimeout(leave, room.expires-Date.now())
    sessionStorage.setItem(storage,code)
    watch('guest', guest => {
      if (guest === false) { leave(); return }
      paired = !!guest
      showHost()
      if (paired) {
        clearTimeout(qrTimer)
        publish()
      }
    })
    if (!room.guest) {
      const remaining = room.created + 120000 - Date.now()
      if (remaining <= 0) return leave()
      qrTimer = setTimeout(() => { if (current === code && !paired) leave() },remaining)
      const {drawQR} = await import('./qr.js')
      if (current !== code) return
      const link = new URL('../',location.href)
      link.hash = 'dieukhien/' + current
      await drawQR($('#qr'),link.href)
      qrReady = true
    }
    watch('command', async raw => {
      if (!raw || raw === latestCommand) return
      latestCommand = raw
      let msg
      try { msg = JSON.parse(raw) } catch {}
      try { await sdk.remove(path('command')) } catch { return }
      if (!paired || !msg || msg.session !== state.session || msg.type !== 'command' ||
          !['set','cancel','remove','spin'].includes(msg.action)) return
      if (msg.action === 'spin' && (state.busy || msg.revision !== state.revision)) return publish()
      deliver(msg)
    })
  }
  async function controller(resume) {
    port.remote = true
    deliver({type:'reset'})
    // The database atomically accepts only the first authenticated scanner.
    if (!resume) await sdk.set(path('guest'), uid)
    watch('guest', guest => {
      if (guest !== uid || paired) return
      paired = true
      sessionStorage.setItem(storage, code)
      watch('state', raw => {
        if (!raw) return
        state = JSON.parse(raw)
        if (!online) return
        status('Đã kết nối máy tính')
        renderState()
      })
      watch('online', value => {
        online = !!value
        if (online && state) {
          status('Đã kết nối máy tính')
          renderState()
        } else if (!online) {
          status('Máy tính đang ngoại tuyến.')
          $('#trigger').disabled = true
          deliver({type:'reset'})
        }
      })
    })
  }
  function renderState() {
    $('#remoteDraw').hidden = false
    $('#remoteResult').textContent = state.last == null ? '' : 'Kết quả gần nhất · ' + state.last
    $('#trigger').disabled = state.locked
    $('#trigger').textContent = state.busy ? 'Đang quay…' : 'Quay số trên máy tính'
    deliver(state)
  }
  async function transmit(data) {
    if (!paired || !online) return
    $('#trigger').disabled = true
    try {
      await sdk.set(path('command'),JSON.stringify({...data,id:crypto.randomUUID()}))
    } catch {
      status('Không gửi được yêu cầu. Hãy kiểm tra kết nối.')
      if (state && online) renderState()
    }
  }
  async function start(input, resume) {
    $('#join').disabled = true
    status('Đang kết nối…')
    try {
      if (!uid) await init()
      code = input
      if (!phone && !resume) {
        code = newCode()
        await sdk.set(path(), {owner:uid, created:{'.sv':'timestamp'},expires:Date.now()+8*3600000})
      }
      $('#pair').hidden = true
      $('#leave').hidden = false
      if (phone) await controller(resume)
      else await host()
      if (!code) return
      stop.push(sdk.onValue(sdk.ref(db,'.info/connected'), async snap => {
        connected = snap.val() === true
        if (!connected) {
          $('#invitation').hidden = true
          status('Đang kết nối lại…')
          if (phone) {
            online = false
            $('#trigger').disabled = true
            deliver({type:'reset'})
          }
        } else if (!phone) {
          const presence = path('online')
          try {
            await sdk.onDisconnect(presence).remove()
            await sdk.set(presence,true)
            showHost()
            if (!resume && !paired) $('#roomFooter').scrollIntoView({block:'end'})
          } catch { reset('Phòng đã hết hạn.') }
        } else if (paired) {
          try {
            online = (await sdk.get(path('online'))).val()
            if (state && online) { status('Đã kết nối máy tính'); renderState() }
          } catch { reset('Phòng đã đóng.') }
        }
      }))
    } catch (e) {
      if (e.code?.startsWith('auth/')) {
        reset('Không thể đăng nhập Firebase. Kiểm tra mạng và thử lại.')
        return
      }
      reset(e.message.startsWith('Firebase chưa') ? e.message : phone ?
        'Mã QR đã dùng, hết hạn hoặc máy tính chưa kết nối. Hãy tạo mã mới.' : 'Không mở được phòng. Hãy thử lại.')
    }
  }
  return port
}
