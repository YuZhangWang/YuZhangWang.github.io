(function () {
  'use strict'

  const container = document.getElementById('history-container')
  const wrapper = document.getElementById('history_container_wrapper')

  if (!container || !wrapper) return

  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const key = 'S' + month + day

  const showMessage = text => {
    wrapper.innerHTML = '<div class="history_slide" style="height:20px;color:var(--text-highlight-color)">' + text + '</div>'
  }

  const loadSwiper = () => {
    if (typeof window.Swiper === 'function') return Promise.resolve()
    if (window.__historySwiperPromise) return window.__historySwiperPromise

    window.__historySwiperPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = '/js/swiper-bundle.min.js'
      script.onload = resolve
      script.onerror = reject
      document.body.appendChild(script)
    })

    return window.__historySwiperPromise
  }

  const init = () => {
    fetch('/data/history-calendar/' + month + '.json')
      .then(response => {
        if (!response.ok) throw new Error('HTTP ' + response.status)
        return response.json()
      })
      .then(data => {
        const events = data && Array.isArray(data[key]) ? data[key] : []
        if (events.length === 0) {
          showMessage('今天没有找到历史记录')
          return
        }

        wrapper.innerHTML = events.map(item => {
          return '<div class="swiper-slide history_slide">' +
            '<span class="history_slide_time">A.D.' + (item.year || '') + '</span>' +
            '<span class="history_slide_link">' + (item.title || '') + '</span>' +
            '</div>'
        }).join('')

        if (events.length < 2) return loadSwiper().then(() => {
          new Swiper('.history_swiper-container', {
            passiveListeners: true,
            slidesPerView: 1,
            direction: 'vertical'
          })
        })

        return loadSwiper().then(() => {
          const swiperHistory = new Swiper('.history_swiper-container', {
            passiveListeners: true,
            spaceBetween: 12,
            effect: 'slide',
            loop: true,
            direction: 'vertical',
            slidesPerView: 1,
            autoplay: {
              disableOnInteraction: true,
              delay: 5000
            },
            mousewheel: false
          })

          container.onmouseenter = () => swiperHistory.autoplay.stop()
          container.onmouseleave = () => swiperHistory.autoplay.start()
        })
      })
      .catch(error => {
        console.error('历史上的今天加载失败:', error)
        showMessage('历史上的今天暂时无法加载')
      })
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      init()
    }, { rootMargin: '320px 0px' })
    observer.observe(container)
  } else {
    init()
  }
})()
