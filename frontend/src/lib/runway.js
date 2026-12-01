/*
 * Runway controller for the Looks page.
 *
 * React renders the markup once (see pages/Looks.jsx); this class drives it imperatively:
 * a critically damped spring moves a float "ring position", and every frame writes
 * transforms straight to the DOM. Desktop shows a perspective ring, phones a diagonal
 * queue ("classic"). In Arabic the whole stage is mirrored (x → W − x, swipe/keys flipped).
 *
 * Expected markup: [data-rw-stage] [data-rw-actors] [data-rw-model]×N, [data-rw-hero]×n,
 * [data-rw-tick]×n, [data-rw-panel]×n, [data-rw-lb] …  (n looks, N = bodies on the ring).
 */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const PHONE = 749

function decodeImg(img) {
  if (!img || img.classList.contains('is-decoded')) return
  const mark = () => img.classList.add('is-decoded')
  const go = () => {
    // decode() can stay pending in a background tab; the photo is loaded, so show it anyway
    const fallback = setTimeout(mark, 700)
    const done = () => { clearTimeout(fallback); mark() }
    if (typeof img.decode === 'function') img.decode().then(done, () => { if (img.naturalWidth > 0) done() })
    else done()
  }
  if (img.complete && img.naturalWidth > 0) go()
  else {
    img.addEventListener('load', go, { once: true })
    // never leave a figure invisible because decode failed
    img.addEventListener('error', mark, { once: true })
  }
}

export class RunwayController {
  /**
   * @param {HTMLElement} root  the .rw element
   * @param {object} opts { rtl, onAdd(ids[]), msgChoose(names), msgError, msgSoldout, word, addLabel }
   */
  constructor(root, opts) {
    this.root = root
    this.o = opts
    this._dir = opts.rtl ? -1 : 1
    this._listeners = []

    root.classList.add('rw--js')

    this._n = root.querySelectorAll('[data-rw-hero]').length
    this._N = root.querySelectorAll('[data-rw-model]').length
    this._index = 0
    this._still = false
    this._playing = false
    this._engaged = false
    this._panelHover = false
    this._zoomed = false
    this._visible = true
    this._dragging = false
    this._dragMovedAt = 0
    this._raf = 0
    this._lastTs = 0
    this._autoTimer = 0
    this._lbClearTimer = 0
    this._resizeTimer = 0
    this._wheelAcc = 0
    this._wheelLockUntil = 0
    this._cursorRaf = 0
    this._cursorOn = false
    this._cx = this._cy = this._tx = this._ty = 0

    this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this._speed = Number(root.dataset.speed || 5000)
    this._autoplayWanted = root.dataset.autoplay === 'true'
    this._hasBlur = root.dataset.blur === 'true'
    this._noHover = window.matchMedia('(hover: none)').matches
    this._desktopStyle = root.dataset.style || 'ring'
    this._mobileStyle = root.dataset.mstyle || 'classic'
    this._fit = root.dataset.fit === 'true'
    this._mHeightVh = Number(root.dataset.mheightVh || 109)

    this._K = 95
    this._C = 2 * Math.sqrt(this._K)

    const q = (s) => root.querySelector(s)
    this._stage = q('[data-rw-stage]')
    this._actorsEl = q('[data-rw-actors]')
    this._cursorEl = q('[data-rw-cursor]')
    this._lb = q('[data-rw-lb]')
    this._lbStage = q('[data-rw-lb-stage]')
    this._lbKicker = q('[data-rw-lb-kicker]')
    this._lbName = q('[data-rw-lb-name]')
    this._live = q('[data-rw-live]')
    this._piecesEl = q('[data-rw-pieces]')
    this._autoBtn = q('[data-rw-auto]')
    this._panelEl = q('.rw__panel')
    this._ticks = Array.from(root.querySelectorAll('[data-rw-tick]'))
    this._panels = Array.from(root.querySelectorAll('[data-rw-panel]'))
    this._heroes = Array.from(root.querySelectorAll('[data-rw-hero]'))

    const start = this._reducedMotion ? 0 : 1.15
    this._bodies = Array.from(this._actorsEl.querySelectorAll('[data-rw-model]')).map((el, a) => ({
      a, look: a % this._n, el, hit: el.querySelector('[data-rw-go]'), w: 320, lastBlur: '',
      x: a + start, g: a + start, vel: 0, from: a, trip: false,
    }))
    this._target = 0
    this._cur = -start
    this._vel = 0

    this._latchedW = window.innerWidth
    this._latchedVh = window.innerHeight
    this._stageW = 1000
    this._stageH = 600
    this._unit = 300
    this._fs = 1.08
    this._mode = window.innerWidth <= PHONE ? this._mobileStyle : this._desktopStyle
    this._openSheet = null
    this._panelPending = -1
    this._sheetHost = null

    for (const img of root.querySelectorAll('img[data-model-image]')) decodeImg(img)
    this._detectFeet()
    this._initPickers()
    this._initCursor()
    this._measure()
    this._initObservers()
    this._bindEvents()

    this._setIndex(0, true)
    this._setStill(false)
    this._kick()
    if (this._autoplayWanted && !this._reducedMotion) this._play(true)
  }

  _on(el, type, fn, opt) {
    el.addEventListener(type, fn, opt)
    this._listeners.push(() => el.removeEventListener(type, fn, opt))
  }

  destroy() {
    cancelAnimationFrame(this._raf)
    cancelAnimationFrame(this._cursorRaf)
    clearTimeout(this._autoTimer)
    clearTimeout(this._lbClearTimer)
    clearTimeout(this._resizeTimer)
    clearTimeout(this._revealTimer)
    this._visObs?.disconnect()
    this._revObs?.disconnect()
    this._resObs?.disconnect()
    this._listeners.forEach((off) => off())
    this._listeners = []
    this._dockAllSheets()
    if (this._lbStage) this._lbStage.replaceChildren()
  }

