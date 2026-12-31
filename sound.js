import {DiscScore} from './score.js'
// A short-lived worker synthesizes the sample bank while the menu is visible.
const RATE = 24000, TAU = Math.PI * 2
const {sin, exp, min, max, pow} = Math
const clamp = (x, lo = 0, hi = 1) => min(hi, max(lo, Number.isFinite(x) ? x : 0))
const oscillator = () => {
  let phase = 0
  return (hz, mod = 0) => sin((phase += TAU * hz / RATE) + mod)
}

// Durations and levels are independent of the hardware sample rate.
const effects = {
  arc:[.62,.56], laser: [.35, .44], missile: [.98, .59], hit: [.24, .35],
  explosion: [1.38, .70], heavy: [2.68, .84], hurt: [.64, .52],
  pickup: [.89, .35], key: [1.52, .4], door: [1.02, .51],
  alarm: [.58, .33], ui: [.12, .19], start: [1.35, .48],
  win: [3.8, .48], dead: [3.55, .54]
}
const instruments = {
  motor: [2, .35], pad: [2, .32], bell: [2.22, .43], bass: [1.02, .52],
  kick: [.54, .49], tick: [.126, .16], snare: [.36, .24]
}
const cues = {
  ui: [[0, 76], [.031, 83]],
  pickup: [[0, 76], [.069, 83], [.14, 88]],
  key: [[0, 71], [.11, 76], [.2, 78], [.3, 83], [.45, 90]],
  start: [[.02, 40], [.093, 52], [.24, 59], [.31, 66]],
  win: [[0, 40], [.05, 52], [.21, 59], [.39, 66], [.65, 71], [.82, 74],
        [1.13, 48], [1.18, 55], [1.24, 64], [1.3, 71], [1.36, 76]],
  dead: [[0, 40], [.13, 47], [.42, 43], [.68, 42], [1.03, 35], [1.06, 42], [1.09, 48]]
}

