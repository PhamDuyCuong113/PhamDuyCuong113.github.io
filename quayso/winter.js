// Draw the scene at viewport scale so the decorations frame the form.
function winterScene() {
  const w = innerWidth, h = innerHeight
  let seed = 178
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('')
  const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
  const use = (id,x,y,s) => `<use href="#${id}" transform="translate(${x} ${y}) scale(${s})"/>`
  const size = Math.min(1.4,h/780,Math.max(.45,(w-540)/700))
  const margin = Math.max(65,(w-536)/4)
  const mobile = w < 720
  const ground = mobile ? h-12 : h*.91
  document.getElementById('winter').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <defs>
  <linearGradient id="gold" x2=".85" y2=".5"><stop stop-color="#c77b29"/><stop offset=".5" stop-color="#ffeb9c"/><stop offset="1" stop-color="#eb9934"/></linearGradient>
  <radialGradient id="ball" cx=".32" cy=".25" r=".76"><stop stop-color="#ff8873"/><stop offset=".4" stop-color="#ed3040"/><stop offset="1" stop-color="#970528"/></radialGradient>
  <radialGradient id="snow" cx=".35" cy=".28" r=".78"><stop stop-color="white"/><stop offset=".65" stop-color="#fff9eb"/><stop offset="1" stop-color="#dec8c9"/></radialGradient>
  <g id="star"><path fill="url(#gold)" d="M0-25 7-8 26-7 11 5 16 24 0 13-16 24-11 5-26-7-7-8Z"/></g>
  <g id="flake" stroke="#ffe0c2" stroke-width="1.6" stroke-linecap="round" fill="none">${repeat(6,i=>`<path transform="rotate(${60*i})" d="M0 0V-16M-4-12 0-8 4-12"/>`)}</g>
  <g id="ornament">
  <rect fill="url(#gold)" x="-9" y="-42" width="18" height="16" rx="3"/>
  ${dot(0,0,34,'url(#ball)')}
  <path d="M-32-10Q0 9 32-10M-32 10Q0 30 32 10" fill="none" stroke="#ffcd76" stroke-width="3"/>
  ${repeat(7,i=>dot(i*9-27,9-(i-3)**2,2.6,'#ffe6a4'))}
  <ellipse transform="rotate(35 -15 -20)" cx="-15" cy="-20" rx="4" ry="8" fill="#fff9"/>
  </g>
  <g id="tree">
  <path d="M-12 0v-80h24V0" fill="#66352b"/>
  ${repeat(4,i=>`<g transform="translate(0 ${-42-i*62}) scale(${1-i*.16})">
  <path d="M0-166Q-32-80-119-6Q-113 10-78 4Q-64 23-33 11Q0 34 33 11Q64 23 78 4Q113 10 119-6Q32-80 0-166" fill="${['#094539','#0a5842','#10694d','#16805f'][i]}"/>
  <path fill="#fff4dc" d="M0-166Q-32-80-119-6Q-106 6-87-12Q-69-7-55-29Q-88-12-64-40Q-36-69 0-145Q29-77 72-32Q94-8 59-26Q77-2 90-11Q109 4 119-6Q32-80 0-166"/>
  </g>`)}
  </g>
  <g id="festive">${use('tree',0,0,1)}
  ${repeat(4,i=>`<g transform="translate(0 ${-62-i*61}) scale(${.86-i*.17})">
  <path d="M-95-31Q0 29 95-31" fill="none" stroke="#efb342" stroke-width="3"/>
  ${repeat(9,j=>dot((j-4)*23,-1-(j-4)**2*1.75,4,'#fff6b4'))}
  ${repeat(3,j=>dot((j-1)*60+(i%2?-10:10),-36-(j-1)**2*11,11,j===i%3?'url(#gold)':'url(#ball)'))}
  </g>`)}
  ${use('star',0,-322,1.14)}</g>
  <g id="gift">
  <rect width="78" height="65" fill="currentColor" rx="4"/>
  <path d="M0 12H78V20H0" fill="#35001433"/>
  <rect x="-4" y="-1" width="86" height="16" rx="3" fill="currentColor"/>
  <path d="M32 0h14v65H32" fill="url(#gold)"/>
  <path d="M39 0C-10 3 14-39 39 0C88 3 64-39 39 0" fill="none" stroke="#ffcf62" stroke-width="6"/>
  </g>
  <g id="snowman">
  <path d="M-55-83-121-145m14 12-5-30m-1 26-27-2M49-83l76-48m-14 9 8-24m-6 22 24 1" stroke="#643323" stroke-width="7" stroke-linecap="round"/>
  ${dot(0,-69,79,'url(#snow)')}
  ${repeat(3,i=>dot(10,-39-i*25,5.5,'#3b2830'))}
  <path d="M-32-141Q-59-96-62-54L-34-47Q-32-105-8-132" fill="#b4172b"/>
  ${dot(0,-172,57,'url(#snow)')}
  <path d="M-48-139Q0-114 47-139" stroke="#e32932" stroke-width="23" fill="none" stroke-linecap="round"/>
  ${dot(-13,-179,5,'#33202b')}${dot(28,-179,5,'#33202b')}
  <path d="M8-173 55-164 8-159Q-2-166 8-173" fill="#ef762b"/>
  <path d="M-11-155q17 15 34 1" fill="none" stroke="#462734" stroke-width="3.5" stroke-linecap="round"/>
  <g transform="rotate(-10 0 -211)">
  <path d="M-54-201Q-51-291 34-270Q70-264 73-231Q56-249 45-233L52-202" fill="#e62436"/>
  <path d="M-53-207Q-8-218 52-207" stroke="#fff4df" stroke-width="24" fill="none" stroke-linecap="round"/>
  ${dot(74,-230,16,'url(#snow)')}</g></g></defs>
  ${repeat(Math.floor(w*h/4800),()=>dot(rand()*w,rand()*h,rand()*2+.5,'#fff6df99'))}
  <g opacity=".58">${repeat(22,()=>use('flake',rand()*w,rand()*h,.35+rand()*.72))}</g>
  ${[0,1].map(side=>`<g transform="translate(${side*w} 0) scale(${side?-1:1} 1)">
  ${[.047,.115,.18,.245].map((x,i)=>{
    const y = mobile ? [36,66,43,26][i] : h*(side?[.22,.115,.29,.16]:[.15,.28,.12,.22])[i]
    return `<path d="M${w*x} 0V${y}" stroke="#efbf71" stroke-width="1.5"/>`+use((i+side)%2?'ornament':'star',w*x,y,size*(i===1||i===2?1:.7))
  }).join('')}</g>`).join('')}
  <g opacity=".34">${repeat(Math.ceil(w/72),i=>use('tree',i*72,h*.94,.45+rand()*.48))}</g>
  <path fill="#eed8d4" d="M0 ${h*.79}Q${w*.5} ${h} ${w} ${h*.76}V${h}H0Z"/>
  <path fill="#fff6ea" d="M0 ${h*.87}Q${w*.5} ${h*.77} ${w} ${h*.9}V${h}H0Z"/>
  ${[margin,w-margin].map(x=>`<ellipse cx="${x}" cy="${ground+5}" rx="${134*size}" ry="${14*size}" fill="#dec4c3"/>`).join('')}
  ${use('snowman',margin,ground,mobile ? .325 : size*.91)}
  ${use('festive',w-margin,ground,mobile ? .28 : size*1.18)}
  <g color="#c81a30">${use('gift',w-margin-122*size,ground-52*size,size)}${use('gift',w-margin+32*size,ground-37*size,size*.75)}</g>
  <g color="#13805b">${use('gift',w-margin-66*size,ground-25*size,size*.7)}</g>
  </svg>`
}
winterScene()
addEventListener('resize',winterScene)