  _wrapN(v) { return ((v % this._N) + this._N) % this._N }
  _wrapn(v) { return ((v % this._n) + this._n) % this._n }
  _mobile() { return window.innerWidth <= PHONE }
  get _touch() { return this._noHover || this._mobile() }
  /** stage x (computed left-to-right) → screen x, mirrored in Arabic */
  _sx(x) { return this._dir === 1 ? x : this._stageW - x }

  /* Lift the figure so transparent padding under the feet doesn't make her float. */
  _detectFeet() {
    this._heroes.forEach((hero, lookIdx) => {
      const url = hero.getAttribute('data-probe')
      if (!url) return
      const probe = new Image()
      probe.crossOrigin = 'anonymous'
      probe.onload = () => {
        try {
          const w = 48
          const h = Math.max(1, Math.round((probe.naturalHeight / probe.naturalWidth) * w))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          if (!ctx) return
          ctx.drawImage(probe, 0, 0, w, h)
          const data = ctx.getImageData(0, 0, w, h).data
          let lastRow = h - 1
          outer: for (let y = h - 1; y >= 0; y--) {
            for (let x = 0; x < w; x++) {
              if (data[(y * w + x) * 4 + 3] > 40) { lastRow = y; break outer }
            }
          }
          const val = clamp((h - 1 - lastRow) / h, 0, 0.4).toFixed(4)
          hero.querySelector('.rw__art')?.style.setProperty('--rw-foot', val)
          for (const b of this._bodies) {
            if (b.look === lookIdx) b.el.querySelector('.rw__art')?.style.setProperty('--rw-foot', val)
          }
        } catch { /* canvas tainted: keep offset 0 */ }
      }
      probe.src = url
    })
  }

  _initPickers() {
    for (const picker of this.root.querySelectorAll('[data-rw-picker]')) {
      const card = picker.closest('.rw__item')
      const script = picker.querySelector('[data-rw-variants]')
      if (!card || !script) continue
      try { picker._variants = JSON.parse(script.textContent || '[]') } catch { picker._variants = [] }
      card._picker = picker
      this._syncPicker(card, picker, false)
    }
  }

  _syncPicker(card, picker, markTouched) {
    const variants = picker._variants || []
    const radios = Array.from(picker.querySelectorAll('input[type="radio"]'))
    const selectedVals = []
    for (const r of radios) if (r.checked) selectedVals[Number(r.dataset.rwOption || 0)] = r.value
    const match = variants.find((v) => selectedVals.every((val, idx) => v.o[idx] === val))
    for (const r of radios) {
      const optIdx = Number(r.dataset.rwOption || 0)
      const avail = variants.some((v) => v.a && v.o[optIdx] === r.value && selectedVals.every((val, idx) => idx === optIdx || v.o[idx] === val))
      r.closest('.rw__pill')?.classList.toggle('is-unavailable', !avail)
    }
    const confirmBtn = picker.querySelector('[data-rw-confirm]')
    const confirmLbl = picker.querySelector('[data-rw-confirm-label]')
    if (match && match.a) {
      card.dataset.selected = String(match.id)
      if (markTouched) card.dataset.touched = '1'
      if (confirmBtn) confirmBtn.disabled = false
      if (confirmLbl) confirmLbl.textContent = confirmLbl.dataset.add || ''
    } else {
      delete card.dataset.selected
      if (confirmBtn) confirmBtn.disabled = true
      if (confirmLbl) confirmLbl.textContent = this.o.msgSoldout
    }
  }