function sample(name) {
  const [length, level] = effects[name] || instruments[name]
  const pcm = new Float32Array(Math.round(length * RATE))
  const a = oscillator(), b = oscillator(), c = oscillator()
  const boom = name === 'heavy'
  const loop = name === 'motor' || name === 'pad'
  const echo = effects[name] && name !== 'ui' ? .145 : 0
  const delay = Math.round(RATE * (name === 'laser' ? .073 : .129))
  let seed = 147586109, lp = 0, mid = 0, last = 0
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const n = seed / 2147483648, hi = n - last
    last = n
    lp += (n - lp) * .032
    mid += (n - mid) * .212
    let s = 0
    switch (name) {
      case 'laser': {
        const f = 310 + 1400 * exp(-24*t)
        s = (a(f, 1.05*b(f*1.92)*exp(-31*t)) + .37*hi*exp(-95*t))*exp(-16*t)
          + 1.22*c(114+310*exp(-76*t))*exp(-27*t)
        break
      }
      case 'arc':
        s=(a(93+464*exp(-8*t),2.1*b(183+1931*exp(-26*t)))+.72*hi+.86*c(62+242*exp(-21*t)))*exp(-7.8*t)
        break
      case 'missile':
        s = a(69+290*exp(-43*t))*1.25*exp(-8*t)
          + (mid*1.73+lp*3.7+n*.34*exp(-11*t))*exp(-4.5*t)
          + .32*b(119+520*t, .6*c(86))*exp(-6*t)
        break
      case 'hit':
        s = (n*.5+a(460+187*exp(-82*t))+.52*b(2081)+.29*c(3305))*exp(-34*t)
          + 1.8*mid*exp(-21*t)
        break
      case 'heavy':
      case 'explosion': {
        const u = boom ? t*.56 : t
        const after = max(0, u-.185)
        const rumble = 1+.31*sin(50*t)+.18*sin(101*t)
        const body = a((boom?39:56)+126*exp(-30*u)+3*lp)*1.9*exp(-5*u)
          + (lp*9+mid*1.7*exp(-5*u))*rumble*exp(-3.68*u)
          + (n+2*mid)*exp(-19*u)
          + (lp*6+b(93-28*after))*(1-exp(-58*after))*exp(-6*after)
        s = Math.tanh(body*.77)*exp(-.89*u)
        break
      }
      case 'hurt':
        s = (a(150+214*exp(-7*t), 2.1*b(59))+c(73+128*exp(-21*t))+.68*mid)
          *(.75+.25*sin(70*t))*exp(-8*t)
        break
      case 'door': {
        const open = clamp(t/.15)*clamp((.77-t)/.24)
        const latch = exp(-t*36)+exp(-Math.abs(t-.737)*56)
        s = (a(115+92*open, .23*b(370+211*open))*.31+mid*.66+lp*2.2)*open
          + (c(80+121*latch)+n*.5+mid)*latch
        break
      }
      case 'alarm': {
        const x = t < .22 ? t : t-.22
        s = (a(740)+b(1480)*.2)*clamp(x*112)*clamp((.155-x)*21)
        break
      }
      case 'start':
        s = (a(73+31*t)+b(146+66*t)*.5+mid*1.9)*sin(Math.PI*t/length)*exp(-2*t)
        break
      case 'dead':
        s = (lp*2.7+a(50+80*exp(-4*t))*.46)*exp(-1.9*t)
        break
      // Each partial completes an integer cycle count across a two-second loop.
      case 'motor':
        s = sin(TAU*51*t + .4*sin(TAU*5*t)) + .61*sin(TAU*102.5*t)
          + .22*sin(TAU*154*t) + .13*sin(TAU*306*t + 1.36*sin(TAU*2*t))
          + .1*sin(TAU*412.5*t) + .52*lp*min(1,t*40,(2-t)*40)
        break
      case 'pad':
        s = sin(TAU*261.5*t + .24*sin(Math.PI*t))+.81*sin(TAU*262*t)
          + .35*sin(TAU*523.5*t + .34*sin(TAU*t))+.21*sin(TAU*784.5*t)
          + .09*sin(TAU*1046.5*t)
        break
      case 'bell':
        s = (a(523.25,1.41*b(1047)*exp(-8*t))+.39*c(1045.4)*exp(-5*t))*exp(-3.1*t)
        break
      case 'bass':
        s = (a(82.407, .66*b(82.407)*exp(-7*t))+.34*c(164.9))*exp(-5*t)
        break
      case 'kick':
        s = a(54+124*exp(-50*t))*exp(-10*t) + .16*hi*exp(-120*t)
        break
      case 'tick':
        s = (hi+.2*a(6161))*exp(-60*t)
        break
      case 'snare':
        s = ((n-mid)*.62+mid+a(188)*.69*exp(-20*t))*exp(-15*t)
        break
    }
    pcm[i] = s
  }
  if (cues[name]) {
    const tempo = name === 'ui' ? 47 : length > 2 ? 1.8 : 5.9
    for (const [onset, note] of cues[name]) {
      const f = 440*pow(2,(note-69)/12)
      const first = Math.round(onset*RATE)
      for (let j=first; j<pcm.length; j++) {
        const t = (j-first)/RATE, ph = TAU*f*t
        pcm[j] += (.8*sin(ph)+.27*sin(ph*2.003)+.13*sin(ph*3.01)*exp(-8*t))
          * min(1,t*min(800,tempo*55))*exp(-t*tempo)
      }
    }
  }
  let peak = .001
  for (let i=0; i<pcm.length; i++) {
    if (echo && i>delay) pcm[i] += pcm[i-delay]*echo
    if (!loop) pcm[i] *= min(1, i/28, (pcm.length-i)/480)
    peak = max(peak,Math.abs(pcm[i]))
  }
  const scale = level/peak
  for (let i=0; i<pcm.length; i++) pcm[i] *= scale
  return pcm
}

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  const order = new Set(['ui','start','motor','pad','bell','bass','kick','laser','hit',
    ...Object.keys(instruments), ...Object.keys(effects)])
  for (const name of order) {
    const pcm = sample(name)
    self.postMessage({name,pcm},[pcm.buffer])
  }
  self.close()
}

// The first note is the bass. The remaining notes voice the pad and bell part.
const harmony = [
  [40, 55, 59, 64, 66], [36, 55, 60, 64, 71],
  [31, 55, 59, 62, 69], [38, 54, 57, 62, 64],
  [33, 55, 60, 64, 69], [36, 55, 59, 64, 67],
  [35, 54, 59, 62, 67], [38, 57, 62, 64, 69]
]
const phrases = [
  [[0,3],[3,2],[6,4]], [[2,2],[5,3]], [[0,4],[2,3],[7,2]], [[3,1]],
  [[0,2],[3,3],[4,4]], [[1,3],[6,2]], [[0,4],[5,3]], [[2,2],[4,3],[7,1]]
]
const limits = {laser:4, hit:3, explosion:4, heavy:2, missile:3, hurt:2, ui:2}
const active = scene => scene === 'play' || scene === 'escape'
const hasScore = scene => active(scene) || scene === 'menu' || scene === 'pause'

