// The draw page owns the schedule. Firebase relays state and one command at a time.
function createRoomPort(phone) {
  const local = new BroadcastChannel('draw:' + location.pathname)
  const storage = 'quayso-room:' + (phone ? 'phone' : 'host')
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
  const path = key => sdk.ref(db, 'rooms/' + code + (key ? '/' + key : ''))
  const digits = n => String(crypto.getRandomValues(new Uint32Array(1))[0] % (9 * 10**(n-1)) + 10**(n-1))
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
      $('#code').required = false
      $('#code').hidden = true
      $('#join').textContent = 'Ghép điện thoại'
    }
    $('#pair').onsubmit = e => {e.preventDefault(); start($('#code').value, false)}
    $('#leave').onclick = leave
    const saved = sessionStorage.getItem(storage)
    if (saved) start(saved, true)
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
    $('#requests').replaceChildren()
    $('#pair').hidden = false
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
      else if (paired) await sdk.remove(path('guest'))
      else await sdk.remove(path('requests/'+uid))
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
    status(paired ? 'Đã kết nối điện thoại' : 'Mã phòng • Nhập trên điện thoại')
    if (!paired) {
      const out = document.createElement('output')
      out.textContent = code
      $('#roomStatus').append(out)
    }
  }
  function host() {
    watch('guest', guest => {
      paired = !!guest
      showHost()
      if (paired) {
        $('#requests').replaceChildren()
        publish()
      }
    })
    watch('requests', requests => {
      $('#requests').replaceChildren()
      if (paired) return
      for (const [id, pin] of Object.entries(requests || {})) {
        const row = document.createElement('div')
        const accept = document.createElement('button')
        const deny = document.createElement('button')
        accept.textContent = 'Cho phép'
        deny.textContent = 'Từ chối'
        accept.onclick = () => {
          accept.disabled = true
          sdk.update(path(),{guest:id,requests:null,command:null,state:null})
            .catch(() => status('Không thể ghép thiết bị. Hãy thử lại.'))
        }
        deny.onclick = () => sdk.remove(path('requests/'+id))
        row.append('Mã xác nhận ' + pin, accept, deny)
        $('#requests').append(row)
      }
    })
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
    if (!resume) {
      const pin = digits(4)
      await sdk.set(path('requests/'+uid),pin)
      const timer = setTimeout(() => { if (!paired) leave() }, 120000)
      stop.push(() => clearTimeout(timer))
      status('Đối chiếu mã ' + pin + ' rồi bấm Cho phép trên máy tính.')
    }
    watch('guest', guest => {
      if (guest !== uid || paired) return
      paired = true
      sessionStorage.setItem(storage, code)
      watch('state', raw => {
        if (!raw) return
        state = JSON.parse(raw)
        if (!online) return
        status('Đã kết nối phòng ' + code)
        renderState()
      })
      watch('online', value => {
        online = !!value
        if (online && state) {
          status('Đã kết nối phòng ' + code)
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
        let created = false
        for (let i=0; i<4 && !created; i++) {
          code = digits(6)
          try {
            await sdk.set(path(),{owner:uid,expires:Date.now()+8*3600000})
            created = true
          } catch (e) { if (i===3 || e.code !== 'PERMISSION_DENIED') throw e }
        }
      }
      $('#pair').hidden = true
      $('#leave').hidden = false
      if (phone) await controller(resume)
      else {
        const expires = (await sdk.get(path('expires'))).val()
        if (!expires || expires <= Date.now()) throw Error('expired')
        expiresTimer = setTimeout(leave,expires-Date.now())
        sessionStorage.setItem(storage,code)
        host()
      }
      stop.push(sdk.onValue(sdk.ref(db,'.info/connected'), async snap => {
        if (!snap.val()) {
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
          } catch { reset('Phòng đã hết hạn.') }
        } else if (paired) {
          try {
            online = (await sdk.get(path('online'))).val()
            if (state && online) { status('Đã kết nối phòng '+code); renderState() }
          } catch { reset('Phòng đã đóng.') }
        }
      }))
    } catch (e) {
      if (e.code?.startsWith('auth/')) {
        reset('Không thể đăng nhập Firebase. Kiểm tra mạng và thử lại.')
        return
      }
      reset(e.message.startsWith('Firebase chưa') ? e.message : phone ?
        'Không vào được phòng. Kiểm tra mã và kết nối mạng.' : 'Không mở được phòng. Hãy thử lại.')
    }
  }
  return port
}