  _initCursor() {
    const fineHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (!fineHover || !this._cursorEl) {
      this._cursorEl?.setAttribute('hidden', '')
      this._cursorEl = null
      return
    }
    this.root.classList.add('rw--cursor')
    const stepCursor = () => {
      this._cursorRaf = 0
      if (!this._cursorEl || !this._cursorOn) return
      const f = this._reducedMotion ? 1 : 0.18
      this._cx += (this._tx - this._cx) * f
      this._cy += (this._ty - this._cy) * f
      this._cursorEl.style.transform = `translate3d(${this._cx.toFixed(1)}px, ${this._cy.toFixed(1)}px, 0)`
      if (Math.abs(this._tx - this._cx) >= 0.2 || Math.abs(this._ty - this._cy) >= 0.2) this._cursorRaf = requestAnimationFrame(stepCursor)
    }
    this._on(this._stage, 'pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      const rect = this._stage.getBoundingClientRect()
      this._tx = e.clientX - rect.left
      this._ty = e.clientY - rect.top
      if (!this._cursorOn) {
        this._cursorOn = true
        this._cx = this._tx
        this._cy = this._ty
        this._cursorEl.style.transform = `translate3d(${this._cx.toFixed(1)}px, ${this._cy.toFixed(1)}px, 0)`
        this._cursorEl.classList.add('is-on')
      } else if (!this._cursorRaf) this._cursorRaf = requestAnimationFrame(stepCursor)
      if (!this._dragging) {
        const t = e.target
        const isPin = t instanceof Element && Boolean(t.closest('.rw__pin'))
        const isHit = t instanceof Element && Boolean(t.closest('.rw__hit'))
        const isZoom = t instanceof Element && Boolean(t.closest('.rw__zoom'))
        this._cursorEl.classList.toggle('is-link', isPin || isHit)
        this._cursorEl.classList.toggle('is-view', !isPin && !isHit && isZoom)
      } else this._cursorEl.classList.remove('is-link', 'is-view')
    })
    this._on(this._stage, 'pointerleave', () => {
      this._cursorOn = false
      this._cursorEl.classList.remove('is-on', 'is-link', 'is-view')
      cancelAnimationFrame(this._cursorRaf)
      this._cursorRaf = 0
    })
  }

  _measure() {
    const mobile = this._mobile()
    const prevMode = this._mode
    this._mode = mobile ? this._mobileStyle : this._desktopStyle
    if (prevMode !== this._mode && !mobile) this._dockAllSheets()

    if (mobile) {
      if (window.innerWidth !== this._latchedW || Math.abs(window.innerHeight - this._latchedVh) >= 160) {
        this._latchedW = window.innerWidth
        this._latchedVh = window.innerHeight
      }
      const frameH = Math.round((this._latchedVh * clamp(this._mHeightVh, 50, 120)) / 100)
      this.root.style.setProperty('--rw-frame-h', `${frameH}px`)
    } else if (this._fit) {
      // the store header is sticky: the runway fills the rest of the screen
      let headerH = 0
      for (const el of document.querySelectorAll('.site-header, .announce-bar')) {
        if (el.contains(this.root)) continue
        const r = el.getBoundingClientRect()
        if (r.height > 0) headerH += r.height
      }
      this.root.style.setProperty('--rw-frame-h', `${Math.max(380, Math.round(window.innerHeight - headerH))}px`)
    }

    const rect = this._stage.getBoundingClientRect()
    const W = Math.max(200, rect.width)
    const H = Math.max(200, rect.height)
    this._stageW = W
    this._stageH = H

    const isRing = this._mode === 'ring'
    this._fs = isRing ? 1.08 : 1
    this._stage.style.setProperty('--rw-fs', String(this._fs))
    const modelH = isRing
      ? Math.max(200, Math.round((H - 34 - 18) / 1.08))
      : Math.max(200, Math.round(H - (mobile ? 24 : 36) - 18))
    this._stage.style.setProperty('--rw-model-h', `${modelH}px`)

    const hx = this._sx(isRing ? 0.5 * W : mobile ? 0.3 * W : 0.4 * W)
    const hy = isRing ? 34 : mobile ? 22 : 36
    this._stage.style.setProperty('--rw-hx', `${hx.toFixed(1)}px`)
    this._stage.style.setProperty('--rw-hy', `${hy}px`)
    this.root.style.setProperty('--rw-ax', `${((hx / W) * 100).toFixed(2)}%`)

    this._unit = isRing ? Math.max(mobile ? 90 : 120, 0.3 * W) : Math.max(90, W * 0.32 * 1.6)
    for (const b of this._bodies) {
      const fig = b.el.querySelector('.rw__figure')
      b.w = (fig && fig.offsetWidth) || Math.round(modelH * 0.5625)
    }
    this._renderAll()
  }

  _initObservers() {
    this._visObs = new IntersectionObserver((entries) => {
      this._visible = entries.some((e) => e.isIntersecting)
      if (this._visible) this._kick()
    }, { threshold: 0 })
    this._visObs.observe(this.root)

    if (this._reducedMotion) this.root.classList.add('is-revealed')
    else {
      this._revObs = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this._revObs.disconnect()
          requestAnimationFrame(() => requestAnimationFrame(() => this.root.classList.add('is-revealed')))
        }
      }, { threshold: 0, rootMargin: '0px 0px -22% 0px' })
      this._revObs.observe(this.root)
      // never leave the section invisible if the observer is slow (background tab, old browser)
      this._revealTimer = window.setTimeout(() => this.root.classList.add('is-revealed'), 1500)
    }

    this._resObs = new ResizeObserver(() => this._measure())
    this._resObs.observe(this._stage)
    this._on(window, 'resize', () => {
      clearTimeout(this._resizeTimer)
      this._resizeTimer = window.setTimeout(() => this._measure(), 120)
    }, { passive: true })
    this._on(document, 'visibilitychange', () => {
      if (!document.hidden && this._visible) { this._lastTs = 0; this._kick() }
    })
  }

  _bindEvents() {
    const root = this.root
    // a drag must not end in a click on whatever is under the pointer
    this._on(root, 'click', (e) => {
      if (performance.now() - this._dragMovedAt < 60) { e.preventDefault(); e.stopPropagation() }
    }, true)
    this._on(root, 'click', (e) => this._handleClick(e))
    this._on(root, 'change', (e) => {
      const t = e.target
      if (!(t instanceof HTMLInputElement)) return
      if (t.closest('.rw__panel')) this._engage()
      const picker = t.closest('[data-rw-picker]')
      const card = t.closest('.rw__item')
      if (picker && card) this._syncPicker(card, picker, true)
    })

    if (this._panelEl) {
      this._on(this._panelEl, 'pointerenter', (e) => { if (e.pointerType === 'mouse') this._panelHover = true })
      this._on(this._panelEl, 'pointerleave', (e) => {
        if (e.pointerType === 'mouse') { this._panelHover = false; if (this._playing) this._restartAutoBar() }
      })
      this._on(this._panelEl, 'pointerover', (e) => {
        if (e.pointerType !== 'mouse') return
        const card = e.target instanceof Element ? e.target.closest('.rw__item') : null
        if (card) this._hot(card.dataset.rwCard, false)
      })
      this._on(this._panelEl, 'pointerout', (e) => {
        if (e.pointerType !== 'mouse') return
        const card = e.target instanceof Element ? e.target.closest('.rw__item') : null
        if (!card) return
        if (e.relatedTarget instanceof Node && card.contains(e.relatedTarget)) return
        this._clearHot()
      })
    }

    // keys follow the screen: in Arabic the next look is to the left
    this._on(this._stage, 'keydown', (e) => {
      const fwd = this._dir === 1 ? 'ArrowRight' : 'ArrowLeft'
      const back = this._dir === 1 ? 'ArrowLeft' : 'ArrowRight'
      if (e.key === fwd) { e.preventDefault(); this._next() }
      else if (e.key === back) { e.preventDefault(); this._prev() }
      else if (e.key === 'Enter' && e.target === this._stage) { e.preventDefault(); this._openLightbox() }
    })
    this._on(root, 'keydown', (e) => {
      if (e.key !== 'Escape') return
      if (this._openSheet) this._closePhoneSheet(true)
      else if (this._zoomed) this._closeLightbox()
    })

    this._on(this._stage, 'wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      const now = performance.now()
      if (now < this._wheelLockUntil) return
      this._wheelAcc += e.deltaX * this._dir
      if (Math.abs(this._wheelAcc) > 45) {
        if (this._wheelAcc > 0) this._next(); else this._prev()
        this._wheelAcc = 0
        this._wheelLockUntil = now + 520
      }
    }, { passive: false })

    let activePid = -1, startX = 0, startY = 0, startTarget = 0, abandoned = false, samples = []
    this._on(this._stage, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (this._zoomed) return
      activePid = e.pointerId
      startX = e.clientX
      startY = e.clientY
      startTarget = this._target
      abandoned = false
      samples = [{ x: e.clientX, t: performance.now() }]
    })

    const finishDrag = (e) => {
      if (e.pointerId !== activePid) return
      activePid = -1
      if (!this._dragging) return
      this._dragging = false
      root.classList.remove('is-dragging')
      this._dragMovedAt = performance.now()
      try { if (this._stage.hasPointerCapture(e.pointerId)) this._stage.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
      const dx = (e.clientX - startX) * this._dir
      const first = samples[0] || { x: startX, t: performance.now() }
      const last = samples[samples.length - 1] || first
      const vx = ((last.x - first.x) / Math.max(1, last.t - first.t)) * this._dir // px/ms
      const sign = -1
      const from = Math.round(startTarget)
      if (this._mobile()) {
        // phones: one look per swipe
        if (Math.abs(dx) > 30 || Math.abs(vx) > 0.3) this._moveTo(from + sign * (dx > 0 ? 1 : -1))
        else this._moveTo(from)
      } else {
        let i = Math.round(this._target + (sign * vx * 160) / this._unit)
        if (i === from && Math.abs(vx) > 0.3) i = from + sign * (vx > 0 ? 1 : -1)
        this._moveTo(clamp(i, from - 2, from + 2))
      }
    }

    this._on(this._stage, 'pointermove', (e) => {
      if (e.pointerId !== activePid || abandoned) return
      if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) { finishDrag(e); return }
      const dx = e.clientX - startX
      const dy = e.clientY - startY
      if (!this._dragging) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { abandoned = true; activePid = -1; return }
        if (Math.abs(dx) > 8 && Math.abs(dx) > 1.2 * Math.abs(dy)) {
          this._dragging = true
          root.classList.add('is-dragging')
          this._setStill(false)
          try { this._stage.setPointerCapture(e.pointerId) } catch { /* ignore */ }
        } else return
      }
      samples.push({ x: e.clientX, t: performance.now() })
      if (samples.length > 6) samples.shift()
      this._target = startTarget - (dx * this._dir) / this._unit
      this._kick()
    })
    this._on(this._stage, 'pointerup', finishDrag)
    this._on(this._stage, 'pointercancel', finishDrag)
  }

  _handleClick(e) {
    const t = e.target
    if (!(t instanceof Element)) return
    if (t.closest('.rw__panel') && t.closest('button, a, input, select, label')) this._engage()

    if (t.closest('[data-rw-pick-close]')) { this._closePhoneSheet(true); return }
    if (t.closest('[data-rw-zoom-close]')) { this._closeLightbox(); return }
    if (this._zoomed && this._lb && this._lb.contains(t)) {
      if (!t.closest('.rw__lb-model') && !t.closest('.rw__lb-top')) { this._closeLightbox(); return }
    }
    if (t.closest('[data-rw-zoom]')) { this._openLightbox(); return }
    if (t.closest('[data-rw-next]')) { this._next(); return }
    if (t.closest('[data-rw-prev]')) { this._prev(); return }
    const tick = t.closest('[data-rw-tick]')
    if (tick) { this._go(Number(tick.getAttribute('data-rw-tick'))); return }
    if (t.closest('[data-rw-auto]')) {
      if (!this._playing) { this._engaged = false; this._play(true) } else this._play(false)
      return
    }
    const pin = t.closest('[data-rw-pin]')
    if (pin) { this._engage(); this._hot(pin.getAttribute('data-rw-pin'), true); return }
    const goBtn = t.closest('[data-rw-go]')
    if (goBtn) {
      const body = this._bodies.find((b) => b.el === goBtn.closest('[data-rw-model]'))
      if (body) {
        const base = Math.round(this._target)
        let k = this._wrapN(body.a - base)
        if (k > this._N / 2) k -= this._N
        if (k !== 0 && Math.abs(k) < this._N / 2) this._moveTo(base + k)
        else if (k === 0) this._openLightbox()
      }
      return
    }
    const confirmBtn = t.closest('[data-rw-confirm]')
    if (confirmBtn) {
      const picker = confirmBtn.closest('[data-rw-picker]')
      const card = (this._openSheet && this._openSheet.picker === picker && this._openSheet.card) || confirmBtn.closest('.rw__item')
      if (card && picker) { this._engage(); this._confirmSingle(card, picker) }
      return
    }
    const addBtn = t.closest('[data-rw-add]')
    if (addBtn) {
      const card = addBtn.closest('.rw__item')
      if (card) { this._engage(); this._toggleCardPicker(card) }
      return
    }
    const allBtn = t.closest('[data-rw-all]')
    if (allBtn) {
      const panel = allBtn.closest('[data-rw-panel]')
      if (panel) { this._engage(); this._addFullLook(panel) }
    }
  }

  _engage() {
    if (!this._engaged) { this._engaged = true; this._play(false) }
  }

  _play(on) {
    this._playing = Boolean(on)
    this.root.classList.toggle('is-playing', this._playing)
    if (this._autoBtn) {
      this._autoBtn.classList.toggle('is-playing', this._playing)
      this._autoBtn.setAttribute('aria-pressed', this._playing ? 'true' : 'false')
      this._autoBtn.setAttribute('aria-label', this._playing ? this.o.pauseLabel : this.o.playLabel)
    }
    if (this._playing) this._restartAutoBar()
    else {
      clearTimeout(this._autoTimer)
      for (const tk of this._ticks) tk.classList.remove('is-run')
    }
  }

  _restartAutoBar() {
    clearTimeout(this._autoTimer)
    for (const tk of this._ticks) tk.classList.remove('is-run')
    if (!this._playing) return
    const cur = this._ticks[this._index]
    if (cur) { void cur.offsetWidth; cur.classList.add('is-run') }
    this._autoTimer = window.setTimeout(() => {
      if (this._playing && this._visible && !this._dragging && !document.hidden && !this._panelHover && !this._zoomed && !this._engaged) this._next()
      else if (this._playing) this._restartAutoBar()
    }, this._speed)
  }

  _next() { this._moveTo(Math.round(this._target) + 1) }
  _prev() { this._moveTo(Math.round(this._target) - 1) }
  _go(i) {
    let d = this._wrapn(i - this._index)
    if (d > this._n / 2) d -= this._n
    this._moveTo(Math.round(this._target) + d)
  }
  _moveTo(T) {
    this._target = T
    this._setStill(false)
    this._setIndex(this._wrapn(T), false)
    this._kick()
  }
  _setStill(on) {
    if (this._still === on) return
    this._still = on
    this.root.classList.toggle('rw--still', on)
    if (on && this._panelPending >= 0) this._showPanel(this._panelPending)
  }

  _setIndex(i, silent) {
    const prev = this._index
    this._index = i
    const isRing = this._mode === 'ring'
    for (const b of this._bodies) {
      let k = this._wrapN(b.a - i)
      if (isRing && k > this._N / 2) k -= this._N
      const ok = k !== 0 && (isRing ? Math.abs(k) <= 2 : k <= 3)
      if (ok) { b.el.removeAttribute('aria-hidden'); if (b.hit) b.hit.tabIndex = 0 }
      else { b.el.setAttribute('aria-hidden', 'true'); if (b.hit) b.hit.tabIndex = -1 }
    }
    this.root.style.setProperty('--rw-progress', ((i + 1) / this._n).toFixed(3))
    if (silent) return

    if (this._zoomed) this._closeLightbox()
    if (this._openSheet) this._closePhoneSheet(false)

    this._heroes.forEach((h, idx) => {
      const isOn = idx === i
      h.classList.toggle('is-on', isOn)
      h.classList.toggle('was', idx === prev && idx !== i)
      if (isOn) h.removeAttribute('aria-hidden'); else h.setAttribute('aria-hidden', 'true')
      const z = h.querySelector('[data-rw-zoom]')
      if (z) z.tabIndex = isOn ? 0 : -1
    })
    if (!this._reducedMotion) {
      this._stage.classList.remove('is-sweep')
      void this._stage.offsetWidth
      this._stage.classList.add('is-sweep')
    }
    if (this._live && this._heroes[i]) this._live.textContent = this._heroes[i].getAttribute('data-label') || ''
    this._ticks.forEach((tk, idx) => {
      tk.setAttribute('aria-current', idx === i ? 'true' : 'false')
      tk.classList.toggle('is-past', idx < i)
    })
    if (this._touch && !this._still) { this._panelPending = i; return this._afterIndex() }
    this._showPanel(i)
    this._afterIndex()
  }

  _afterIndex() {
    this._clearHot()
    if (this._playing) this._restartAutoBar()
  }

  _showPanel(i) {
    this._panelPending = -1
    for (const p of this._panels) {
      p.hidden = Number(p.getAttribute('data-rw-panel')) !== i
      p.classList.remove('is-in')
    }
    const active = this._panels[i]
    if (active) {
      void active.offsetWidth
      active.classList.add('is-in')
      if (this._piecesEl) {
        this._piecesEl.textContent = active.getAttribute('data-pieces') || ''
        this._piecesEl.classList.remove('is-swap')
        void this._piecesEl.offsetWidth
        this._piecesEl.classList.add('is-swap')
      }
    }
  }

  _kick() {
    if (!this._visible || document.hidden || this._raf) return
    this._lastTs = 0
    this._raf = requestAnimationFrame((ts) => this._tick(ts))
  }

  _tick(ts) {
    this._raf = 0
    if (!this._visible || document.hidden) return
    const dt = this._lastTs ? Math.min(0.034, (ts - this._lastTs) / 1000) : 1 / 60
    this._lastTs = ts
    let moving = this._dragging

    if (this._mode === 'ring') {
      if (this._reducedMotion) {
        this._cur = this._target
        this._vel = 0
      } else if (this._dragging) {
        // follow the finger with a short ease: touch events arrive unevenly on phones,
        // so copying each one straight to the ring makes it judder
        const d = this._target - this._cur
        this._cur += d * (1 - Math.exp(-dt / 0.045))
        this._vel = d / 0.045
        if (Math.abs(d) > 0.0005) moving = true
      } else {
        const h = dt / 3
        for (let s = 0; s < 3; s++) {
          const acc = -this._K * (this._cur - this._target) - this._C * this._vel
          this._vel += acc * h
          this._cur += this._vel * h
        }
        if (Math.abs(this._cur - this._target) <= 0.0005 && Math.abs(this._vel) <= 0.0005) {
          this._cur = this._target
          this._vel = 0
        } else moving = true
      }
    } else {
      const h = dt / 3
      for (const b of this._bodies) {
        const prevGoal = this._wrapN(b.g)
        const goal = this._wrapN(b.a - this._target)
        if (this._reducedMotion) { b.g = goal; b.x = goal; b.vel = 0; b.trip = false; continue }
        // Loop round the queue only when the model really has to: compare with where it actually is,
        // not its wrapped position (the entrance start a + 1.15 wraps the last copy to ~0.15 and would
        // send it through the front spot, on top of the first model)
        if (Math.abs(goal - prevGoal) > this._N / 2 && Math.abs(goal - b.x) > this._N / 2) { b.trip = true; b.from = b.x }
        const tau = this._dragging ? 0.016 : b.trip ? 0.1 : 0.03 + 0.04 * Math.min(goal, 4)
        b.g += (goal - b.g) * (1 - Math.exp(-dt / tau))
        if (Math.abs(goal - b.g) < 0.0004) b.g = goal
        for (let s = 0; s < 3; s++) {
          const acc = -this._K * (b.x - b.g) - this._C * b.vel
          b.vel += acc * h
          b.x += b.vel * h
        }
        if (b.trip && Math.abs(b.x - goal) < 0.02) b.trip = false
        if (Math.abs(b.x - goal) <= 0.0006 && Math.abs(b.vel) <= 0.0006 && Math.abs(b.g - goal) <= 0.0006) {
          b.x = goal; b.g = goal; b.vel = 0; b.trip = false
        } else moving = true
      }
    }

    if (moving) {
      this._setStill(false)
      this._renderAll()
      this._raf = requestAnimationFrame((n) => this._tick(n))
    } else {
      this._setStill(true)
      this._renderAll()
    }
  }

  _put(b, x0, bottom, scale, opacity, blur, z) {
    const W = this._stageW
    const x = this._sx(x0)
    const half = (b.w * scale) / 2
    let op = opacity
    if (x + half < -4 || x - half > W + 4) op = 0
    const el = b.el
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${(-bottom).toFixed(1)}px, 0) translateX(-50%) scale(${scale.toFixed(4)})`
    // Only touch the other properties when they really change: writing z-index, visibility or
    // filter every frame makes the browser restyle and repaint each model on every frame,
    // which phones can't keep up with (the motion stutters)
    const o = op.toFixed(2)
    if (o !== b.lastOp) { b.lastOp = o; el.style.opacity = o }
    if (z !== b.lastZ) { b.lastZ = z; el.style.zIndex = String(z) }
    const vis = op < 0.01 ? 'hidden' : 'visible'
    if (vis !== b.lastVis) { b.lastVis = vis; el.style.visibility = vis }
    const pe = op < 0.5 ? 'none' : 'auto'
    if (pe !== b.lastPe) { b.lastPe = pe; el.style.pointerEvents = pe }
    if (this._hasBlur && vis === 'visible') {
      // phones: coarser blur steps so the filter is redrawn a few times per move, not every frame
      const stepB = this._touch ? 0.75 : 0.1
      const v = Math.round(Math.min(blur, this._touch ? 3 : 99) / stepB) * stepB
      const f = v <= 0.05 ? '' : `blur(${v.toFixed(2)}px)`
      if (f !== b.lastBlur) { b.lastBlur = f; el.style.filter = f }
    }
  }

  _renderAll() {
    const W = this._stageW
    const H = this._stageH
    const mobile = this._mobile()

    if (this._mode === 'ring') {
      const cx = 0.5 * W
      const R = (mobile ? 0.72 : 0.62) * W
      const P = (mobile ? 1.9 : 1.65) * W
      const floor = H - 34
      const horizon = 0.36 * H
      const step = (2 * Math.PI) / this._N
      for (const b of this._bodies) {
        let phi = ((b.a - this._cur) * step) % (2 * Math.PI)
        if (phi <= -Math.PI) phi += 2 * Math.PI
        if (phi > Math.PI) phi -= 2 * Math.PI
        const z = R * (1 - Math.cos(phi))
        const persp = P / (P + z)
        const sl = Math.abs(phi) / step
        const scale = persp * (1 + (this._fs - 1) * clamp(1 - sl, 0, 1))
        const x = cx + R * Math.sin(phi) * persp
        const bottom = H - (horizon + (floor - horizon) * persp)
        const blur = sl <= 1 ? 1.8 * sl : Math.min(1.8 + (sl - 1) * 2, 6.5)
        let op = clamp((Math.cos(phi) + 0.55) / 0.3, 0, 1)
        // phones: only the front model and two on each side, the rest are off-screen anyway
        // and each extra blurred layer costs the phone's GPU on every frame
        if (this._touch) op = Math.min(op, clamp((2.7 - sl) / 0.5, 0, 1))
        if (this._still && sl < 0.02) op = 0 // the hero layer takes over
        b.r = { x, bottom, scale, op, blur }
      }
      // stacking order by rank (nearest on top): it only changes when two models swap places,
      // instead of a new z-index for every model on every frame
      const order = this._bodies.slice().sort((p, q) => p.r.scale - q.r.scale)
      order.forEach((b, rank) => this._put(b, b.r.x, b.r.bottom, b.r.scale, b.r.op, b.r.blur, 100 + rank))
      return
    }

    // classic: a diagonal queue walking towards the front figure
    const ax = mobile ? 0.3 : 0.4
    const ay = mobile ? 22 : 36
    const sx = mobile ? 0.32 : 0.125
    const sy = mobile ? 22 : 58
    const sr = 0.76
    const ex = mobile ? 0.55 : 0.38
    const d = mobile ? 4 : 5
    for (const b of this._bodies) {
      const goal = this._wrapN(b.a - this._target)
      let k = b.x
      let e = -1
      if (b.trip && Math.abs(goal - b.from) > 0.001) {
        const u = clamp(Math.abs(b.x - b.from) / Math.abs(goal - b.from), 0, 1)
        if (goal > b.from) { if (u < 0.5) e = 2 * u * 1.4; else k = goal + 2 * (1 - u) }
        else { if (u < 0.5) k = b.from + 2 * u; else e = 2 * (1 - u) * 1.4 }
      } else if (k < 0) e = Math.min(-k, 1.4)

      if (e >= 0) {
        this._put(b, W * (ax - ex * e), ay - 22 * e, 1 + 0.14 * e, Math.max(0, 1 - 1.05 * e), 4 * Math.min(e, 1), 1100)
      } else {
        let op = k <= d - 1 ? 1 - 0.13 * k : Math.max(0, 0.61 * (d - k))
        if (this._still && Math.abs(k) < 0.02) op = 0
        this._put(b, W * (ax + sx * k), ay + sy * k, Math.pow(sr, k), op, Math.min(0.9 * k, 3.2), 1000 - Math.round(10 * k))
      }
    }
  }

  _clearHot() {
    for (const el of this.root.querySelectorAll('.is-hot')) el.classList.remove('is-hot')
  }

  _hot(pinNum, scroll) {
    this._clearHot()
    if (!pinNum) return
    const scope = this._zoomed ? this._lb : this._heroes[this._index]
    scope?.querySelector(`[data-rw-pin="${pinNum}"]`)?.classList.add('is-hot')
    const panel = this._panels[this._index]
    const card = panel?.querySelector(`[data-rw-card="${pinNum}"]`)
    if (!card) return
    card.classList.add('is-hot')
    if (!scroll) return
    const list = panel.querySelector('.rw__items')
    const behavior = this._reducedMotion ? 'auto' : 'smooth'
    if (list && list.scrollWidth > list.clientWidth + 2) {
      const cr = card.getBoundingClientRect()
      const lr = list.getBoundingClientRect()
      list.scrollBy({ left: this._dir === 1 ? cr.left - lr.left - 20 : cr.right - lr.right + 20, behavior })
    } else if (list && list.scrollHeight > list.clientHeight + 2) {
      list.scrollTo({ top: card.offsetTop - list.offsetTop - 12, behavior })
    } else {
      const cr = card.getBoundingClientRect()
      if (cr.top < 0 || cr.bottom > window.innerHeight - 140) window.scrollBy({ top: cr.top - 0.3 * window.innerHeight, behavior })
    }
  }

  /* The front look grows in place into the left column ("popup"), pins and all. */
  _openLightbox() {
    if (this._zoomed || !this._lb || !this._lbStage) return
    const hero = this._heroes[this._index]
    if (!hero) return
    this._engage()
    this._clearHot()
    clearTimeout(this._lbClearTimer)

    const a = hero.querySelector('.rw__figure')?.getBoundingClientRect()
    const morph = hero.querySelector('.rw__morph')
    if (!morph) return
    const clone = morph.cloneNode(true)
    clone.querySelector('[data-rw-zoom]')?.remove()
    for (const p of clone.querySelectorAll('.rw__pin')) p.tabIndex = 0
    const img = clone.querySelector('img[data-model-image]')
    if (img) { img.setAttribute('loading', 'eager'); decodeImg(img) }

    const wrap = document.createElement('div')
    wrap.className = 'rw__lb-model'
    wrap.appendChild(clone)
    this._lbStage.replaceChildren(wrap)

    const sr = this._lbStage.getBoundingClientRect()
    const h = Math.max(160, Math.min(sr.height, sr.width / 0.5625))
    wrap.style.setProperty('--rw-model-h', `${Math.round(h)}px`)
    if (img) img.setAttribute('sizes', `${Math.round(h * 0.5625)}px`)

    if (this._lbKicker) this._lbKicker.textContent = this.o.kicker(this._index)
    if (this._lbName) this._lbName.textContent = hero.getAttribute('data-name') || ''

    this._zoomed = true
    this.root.classList.add('rw--zoom')
    this._lb.setAttribute('aria-hidden', 'false')

    if (!this._reducedMotion && a && a.height > 0) {
      const b = wrap.querySelector('.rw__figure')?.getBoundingClientRect()
      if (b && b.height > 0) {
        wrap.style.transition = 'none'
        wrap.style.transformOrigin = '0 100%'
        wrap.style.transform = `translate3d(${a.left - b.left}px, ${a.bottom - b.bottom}px, 0) scale(${a.height / b.height})`
        void wrap.getBoundingClientRect()
        wrap.style.transition = ''
        wrap.style.transform = ''
      }
    }
    this._lb.querySelector('[data-rw-zoom-close]')?.focus({ preventScroll: true })
  }

  _closeLightbox() {
    if (!this._zoomed || !this._lb || !this._lbStage) return
    this._zoomed = false
    this._clearHot()
    const wrap = this._lbStage.querySelector('.rw__lb-model')
    const heroFig = this._heroes[this._index]?.querySelector('.rw__figure')
    const lbFig = wrap?.querySelector('.rw__figure')
    if (!this._reducedMotion && wrap && heroFig && lbFig) {
      const a = heroFig.getBoundingClientRect()
      const b = lbFig.getBoundingClientRect()
      if (a.height > 0 && b.height > 0) {
        wrap.style.transformOrigin = '0 100%'
        wrap.style.transform = `translate3d(${a.left - b.left}px, ${a.bottom - b.bottom}px, 0) scale(${a.height / b.height})`
      }
    }
    const hadFocus = this._lb.contains(document.activeElement)
    this.root.classList.remove('rw--zoom')
    this._lb.setAttribute('aria-hidden', 'true')
    if (hadFocus) this._stage?.focus({ preventScroll: true })
    clearTimeout(this._lbClearTimer)
    this._lbClearTimer = window.setTimeout(() => {
      if (!this._zoomed && this._lbStage) this._lbStage.replaceChildren()
    }, this._reducedMotion ? 0 : 950)
  }

  _pickerOf(card) {
    return (this._openSheet && this._openSheet.card === card && this._openSheet.picker) || card._picker || card.querySelector('[data-rw-picker]')
  }

  _toggleCardPicker(card) {
    if (card.classList.contains('is-added') || card.classList.contains('is-loading')) return
    const picker = this._pickerOf(card)
    if (!picker) return
    const mobile = this._mobile()
    if (card.classList.contains('is-picking')) {
      if (mobile) this._closePhoneSheet(false)
      else {
        picker.hidden = true
        card.classList.remove('is-picking')
        card.querySelector('[data-rw-add]')?.setAttribute('aria-expanded', 'false')
      }
      return
    }
    if (mobile) this._openPhoneSheet(card, picker)
    else {
      picker.hidden = false
      card.classList.add('is-picking')
      card.querySelector('[data-rw-add]')?.setAttribute('aria-expanded', 'true')
      picker.querySelector('input[type="radio"]:checked')?.focus({ preventScroll: true })
    }
  }

  /* Phones: the size picker slides up as a bottom sheet (moved to <body>, docked back on close). */
  _openPhoneSheet(card, picker) {
    if (this._openSheet) this._closePhoneSheet(false)
    const host = document.createElement('div')
    host.className = 'rw-sheet-host'
    host.dir = document.documentElement.dir || 'ltr'
    const cs = getComputedStyle(this.root)
    for (const prop of ['--rw-panel', '--rw-text', '--rw-muted', '--rw-line', '--rw-accent', '--rw-on-accent', '--rw-btn-bg', '--rw-btn-fg',
      '--rw-btn-radius', '--rw-pill-radius', '--rw-bar-r', '--rw-thumb-radius', '--rw-pt-size', '--rw-price', '--rw-opt', '--rw-ease',
      '--rw-ease-sheet', '--rw-ease-spring', '--rw-hf']) host.style.setProperty(prop, cs.getPropertyValue(prop))
    host.style.fontFamily = cs.fontFamily
    host.style.color = cs.color

    const scrim = document.createElement('button')
    scrim.type = 'button'
    scrim.className = 'rw__pick-scrim'
    scrim.setAttribute('data-rw-pick-close', '')
    scrim.tabIndex = -1
    scrim.setAttribute('aria-hidden', 'true')
    host.appendChild(scrim)
    host.appendChild(picker)
    document.body.appendChild(host)

    picker.hidden = false
    card.classList.add('is-picking')
    this.root.classList.add('rw--picking')
    card.querySelector('[data-rw-add]')?.setAttribute('aria-expanded', 'true')

    host.addEventListener('click', (e) => this._handleClick(e))
    host.addEventListener('change', (e) => {
      if (!(e.target instanceof HTMLInputElement)) return
      this._engage()
      this._syncPicker(card, picker, true)
    })
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape') this._closePhoneSheet(true) })

    this._openSheet = { card, picker, host }
    this._sheetHost = host
    requestAnimationFrame(() => { if (this._sheetHost === host) host.classList.add('is-open') })
    picker.querySelector('input[type="radio"]:checked')?.focus({ preventScroll: true })
  }

  _closePhoneSheet(restoreFocus) {
    if (!this._openSheet) return
    const { card, picker, host } = this._openSheet
    this._openSheet = null
    this._sheetHost = null
    picker.hidden = true
    card.appendChild(picker)
    card.classList.remove('is-picking')
    this.root.classList.remove('rw--picking')
    const addBtn = card.querySelector('[data-rw-add]')
    if (addBtn) {
      addBtn.setAttribute('aria-expanded', 'false')
      if (restoreFocus) addBtn.focus({ preventScroll: true })
    }
    host.remove()
  }

  _dockAllSheets() { if (this._openSheet) this._closePhoneSheet(false) }

  _add(ids) {
    // throws on failure; the page adds to the bag (local, so it can't fail on the network)
    this.o.onAdd(ids)
  }

  _confirmSingle(card, picker) {
    if (card.classList.contains('is-added') || card.classList.contains('is-loading')) return
    this._syncPicker(card, picker, true)
    const variantId = Number(card.dataset.selected)
    if (!Number.isSafeInteger(variantId)) return
    const panel = card.closest('[data-rw-panel]')
    const msgEl = panel?.querySelector('[data-rw-msg]')
    if (msgEl) msgEl.textContent = ''
    try {
      this._add([variantId])
      this._markCardAdded(card, picker)
      if (panel) this._checkPanelComplete(panel)
    } catch {
      if (msgEl) msgEl.textContent = this.o.msgError
    }
  }

  _markCardAdded(card, picker) {
    if (this._openSheet && this._openSheet.card === card) this._closePhoneSheet(false)
    else if (picker) picker.hidden = true
    card.classList.remove('is-picking')
    card.classList.add('is-added')
    const addBtn = card.querySelector('[data-rw-add]')
    if (addBtn) {
      addBtn.removeAttribute('aria-expanded')
      const lbl = addBtn.getAttribute('data-added-label')
      if (lbl) addBtn.setAttribute('aria-label', lbl)
    }
    if (this._mobile() && !this._reducedMotion && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(12) } catch { /* ignore */ }
    }
  }

  /* Adds every piece whose size she chose; opens the pickers of the rest. Never guesses a size. */
  _addFullLook(panel) {
    if (panel.classList.contains('is-complete')) return
    const cta = panel.querySelector('[data-rw-all]')
    if (!cta || cta.classList.contains('is-loading')) return
    const msgEl = panel.querySelector('[data-rw-msg]')
    if (msgEl) msgEl.textContent = ''

    const ready = []
    const pending = []
    for (const c of panel.querySelectorAll('.rw__item')) {
      if (c.classList.contains('is-added')) continue
      const picker = this._pickerOf(c)
      if (picker?.querySelector('[data-rw-confirm]')?.disabled) continue // sold out
      const sel = Number(c.dataset.selected)
      if (c.dataset.touched === '1' && Number.isSafeInteger(sel)) ready.push({ card: c, picker, id: sel })
      else pending.push({ card: c, picker })
    }

    if (ready.length) {
      try {
        this._add(ready.map((r) => r.id))
        for (const r of ready) this._markCardAdded(r.card, r.picker)
        this._checkPanelComplete(panel)
      } catch {
        if (msgEl) msgEl.textContent = this.o.msgError
        return
      }
    }

    if (pending.length) {
      if (this._mobile()) this._openPhoneSheet(pending[0].card, pending[0].picker)
      else {
        for (const p of pending) {
          if (!p.picker) continue
          p.picker.hidden = false
          p.card.classList.add('is-picking')
          p.card.querySelector('[data-rw-add]')?.setAttribute('aria-expanded', 'true')
        }
      }
      pending[0].card.scrollIntoView({ behavior: this._reducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' })
      if (msgEl) msgEl.textContent = this.o.msgChoose(pending.map((p) => p.card.getAttribute('data-title') || '').filter(Boolean))
    }
  }

  _checkPanelComplete(panel) {
    const cards = Array.from(panel.querySelectorAll('.rw__item'))
    if (cards.length >= 1 && cards.every((c) => c.classList.contains('is-added'))) {
      panel.classList.add('is-complete')
      const msgEl = panel.querySelector('[data-rw-msg]')
      if (msgEl) msgEl.textContent = ''
    }
  }
}