export class Sound {
  constructor() {
    this.scene = 'menu'
    this.music = .45
    this.sfx = .8
    this.thrust = 0
    this.bank = new Map()
    this.pending = new Map()
    this.voices = new Set()
    this.step = 0
    this.next = 0
    try {
      const baker = new Worker(import.meta.url,{type:'module',name:'audio-samples'})
      baker.onmessage = ({data:{name,pcm}}) => {
        if (!this.bank.has(name)) this.pending.set(name,pcm)
      }
      baker.onerror = error => {
        error.preventDefault()
        baker.terminate()
      }
    } catch { /* _sample can synthesize individual sounds on demand. */ }
  }

  unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return Promise.resolve(false)
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new Audio({latencyHint:'interactive'})
        const master = this.master = ctx.createGain()
        master.gain.value = document.hidden ? 0 : .88
        const limiter = ctx.createDynamicsCompressor()
        limiter.threshold.value = -8
        limiter.knee.value = 8
        limiter.ratio.value = 8
        limiter.attack.value = .003
        limiter.release.value = .17
        master.connect(limiter)
        limiter.connect(ctx.destination)
        this.fx = ctx.createGain()
        this.fx.gain.value = this.sfx
        this.fx.connect(master)
        this.score = ctx.createGain()
        this.score.gain.value = this.music
        this.score.connect(master)
        this.discGain=ctx.createGain()
        this.discGain.connect(this.score)
        this.disc=new DiscScore(ctx,this.discGain,()=>{
          this.disc=null
          this._mix()
          this._clock()
        })
        this.mood = ctx.createGain()
        this.mood.gain.value = 0
        this.mood.connect(this.score)
        const delay = ctx.createDelay(1), damp = ctx.createBiquadFilter(), send = ctx.createGain()
        delay.delayTime.value = .389
        send.gain.value = .26
        damp.type = 'lowpass'
        damp.frequency.value = 2700
        this.mood.connect(delay)
        delay.connect(damp)
        damp.connect(send)
        send.connect(this.score)
        send.connect(delay)
        // Prime output inside the input event, including on mobile Safari.
        const prime = ctx.createBufferSource()
        prime.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
        prime.connect(master)
        prime.start()
        this._mix()
        const visible = () => {
          this.master.gain.setTargetAtTime(document.hidden ? 0 : .88, ctx.currentTime, .018)
          if (!document.hidden && ctx.state !== 'running') this.unlock()
          this._clock()
        }
        document.addEventListener('visibilitychange', visible)
        window.addEventListener('pageshow', visible)
        const resume = () => { if (ctx.state !== 'running') this.unlock() }
        window.addEventListener('pointerdown', resume, {passive:true})
        window.addEventListener('keydown', resume, {passive:true})
        ctx.onstatechange = () => this._clock()
        setTimeout(() => this._engine(), 30)
        this.next = ctx.currentTime+.12
        this._clock()
      }
      const ctx = this.ctx
      if (ctx.state === 'running') return Promise.resolve(true)
      return ctx.resume().then(() => ctx.state === 'running', () => false)
    } catch { return Promise.resolve(false) }
  }

  _sample(name) {
    if(this.pack?.[name])return this.pack[name]
    if (!this.bank.has(name)) {
      const pcm = this.pending.get(name) || sample(name)
      this.pending.delete(name)
      const buffer = this.ctx.createBuffer(1,pcm.length,RATE)
      buffer.getChannelData(0).set(pcm)
      this.bank.set(name,buffer)
    }
    return this.bank.get(name)
  }

  setVolume(music, sfx) {
    this.music = clamp(music)
    this.sfx = clamp(sfx)
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.score.gain.setTargetAtTime(this.music,t,.025)
    this.fx.gain.setTargetAtTime(this.sfx,t,.025)
    this._clock()
  }

  setScene(name) {
    if (name === this.scene) return
    this.scene = name
    if (!active(name)) this.thrust = 0
    if (!this.ctx) return
    this._mix()
    this._clock()
  }

  _mix() {
    const level = active(this.scene) ? .80 : this.scene === 'menu' ? .94 : this.scene === 'pause' ? .32 : 0
    this.disc?.update(this.scene)
    this.discGain.gain.setTargetAtTime(this.scene==='win'?.8:level,this.ctx.currentTime,.12)
    this.mood.gain.setTargetAtTime(this.disc?0:level,this.ctx.currentTime,.14)
    if (this.motor) this._engine()
  }

  setEngine(thrust) {
    const next = clamp(thrust)
    if (next !== 0 && Math.abs(this.thrust-next)<.015 || next===this.thrust) return
    this.thrust = next
    if (this.motor) this._engine()
  }

  _engine() {
    const ctx = this.ctx
    if (!this.motor) {
      this.motor = ctx.createBufferSource()
      this.motor.buffer = this._sample('motor')
      this.motor.loop = true
      this.motorGain = ctx.createGain()
      this.motorGain.gain.value = 0
      this.motor.connect(this.motorGain)
      this.motorGain.connect(this.fx)
      this.motor.start()
    }
    const t = ctx.currentTime
    this.motor.playbackRate.setTargetAtTime(.92+this.thrust*.78,t,.13)
    this.motorGain.gain.setTargetAtTime(active(this.scene) ? .105+this.thrust*.29 : 0,t,.088)
  }

  _voice(name, when, bus, vol, pan, rate, sustain=0) {
    const ctx = this.ctx, src = ctx.createBufferSource(), env = ctx.createGain()
    src.buffer = this._sample(name)
    src.playbackRate.value = rate
    src.connect(env)
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner()
      p.pan.value = clamp(pan,-1,1)
      env.connect(p)
      p.connect(bus)
    } else env.connect(bus)
    if (sustain) {
      src.loop = true
      env.gain.value = 0
      env.gain.setValueAtTime(0,when)
      env.gain.linearRampToValueAtTime(vol,when+.52)
      env.gain.linearRampToValueAtTime(vol*.72,when+sustain)
      env.gain.linearRampToValueAtTime(0,when+sustain+1.05)
      src.start(when,Math.random()*1.9)
      src.stop(when+sustain+1.06)
    } else {
      env.gain.value = vol
      src.start(when)
    }
    return src
  }

  play(name, pan=0, vol=1) {
    if (!this.ctx || !this.sfx || document.hidden || !Object.hasOwn(effects,name) || vol<=0) return
    const maxVoices = limits[name] || 2
    let count = 0
    for (const voice of this.voices) if (voice.name === name) count++
    const variable = name in limits && name !== 'ui'
    if (count>=maxVoices || (this.voices.size>=18 && variable)) return
    const rate = variable ? .936+Math.random()*.128 : 1
    const src = this._voice(name,this.ctx.currentTime,this.fx,clamp(vol,0,1.25),pan,rate)
    const voice = {name,src}
    this.voices.add(voice)
    src.onended = () => this.voices.delete(voice)
  }

  _clock() {
    if (this.disc || !this.ctx || this.ctx.state !== 'running' || document.hidden || !this.music || !hasScore(this.scene)) {
      clearInterval(this.timer)
      this.timer = null
      return
    }
    if (this.timer) return
    this.timer = setInterval(() => this._schedule(),80)
  }

  _schedule() {
    const now = this.ctx.currentTime
    const urgent = this.scene === 'escape', moving = active(this.scene)
    const beat = 60/(urgent ? 128 : moving ? 94 : 76)
    if (this.next<now) this.next = now+.02
    while (this.next < now+.21) {
      const bar = Math.floor(this.step/8)%8, chord = harmony[bar], pos = this.step%8
      const note = (name, vol, midi=60, pan=0, length=0) => {
        const base = name === 'bass' ? 40 : name === 'bell' ? 72 : 60
        this._voice(name,this.next,this.mood,vol,pan,pow(2,(midi-base)/12),length)
      }
      if (!pos) {
        note('pad',.47,chord[1],-.37,beat*4)
        note('pad',.40,chord[2],.36,beat*4)
        note('pad',.32,chord[3],.05,beat*4)
      }
      const phrase = phrases[bar].find(pair => pair[0]===pos)
      if (phrase && this.scene !== 'pause') {
        const high = this.step%128<64
        note('bell',high?.36:.25,chord[phrase[1]]+(high?12:0),bar%2?.32:-.32)
      }
      if (!pos || moving && (pos===3 || pos===6 || urgent && pos%2===0)) {
        note('bass',!pos?.73:.46,chord[0]+(pos===6 && bar%2 ? 12:0))
      }
      if (moving) {
        if (!pos || pos===5 || urgent && pos%2===0) note('kick',pos===5?.32:.65)
        if (pos===4 || urgent && (pos===2 || pos===6)) note('snare',.49,60,-.19)
        if (pos%2 || urgent) note('tick',pos%2?.51:.23,bar%2?62:58,.24)
      }
      this.step = (this.step+1)%128
      this.next += beat/2
    }
  }
}
