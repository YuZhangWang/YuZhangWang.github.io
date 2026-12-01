(function () {
  'use strict'

  function installPressureObserverFallback() {
    if (typeof globalThis.PressureObserver === 'function') return

    class FramePressureObserver {
      constructor(callback) {
        this.callback = callback
        this.frameHandle = 0
        this.timer = 0
        this.lastFrameTime = 0
        this.maxFrameGap = 0
        this.totalFrameGap = 0
        this.frameCount = 0
        this.lastState = 'nominal'
      }

      observe(source, options) {
        if (source !== 'cpu') {
          return Promise.reject(new Error('Only CPU pressure is supported'))
        }

        this.stop()
        this.lastFrameTime = performance.now()

        var sampleFrame = (now) => {
          if (document.hidden) {
            this.resetSample(now)
          } else {
            var gap = now - this.lastFrameTime
            this.lastFrameTime = now
            if (gap > 0 && gap < 2000) {
              this.maxFrameGap = Math.max(this.maxFrameGap, gap)
              this.totalFrameGap += gap
              this.frameCount += 1
            }
          }
          this.frameHandle = requestAnimationFrame(sampleFrame)
        }

        var interval = options && options.sampleInterval
          ? Math.max(500, options.sampleInterval)
          : 2000

        this.frameHandle = requestAnimationFrame(sampleFrame)
        this.timer = window.setInterval(() => {
          if (document.hidden || this.frameCount === 0) {
            this.resetSample(performance.now())
            return
          }

          var averageGap = this.totalFrameGap / this.frameCount
          var state = 'nominal'
          if (this.maxFrameGap >= 320 || averageGap >= 80) {
            state = 'critical'
          } else if (this.maxFrameGap >= 150 || averageGap >= 50) {
            state = 'serious'
          } else if (this.maxFrameGap >= 70 || averageGap >= 30) {
            state = 'fair'
          }

          if (state !== this.lastState) {
            this.lastState = state
            this.callback([{ state: state, at: Date.now() }])
          }

          this.maxFrameGap = 0
          this.totalFrameGap = 0
          this.frameCount = 0
        }, interval)

        this.callback([{ state: this.lastState, at: Date.now() }])
        return Promise.resolve()
      }

      resetSample(now) {
        this.lastFrameTime = now
        this.maxFrameGap = 0
        this.totalFrameGap = 0
        this.frameCount = 0
      }

      stop() {
        if (this.frameHandle) cancelAnimationFrame(this.frameHandle)
        if (this.timer) clearInterval(this.timer)
        this.frameHandle = 0
        this.timer = 0
      }

      disconnect() {
        this.stop()
      }
    }

    globalThis.PressureObserver = FramePressureObserver
  }

  function installAudioUnlock() {
    var NativeAudioContext = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!NativeAudioContext || NativeAudioContext.__airconSiteWrapped) return

    var contexts = new Set()

    function WrappedAudioContext() {
      var context = new NativeAudioContext(...arguments)
      contexts.add(context)
      return context
    }

    WrappedAudioContext.prototype = NativeAudioContext.prototype
    Object.setPrototypeOf(WrappedAudioContext, NativeAudioContext)
    WrappedAudioContext.__airconSiteWrapped = true

    globalThis.AudioContext = WrappedAudioContext
    if (globalThis.webkitAudioContext) {
      globalThis.webkitAudioContext = WrappedAudioContext
    }

    var primed = false
    var unlock = function () {
      contexts.forEach(function (context) {
        if (context.state === 'suspended') {
          Promise.resolve(context.resume()).catch(function () {})
        }
      })

      if (primed) return
      primed = true

      try {
        var context = new NativeAudioContext()
        var buffer = context.createBuffer(1, 1, context.sampleRate || 44100)
        var source = context.createBufferSource()
        source.buffer = buffer
        source.connect(context.destination)
        source.start(0)
        Promise.resolve(context.resume()).catch(function () {})
        window.setTimeout(function () {
          Promise.resolve(context.close()).catch(function () {})
        }, 120)
      } catch {}
    }

    ;['pointerdown', 'touchstart', 'keydown'].forEach(function (eventName) {
      document.addEventListener(eventName, unlock, {
        capture: true,
        passive: true
      })
    })
  }

  function restoreMutedAudioOnce() {
    var migrationKey = 'yuzhang-wang:air-conditioner-sound-restored-v1'

    try {
      if (window.localStorage.getItem(migrationKey) === 'done') return

      ;['ac:state', 'yuzhang-wang:air-conditioner'].forEach(function (key) {
        var raw = window.localStorage.getItem(key)
        if (!raw) return

        try {
          var state = JSON.parse(raw)
          if (state && state.sound === 'mute') {
            state.sound = 'normal'
            window.localStorage.setItem(key, JSON.stringify(state))
          }
        } catch {}
      })

      window.localStorage.setItem(migrationKey, 'done')
    } catch {}
  }

  var hiddenChipText = [
    '遥控器悬浮窗',
    '独立遥控器',
    '收回遥控器',
    '语音控制',
    '正在听指令…'
  ]

  function markRemoved(element) {
    if (!element || element.hasAttribute('data-aircon-site-removed')) return
    element.setAttribute('data-aircon-site-removed', '')
    element.setAttribute('aria-hidden', 'true')
    element.hidden = true

    if (element.tagName === 'BUTTON') {
      element.disabled = true
      element.tabIndex = -1
    }
  }

  function removeUnsupportedFeatures(root) {
    var scope = root && root.querySelectorAll ? root : document

    scope.querySelectorAll('.ac-chip').forEach(function (button) {
      var text = button.textContent.trim()
      var title = button.getAttribute('title') || ''
      if (
        hiddenChipText.indexOf(text) !== -1
        || /遥控器悬浮窗|独立遥控器|收回遥控器|语音控制/.test(title)
      ) {
        markRemoved(button)
      }
    })

    scope.querySelectorAll('.ac-panel__row').forEach(function (row) {
      var label = row.querySelector('.ac-panel__label')
      if (label && label.textContent.trim() === '小爱语音口令') {
        markRemoved(row)
      }
    })

    scope.querySelectorAll('.ac-remote-dock').forEach(markRemoved)

    scope.querySelectorAll('.ac-actions__caption').forEach(function (caption) {
      var idleText = '跟随电脑 CPU 负载自动开启制冷'
      var isIdle = caption.textContent.trim() === idleText

      caption.hidden = isIdle
      caption.setAttribute(
        'data-aircon-cooling-status',
        isIdle ? 'idle' : 'active'
      )
      if (isIdle) {
        caption.setAttribute('aria-hidden', 'true')
      } else {
        caption.removeAttribute('aria-hidden')
      }
    })
  }

  document.addEventListener('click', function (event) {
    if (!(event.target instanceof Element)) return
    var removed = event.target.closest('[data-aircon-site-removed]')
    if (!removed) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }, true)

  restoreMutedAudioOnce()
  installPressureObserverFallback()
  installAudioUnlock()

  function startUiObserver() {
    removeUnsupportedFeatures(document)

    var target = document.body || document.documentElement
    if (!target) return

    try {
      new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
          removeUnsupportedFeatures(mutation.target)
          mutation.addedNodes.forEach(function (node) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              removeUnsupportedFeatures(node)
            }
          })
        })
      }).observe(target, {
        childList: true,
        characterData: true,
        subtree: true
      })
    } catch (error) {
      console.warn('Air-conditioner UI cleanup observer failed', error)
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startUiObserver, { once: true })
  } else {
    startUiObserver()
  }
}())
