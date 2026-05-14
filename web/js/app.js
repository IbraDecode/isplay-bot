;(() => {
  /* ===================================================================
     STATE
  =================================================================== */
  const S = {
    token: sessionStorage.getItem('isplay_token') || null,
    user: null,
    vip: null,
    page: 'home',
    params: {},
    history: [],
    bookmarks: new Set(),
    continueWatching: [],
    currentPageNum: 1,
    currentTotalPages: 1,
    isLoading: false,
    searchTimer: null,
  }

  const TG = window.Telegram && window.Telegram.WebApp
  const API = window.ISPLAY_API
  const $ = (sel) => document.querySelector(sel)
  const $$ = (sel) => [...document.querySelectorAll(sel)]

  /* ===================================================================
     TELEGRAM INIT
  =================================================================== */
  function initTelegram() {
    if (!TG) return
    TG.ready()
    TG.expand()
    if (TG.themeParams) {
      const t = TG.themeParams
      document.documentElement.style.setProperty('--tg-bg', t.bg_color || '#0f0f0f')
      document.documentElement.style.setProperty('--tg-text', t.text_color || '#ffffff')
      document.documentElement.style.setProperty('--tg-hint', t.hint_color || '#999999')
      document.documentElement.style.setProperty('--tg-link', t.link_color || '#2481cc')
      document.documentElement.style.setProperty('--tg-btn', t.button_color || '#e50914')
      document.documentElement.style.setProperty('--tg-btn-text', t.button_text_color || '#ffffff')
      document.documentElement.style.setProperty('--tg-secondary', t.secondary_bg_color || '#1a1a1a')
    }
  }

  /* ===================================================================
     AUTH
  =================================================================== */
  async function authenticate() {
    const urlParams = new URLSearchParams(window.location.search)
    const urlToken = urlParams.get('token')
    const startParam = urlParams.get('startapp') || ''

    if (urlToken) {
      S.token = urlToken
      sessionStorage.setItem('isplay_token', urlToken)
      window.history.replaceState({}, '', window.location.pathname)
    }

    if (S.token) {
      try {
        const res = await API.verifyToken()
        S.user = res.data.user
        S.vip = res.data.vip || null
        return
      } catch (e) {
        S.token = null
        sessionStorage.removeItem('isplay_token')
      }
    }

    if (TG && TG.initData) {
      try {
        const res = await API.login(TG.initData, startParam)
        S.token = res.data.token
        S.user = res.data.user
        S.vip = res.data.vip || null
        sessionStorage.setItem('isplay_token', S.token)
      } catch (e) {
        console.error('Auth failed:', e)
      }
    }
  }

  function isLoggedIn() {
    return !!S.token && !!S.user
  }

  function requireAuth() {
    if (!isLoggedIn()) {
      showToast('Silakan login terlebih dahulu', 'error')
      return false
    }
    return true
  }

  /* ===================================================================
     NAVIGATION
  =================================================================== */
  const PAGE_TITLES = {
    home: 'ISPLAY',
    trending: 'Trending',
    search: 'Cari Drama',
    bookmarks: 'Favorit',
    profile: 'Profil Saya',
    vip: 'VIP Premium',
    dramaDetail: '',
    player: 'Memutar...',
  }

  window.navigate = function (page, params, title) {
    if (S.isLoading && page !== 'home') return
    if (page === S.page && JSON.stringify(params) === JSON.stringify(S.params)) return

    TG && TG.BackButton && TG.BackButton.isVisible && TG.BackButton.hide()

    S.history.push({ page: S.page, params: S.params, scrollY: window.scrollY })
    S.page = page
    S.params = params || {}
    S.currentPageNum = 1
    S.currentTotalPages = 1

    renderPage(page, params)
    updateNavActive(page)
    updateBackButton()
    updateHeader(title || PAGE_TITLES[page] || 'ISPLAY')
    window.scrollTo(0, 0)
  }

  window.goBack = function () {
    if (S.history.length === 0) {
      if (TG) TG.close()
      return
    }
    TG && TG.enableClosingConfirmation && TG.disableClosingConfirmation()

    const prev = S.history.pop()
    S.page = prev.page
    S.params = prev.params || {}
    S.currentPageNum = 1
    S.currentTotalPages = 1

    renderPage(prev.page, prev.params)
    updateNavActive(prev.page)
    updateBackButton()
    updateHeader(PAGE_TITLES[prev.page] || 'ISPLAY')

    requestAnimationFrame(() => window.scrollTo(0, prev.scrollY || 0))
  }

  function updateBackButton() {
    const btn = $('#backBtn')
    if (!btn) return
    if (S.history.length > 0) {
      btn.style.display = 'flex'
    } else {
      btn.style.display = 'none'
    }
  }

  function updateHeader(title) {
    const el = $('#headerTitle')
    if (el) el.textContent = title
  }

  function updateNavActive(page) {
    $$('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.page === page)
    })
    const nav = $('#bottomNav')
    if (nav) {
      nav.style.display = ['dramaDetail', 'player', 'vip'].includes(page) ? 'none' : 'flex'
    }
  }

  /* ===================================================================
     RENDER DISPATCHER
  =================================================================== */
  async function renderPage(page, params) {
    const main = $('#mainContent')
    if (!main) return

    TG && TG.BackButton && TG.BackButton.isVisible && TG.BackButton.hide()
    TG && TG.MainButton && TG.MainButton.hide && TG.MainButton.hide()

    S.isLoading = true

    try {
      switch (page) {
        case 'home': await home(main); break
        case 'trending': await trending(main); break
        case 'search': searchPage(main); break
        case 'bookmarks': await bookmarks(main); break
        case 'profile': await profile(main); break
        case 'dramaDetail': await dramaDetail(main, params.id); break
        case 'vip': await vipPage(main); break
        case 'player': await player(main, params.dramaId, params.episodeId, params.drama); break
        default: main.innerHTML = '<div class="page-error"><h2>404</h2><p>Halaman tidak ditemukan</p></div>'
      }
    } catch (e) {
      console.error('Render error:', e)
      main.innerHTML = `
        <div class="page-error">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>
          <h3>Gagal memuat halaman</h3>
          <p>${e.message || 'Terjadi kesalahan'}</p>
          <button class="btn btn-primary" onclick="navigate('home')">Kembali</button>
        </div>`
    } finally {
      S.isLoading = false
    }
  }

  /* ===================================================================
     HELPERS
  =================================================================== */
  function renderDramaCard(d) {
    if (!d) return ''
    const id = d.id || d.drama_id || ''
    const provider = d.provider || d._provider || 'dramabox'
    const title = d.title || d.name || 'Unknown'
    const cover = d.cover || d.poster || d.thumbnail || d.image || ''
    const eps = d.episodes || d.total_episodes || d.episode_count || 0
    const rating = d.rating || d.score || ''
    const views = d.views || d.view_count || ''
    const year = d.year || ''
    const isBookmarked = S.bookmarks.has(provider + ':' + id)

    return `
      <div class="drama-card" data-id="${id}" data-provider="${provider}"
           onclick="navigate('dramaDetail', {id:'${id}', provider:'${provider}'})">
        <div class="drama-card-cover">
          <img src="${cover}" alt="${title}" loading="lazy"
               onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22300%22 fill=%22%23333%22><rect width=%22200%22 height=%22300%22/><text x=%2250%%22 y=%2250%%22 text-anchor=%22middle%22 fill=%22%23666%22 font-size=%2214%22>No Image</text></svg>'">
          ${eps ? '<span class="drama-card-badge">' + eps + ' eps</span>' : ''}
          ${rating ? '<span class="drama-card-rating">★ ' + rating + '</span>' : ''}
          <button class="drama-card-bookmark ${isBookmarked ? 'active' : ''}"
                  onclick="event.stopPropagation();toggleBookmark('${provider}','${id}',this)"
                  data-bookmarked="${isBookmarked ? '1' : '0'}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="${isBookmarked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>
          </button>
        </div>
        <div class="drama-card-info">
          <h3 class="drama-card-title">${title}</h3>
          <div class="drama-card-meta">
            ${views ? '<span class="drama-card-views">' + views + '</span>' : ''}
            ${year ? '<span class="drama-card-year">' + year + '</span>' : ''}
          </div>
        </div>
      </div>`
  }

  function renderSkeleton(count = 6) {
    let html = ''
    for (let i = 0; i < count; i++) {
      html += `
        <div class="skeleton-card">
          <div class="skeleton skeleton-cover"></div>
          <div class="skeleton skeleton-title"></div>
          <div class="skeleton skeleton-text"></div>
        </div>`
    }
    return html
  }

  function renderListSkeleton(count = 3) {
    let html = ''
    for (let i = 0; i < count; i++) {
      html += `
        <div class="skeleton-list-item">
          <div class="skeleton skeleton-list-cover"></div>
          <div class="skeleton-list-info">
            <div class="skeleton skeleton-list-title"></div>
            <div class="skeleton skeleton-list-text"></div>
          </div>
        </div>`
    }
    return html
  }

  function showToast(message, type) {
    const existing = $('.toast')
    if (existing) existing.remove()

    const toast = document.createElement('div')
    toast.className = 'toast toast-' + (type || 'info')
    toast.textContent = message
    document.body.appendChild(toast)

    requestAnimationFrame(() => toast.classList.add('show'))
    setTimeout(() => {
      toast.classList.remove('show')
      setTimeout(() => toast.remove(), 300)
    }, 3000)
  }

  function showBottomSheet(html) {
    const existing = $('.bottom-sheet-overlay')
    if (existing) existing.remove()

    const overlay = document.createElement('div')
    overlay.className = 'bottom-sheet-overlay'
    overlay.innerHTML = `
      <div class="bottom-sheet" onclick="event.stopPropagation()">
        <div class="bottom-sheet-handle"></div>
        <div class="bottom-sheet-content">${html}</div>
      </div>`
    overlay.addEventListener('click', () => closeBottomSheet(overlay))
    document.body.appendChild(overlay)

    requestAnimationFrame(() => {
      overlay.classList.add('active')
      const sheet = overlay.querySelector('.bottom-sheet')
      if (sheet) sheet.classList.add('active')
    })
  }

  function closeBottomSheet(overlay) {
    if (!overlay) overlay = $('.bottom-sheet-overlay')
    if (!overlay) return
    overlay.classList.remove('active')
    const sheet = overlay.querySelector('.bottom-sheet')
    if (sheet) sheet.classList.remove('active')
    setTimeout(() => overlay.remove(), 300)
  }

  function formatTime(seconds) {
    if (!seconds || isNaN(seconds)) return '0:00'
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    return m + ':' + (s < 10 ? '0' : '') + s
  }

  function formatDate(dateStr) {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  /* ===================================================================
     BOOKMARK TOGGLE
  =================================================================== */
  window.toggleBookmark = async function (provider, dramaId, btn) {
    if (!requireAuth()) return

    const key = provider + ':' + dramaId
    const isBookmarked = S.bookmarks.has(key)

    btn.classList.toggle('active', !isBookmarked)
    btn.setAttribute('data-bookmarked', isBookmarked ? '0' : '1')
    const svg = btn.querySelector('svg')
    if (svg) svg.setAttribute('fill', isBookmarked ? 'none' : 'currentColor')

    try {
      if (isBookmarked) {
        await API.removeBookmark(provider, dramaId)
        S.bookmarks.delete(key)
        showToast('Dihapus dari favorit', 'info')
      } else {
        const card = btn.closest('.drama-card')
        const title = card ? card.querySelector('.drama-card-title')?.textContent : ''
        await API.addBookmark({ provider, dramaId, dramaData: { title } })
        S.bookmarks.add(key)
        showToast('Ditambahkan ke favorit', 'success')
      }
    } catch (e) {
      btn.classList.toggle('active', isBookmarked)
      btn.setAttribute('data-bookmarked', isBookmarked ? '1' : '0')
      if (svg) svg.setAttribute('fill', isBookmarked ? 'currentColor' : 'none')
      showToast('Gagal menyimpan', 'error')
    }
  }

  /* ===================================================================
     CONTINUE WATCHING TRACKING
  =================================================================== */
  window.trackWatching = async function (dramaId, episodeId, position, duration, dramaData) {
    if (!requireAuth()) return
    try {
      await API.updateContinueWatching({
        provider: dramaData?.provider || 'dramabox',
        dramaId,
        episodeId,
        position: position || 0,
        duration: duration || 0,
        dramaData: dramaData || {},
      })
    } catch (e) { /* silently fail */ }
  }

  /* ===================================================================
     INFINITE SCROLL
  =================================================================== */
  let scrollObserver = null

  function setupInfiniteScroll(sentinelId, loadMoreFn) {
    teardownInfiniteScroll()

    const sentinel = document.getElementById(sentinelId || 'gridSentinel')
    if (!sentinel) return

    scrollObserver = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !S.isLoading && S.currentPageNum < S.currentTotalPages) {
        S.currentPageNum++
        loadMoreFn(S.currentPageNum)
      }
    }, { rootMargin: '200px' })

    scrollObserver.observe(sentinel)
  }

  function teardownInfiniteScroll() {
    if (scrollObserver) {
      scrollObserver.disconnect()
      scrollObserver = null
    }
  }

  /* ===================================================================
     PULL TO REFRESH
  =================================================================== */
  function setupPullToRefresh(containerId, refreshFn) {
    const container = document.getElementById(containerId)
    if (!container) return

    let startY = 0
    let pulling = false
    let pullDist = 0
    let indicator = null

    container.addEventListener('touchstart', (e) => {
      if (window.scrollY > 0) return
      startY = e.touches[0].clientY
      pulling = true
      pullDist = 0
    }, { passive: true })

    container.addEventListener('touchmove', (e) => {
      if (!pulling) return
      const dist = e.touches[0].clientY - startY
      if (dist <= 0) { pulling = false; return }
      pullDist = Math.min(dist * 0.5, 80)
      if (!indicator) {
        indicator = document.createElement('div')
        indicator.className = 'pull-indicator'
        indicator.innerHTML = '<div class="pull-spinner"></div><span>Tarik untuk refresh</span>'
        container.prepend(indicator)
      }
      indicator.style.transform = 'translateY(' + pullDist + 'px)'
      indicator.style.opacity = Math.min(pullDist / 50, 1)
      indicator.querySelector('span').textContent = pullDist > 50 ? 'Lepaskan untuk refresh' : 'Tarik untuk refresh'
      if (pullDist > 50) {
        indicator.querySelector('.pull-spinner').classList.add('ready')
      } else {
        indicator.querySelector('.pull-spinner').classList.remove('ready')
      }
    }, { passive: true })

    container.addEventListener('touchend', async () => {
      pulling = false
      if (!indicator) return
      if (pullDist > 50) {
        indicator.querySelector('span').textContent = 'Memperbarui...'
        indicator.querySelector('.pull-spinner').classList.add('loading')
        try {
          S.currentPageNum = 1
          await refreshFn()
          showToast('Halaman diperbarui', 'success')
        } catch (e) {
          showToast('Gagal memperbarui', 'error')
        }
      }
      indicator.style.transform = 'translateY(-100px)'
      indicator.style.opacity = '0'
      setTimeout(() => { if (indicator) { indicator.remove(); indicator = null } }, 300)
      pullDist = 0
    }, { passive: true })
  }

  /* ===================================================================
     HORIZONTAL SCROLL SECTION BUILDER
  =================================================================== */
  function section(title, id, items, linkPage) {
    if (!items || items.length === 0) return ''
    const cards = items.map(renderDramaCard).join('')
    return `
      <section class="home-section">
        <div class="section-header">
          <h2>${title}</h2>
          ${linkPage ? '<button class="section-link" onclick="navigate(\'' + linkPage + '\')">Lihat Semua</button>' : ''}
        </div>
        <div class="horizontal-scroll" id="${id}">
          ${cards}
        </div>
      </section>`
  }

  /* ===================================================================
     PAGE: HOME
  =================================================================== */
  async function home(main) {
    main.innerHTML = `<div class="home-loading">${renderSkeleton(10)}</div>`

    try {
      const [homeData, trendingData, popularData, latestData] = await Promise.all([
        API.getHome({ provider: 'dramabox' }).catch(() => ({ data: [] })),
        API.getTrending({ provider: 'dramabox' }).catch(() => ({ data: [] })),
        API.getPopular({ provider: 'dramabox' }).catch(() => ({ data: [] })),
        API.getLatest({ provider: 'dramabox' }).catch(() => ({ data: [] })),
      ])

      let cwHtml = ''
      if (isLoggedIn()) {
        try {
          const cwRes = await API.getContinueWatching()
          S.continueWatching = cwRes.data || []
          if (S.continueWatching.length > 0) {
            const cwItems = S.continueWatching.map(c => {
              const dd = typeof c.drama_data === 'string' ? JSON.parse(c.drama_data) : (c.drama_data || {})
              return {
                id: c.drama_id,
                provider: c.provider,
                title: dd.title || 'Unknown',
                cover: dd.cover || '',
                episodes: dd.episodes || 0,
                _progress: c.position && c.duration ? Math.round((c.position / c.duration) * 100) : 0,
              }
            })
            cwHtml = section('Lanjut Tonton', 'continueScroll', cwItems)
          }
        } catch (e) { /* ignore */ }
      }

      const rawHome = Array.isArray(homeData.data) ? homeData.data : []
      const rawTrending = Array.isArray(trendingData.data) ? trendingData.data : []
      const rawPopular = Array.isArray(popularData.data) ? popularData.data : []
      const rawLatest = Array.isArray(latestData.data) ? latestData.data : []

      main.innerHTML = `
        <div class="home-content" id="homeContent">
          ${cwHtml}
          ${section('Trending', 'trendingScroll', rawTrending, 'trending')}
          ${section('Populer', 'popularScroll', rawPopular)}
          ${section('Rilis Baru', 'latestScroll', rawLatest)}
          ${rawHome.length ? section('Rekomendasi', 'homeScroll', rawHome) : ''}
          ${!cwHtml && rawTrending.length === 0 && rawPopular.length === 0 && rawLatest.length === 0
            ? '<div class="page-empty"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="2"/><path d="M8 12h8M12 8v8"/></svg><h3>Belum ada konten</h3><p>Coba refresh atau cek koneksi internet</p></div>'
            : ''}
        </div>`

      setupPullToRefresh('homeContent', async () => {
        const [f1, f2, f3, f4] = await Promise.all([
          API.getHome().catch(() => ({ data: [] })),
          API.getTrending().catch(() => ({ data: [] })),
          API.getPopular().catch(() => ({ data: [] })),
          API.getLatest().catch(() => ({ data: [] })),
        ])
        return { home: f1, trending: f2, popular: f3, latest: f4 }
      })
    } catch (e) {
      main.innerHTML = `
        <div class="page-error">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>
          <h3>Gagal memuat</h3>
          <p>${e.message}</p>
          <button class="btn btn-primary" onclick="navigate('home')">Coba Lagi</button>
        </div>`
    }
  }

  /* ===================================================================
     PAGE: TRENDING
  =================================================================== */
  async function trending(main) {
    main.innerHTML = `<div class="drama-grid">${renderSkeleton(8)}</div><div id="gridSentinel" class="sentinel"></div>`

    try {
      const res = await API.getTrending({ provider: 'dramabox' })
      const items = Array.isArray(res.data) ? res.data : []

      main.innerHTML = `
        <div class="trending-page">
          <div class="drama-grid" id="trendingGrid">
            ${items.map(renderDramaCard).join('')}
          </div>
          <div id="gridSentinel" class="sentinel"></div>
        </div>`

      S.currentTotalPages = items.length > 0 ? 2 : 1

      const grid = $('#trendingGrid')
      if (grid && grid.children.length === 0) {
        grid.innerHTML = '<div class="page-empty"><h3>Tidak ada trending</h3></div>'
      }

      setupInfiniteScroll('gridSentinel', async (page) => {
        try {
          const more = await API.getTrending({ provider: 'dramabox', page })
          const moreItems = Array.isArray(more.data) ? more.data : []
          if (moreItems.length === 0) { S.currentTotalPages = page - 1; return }
          const g = $('#trendingGrid')
          if (g) g.insertAdjacentHTML('beforeend', moreItems.map(renderDramaCard).join(''))
        } catch (e) {
          S.currentTotalPages = page - 1
        }
      })
    } catch (e) {
      main.innerHTML = `<div class="page-error"><h3>Gagal memuat trending</h3><p>${e.message}</p></div>`
    }
  }

  /* ===================================================================
     PAGE: SEARCH
  =================================================================== */
  function searchPage(main) {
    const recentSearches = JSON.parse(localStorage.getItem('isplay_recent_searches') || '[]')
    const trendingKeywords = ['Romantis', 'Komedi', 'Horor', 'Keluarga', 'Drama Korea', 'Action', 'Fantasi', 'Thriller']

    main.innerHTML = `
      <div class="search-page">
        <div class="search-bar">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input type="text" id="searchInput" class="search-input" placeholder="Cari drama..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
          <button id="searchClear" class="search-clear" style="display:none">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div id="searchContent">
          <div id="searchSuggestions" class="search-suggestions"></div>
          <div class="search-default">
            ${trendingKeywords.length > 0 ? `
              <div class="search-section">
                <h3 class="search-section-title">Trending Saat Ini</h3>
                <div class="search-keywords">
                  ${trendingKeywords.map(k => '<button class="keyword-chip" onclick="window.searchKeyword(\'' + k + '\')">' + k + '</button>').join('')}
                </div>
              </div>` : ''}
            ${recentSearches.length > 0 ? `
              <div class="search-section">
                <div class="search-section-header">
                  <h3 class="search-section-title">Pencarian Terakhir</h3>
                  <button class="search-clear-all" onclick="clearRecentSearches()">Hapus</button>
                </div>
                <div class="search-recent">
                  ${recentSearches.map(s => '<button class="search-recent-item" onclick="window.searchKeyword(\'' + s.replace(/'/g, "\\'") + '\')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span>' + escapeHtml(s) + '</span></button>').join('')}
                </div>
              </div>` : ''}
            <div class="search-hint">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
              <p>Cari ribuan drama pendek premium</p>
            </div>
          </div>
          <div id="searchResults" class="search-results" style="display:none"></div>
        </div>
      </div>`

    const input = $('#searchInput')
    const clear = $('#searchClear')
    const defaultContent = $('.search-default')
    const resultsEl = $('#searchResults')
    const suggestionsEl = $('#searchSuggestions')

    if (input) {
      input.focus()

      input.addEventListener('input', () => {
        const q = input.value.trim()
        clear.style.display = q ? 'flex' : 'none'

        clearTimeout(S.searchTimer)

        if (q.length < 2) {
          if (defaultContent) defaultContent.style.display = ''
          if (resultsEl) { resultsEl.style.display = 'none'; resultsEl.innerHTML = '' }
          if (suggestionsEl) suggestionsEl.innerHTML = ''
          return
        }

        S.searchTimer = setTimeout(async () => {
          if (defaultContent) defaultContent.style.display = 'none'
          if (resultsEl) resultsEl.style.display = 'block'
          resultsEl.innerHTML = renderSkeleton(6)

          try {
            const res = await API.search({ q, provider: 'dramabox' })
            const items = Array.isArray(res.data) ? res.data : []

            if (items.length === 0) {
              resultsEl.innerHTML = '<div class="page-empty"><h3>Tidak ditemukan</h3><p>Coba kata kunci lain</p></div>'
            } else {
              resultsEl.innerHTML = '<div class="drama-grid search-grid" id="searchGrid">' + items.map(renderDramaCard).join('') + '</div>'
              saveRecentSearch(q)
            }
          } catch (e) {
            resultsEl.innerHTML = '<div class="page-error"><p>Pencarian gagal</p></div>'
          }
        }, 400)
      })

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          const q = input.value.trim()
          if (q) {
            input.blur()
            input.dispatchEvent(new Event('input'))
            saveRecentSearch(q)
          }
        }
      })
    }

    if (clear) {
      clear.addEventListener('click', () => {
        if (input) { input.value = ''; input.focus() }
        clear.style.display = 'none'
        if (defaultContent) defaultContent.style.display = ''
        if (resultsEl) { resultsEl.style.display = 'none'; resultsEl.innerHTML = '' }
        if (suggestionsEl) suggestionsEl.innerHTML = ''
      })
    }
  }

  window.searchKeyword = function (keyword) {
    const input = $('#searchInput')
    if (input) {
      input.value = keyword
      input.dispatchEvent(new Event('input'))
      input.focus()
    }
  }

  window.clearRecentSearches = function () {
    localStorage.removeItem('isplay_recent_searches')
    const recentEl = document.querySelector('.search-recent')
    if (recentEl) recentEl.innerHTML = ''
    const section = recentEl?.closest('.search-section')
    if (section) section.style.display = 'none'
    showToast('Riwayat dihapus', 'info')
  }

  function saveRecentSearch(q) {
    let recent = JSON.parse(localStorage.getItem('isplay_recent_searches') || '[]')
    recent = recent.filter(s => s.toLowerCase() !== q.toLowerCase())
    recent.unshift(q)
    if (recent.length > 10) recent = recent.slice(0, 10)
    localStorage.setItem('isplay_recent_searches', JSON.stringify(recent))
  }

  function escapeHtml(str) {
    if (!str) return ''
    const d = document.createElement('div')
    d.textContent = str
    return d.innerHTML
  }

  /* ===================================================================
     PAGE: BOOKMARKS
  =================================================================== */
  async function bookmarks(main) {
    if (!requireAuth()) {
      main.innerHTML = '<div class="page-empty"><h3>Login untuk melihat favorit</h3><p>Favorit akan tersimpan di akun Anda</p></div>'
      return
    }

    main.innerHTML = `<div class="drama-grid">${renderSkeleton(6)}</div>`

    try {
      const res = await API.getBookmarks()
      const items = res.data || []

      items.forEach(b => {
        if (b.drama_id && b.provider) S.bookmarks.add(b.provider + ':' + b.drama_id)
      })

      if (items.length === 0) {
        main.innerHTML = `
          <div class="page-empty">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>
            <h3>Belum ada favorit</h3>
            <p>Tandai drama favorit Anda dengan ikon bookmark</p>
            <button class="btn btn-primary" onclick="navigate('trending')">Jelajahi Drama</button>
          </div>`
        return
      }

      const dramas = items.map(b => {
        const dd = typeof b.drama_data === 'string' ? JSON.parse(b.drama_data) : (b.drama_data || {})
        return {
          id: b.drama_id,
          provider: b.provider,
          title: dd.title || 'Unknown',
          cover: dd.cover || dd.poster || '',
          rating: dd.rating || '',
          episodes: dd.episodes || 0,
          views: dd.views || '',
        }
      })

      main.innerHTML = `
        <div class="bookmarks-page">
          <div class="bookmarks-count">${items.length} drama tersimpan</div>
          <div class="drama-grid" id="bookmarksGrid">
            ${dramas.map(renderDramaCard).join('')}
          </div>
        </div>`
    } catch (e) {
      main.innerHTML = '<div class="page-error"><h3>Gagal memuat favorit</h3></div>'
    }
  }

  /* ===================================================================
     PAGE: PROFILE
  =================================================================== */
  async function profile(main) {
    if (!requireAuth()) {
      main.innerHTML = `
        <div class="page-empty">
          <h3>Login untuk melanjutkan</h3>
          <p>Akses fitur eksklusif dengan login</p>
          <button class="btn btn-primary" onclick="window.location.reload()">Login via Telegram</button>
        </div>`
      return
    }

    main.innerHTML = renderSkeleton(4)

    try {
      const res = await API.getProfile()
      const u = res.data
      S.user = u
      S.vip = u.vip || null

      const isVip = S.vip && S.vip.status !== 'expired' && S.vip.status !== 'cancelled'
      const daysLeft = S.vip && S.vip.expiredAt ? Math.max(0, Math.ceil((new Date(S.vip.expiredAt) - new Date()) / 86400000)) : 0

      main.innerHTML = `
        <div class="profile-page">
          <div class="profile-header">
            <div class="profile-avatar">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            </div>
            <div class="profile-info">
              <h2 class="profile-name">${escapeHtml(u.firstName || u.username || 'User')}</h2>
              ${u.username ? '<p class="profile-username">@' + escapeHtml(u.username) + '</p>' : ''}
            </div>
          </div>

          <div class="profile-vip-card ${isVip ? 'active' : ''}" onclick="navigate('vip')">
            <div class="profile-vip-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            </div>
            <div class="profile-vip-info">
              ${isVip
                ? '<div class="profile-vip-label">VIP Active</div><div class="profile-vip-detail">' + daysLeft + ' hari tersisa · ' + (S.vip.packageType || 'Premium') + '</div>'
                : '<div class="profile-vip-label">Belum VIP</div><div class="profile-vip-detail">Nikmati akses tanpa batas</div>'}
            </div>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </div>

          <div class="profile-menu">
            <button class="profile-menu-item" onclick="navigate('bookmarks')">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>
              <span>Favorit Saya</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            ${u.referralCode ? `
            <button class="profile-menu-item" onclick="showReferral()">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
              <span>Referral</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
            </button>` : ''}
          </div>
        </div>`
    } catch (e) {
      main.innerHTML = '<div class="page-error"><h3>Gagal memuat profil</h3></div>'
    }
  }

  window.showReferral = function () {
    const code = S.user?.referralCode
    if (!code) return
    const link = 'https://t.me/' + (window.ISPLAY_CONFIG?.BOT_USERNAME || 'isplaybot') + '?startapp=ref_' + code
    showBottomSheet(`
      <div class="referral-sheet">
        <h3>Referral</h3>
        <p>Bagikan kode ini ke teman-temanmu</p>
        <div class="referral-code">${code}</div>
        <p class="referral-hint">Atau bagikan link berikut:</p>
        <div class="referral-link" onclick="copyText('${link}')">${link}</div>
        <button class="btn btn-primary" onclick="copyText('${link}')">Salin Link</button>
      </div>`)
  }

  window.copyText = function (text) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => showToast('Tersalin', 'success'))
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
      showToast('Tersalin', 'success')
    }
  }

  /* ===================================================================
     PAGE: DRAMA DETAIL
  =================================================================== */
  async function dramaDetail(main, id) {
    if (!id) { navigate('home'); return }

    main.innerHTML = `
      <div class="detail-loading">
        <div class="skeleton skeleton-detail-cover"></div>
        ${renderSkeleton(6)}
      </div>`

    try {
      const [detailRes, epsRes] = await Promise.all([
        API.getDramaDetail(id, { provider: S.params.provider || 'dramabox' }),
        API.getEpisodes(id, { provider: S.params.provider || 'dramabox' }),
      ])

      const d = detailRes.data || {}
      const episodes = Array.isArray(epsRes.data) ? epsRes.data : []
      const provider = S.params.provider || 'dramabox'
      const key = provider + ':' + id
      const isBookmarked = S.bookmarks.has(key)

      const title = d.title || d.name || 'Unknown'
      const cover = d.cover || d.poster || d.thumbnail || ''
      const desc = d.description || d.desc || d.sinopsis || d.synopsis || 'Tidak ada deskripsi'
      const rating = d.rating || d.score || ''
      const views = d.views || d.view_count || ''
      const year = d.year || ''
      const genre = Array.isArray(d.genre) ? d.genre : (Array.isArray(d.genres) ? d.genres : [])
      const totalEps = episodes.length || d.episodes || d.total_episodes || 0

      updateHeader(title)

      main.innerHTML = `
        <div class="detail-page">
          <div class="detail-cover">
            <img src="${cover}" alt="${title}" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22400%22 fill=%22%23333%22><rect width=%22300%22 height=%22400%22/><text x=%2250%%22 y=%2250%%22 text-anchor=%22middle%22 fill=%22%23666%22 font-size=%2218%22>No Image</text></svg>'">
            <div class="detail-cover-overlay"></div>
          </div>

          <div class="detail-body">
            <h1 class="detail-title">${title}</h1>

            <div class="detail-meta">
              ${rating ? '<span class="detail-rating">★ ' + rating + '</span>' : ''}
              ${year ? '<span class="detail-year">' + year + '</span>' : ''}
              <span class="detail-eps">${totalEps} Episode</span>
              ${views ? '<span class="detail-views">' + views + '</span>' : ''}
            </div>

            ${genre.length > 0 ? '<div class="detail-genres">' + genre.map(g => '<span class="genre-tag">' + g + '</span>').join('') + '</div>' : ''}

            <p class="detail-desc">${escapeHtml(desc)}</p>

            <div class="detail-actions">
              <button class="btn btn-primary detail-play-btn" onclick="playFirstEpisode('${id}','${provider}')">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                Tonton
              </button>
              <button class="btn btn-outline detail-bookmark-btn ${isBookmarked ? 'active' : ''}"
                      onclick="toggleBookmarkDetail('${provider}','${id}')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="${isBookmarked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>
                ${isBookmarked ? 'Tersimpan' : 'Simpan'}
              </button>
            </div>

            <div class="detail-episodes">
              <h3>Episode <span class="ep-count">(' + totalEps + ')</span></h3>
              <div class="episodes-list" id="episodeList">
                ${episodes.length > 0
                  ? episodes.map((ep, i) => {
                      const epTitle = ep.title || ep.name || 'Episode ' + (ep.number || ep.episode || ep.ep || (i + 1))
                      const epNum = ep.number || ep.episode || ep.ep || (i + 1)
                      const epId = ep.id || ep.episode_id || ep.vid || epNum
                      return `
                        <div class="episode-item" onclick="navigate('player',{dramaId:'${id}',episodeId:'${epId}',provider:'${provider}',drama:'${title}'})">
                          <div class="episode-number">${epNum}</div>
                          <div class="episode-info">
                            <div class="episode-title">${epTitle}</div>
                            ${ep.duration ? '<div class="episode-duration">' + formatTime(ep.duration) + '</div>' : ''}
                          </div>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                        </div>`
                    }).join('')
                  : '<div class="episodes-empty">Episode belum tersedia</div>'}
              </div>
            </div>
          </div>
        </div>`
    } catch (e) {
      main.innerHTML = `
        <div class="page-error">
          <h3>Gagal memuat detail</h3>
          <p>${e.message}</p>
          <button class="btn btn-primary" onclick="goBack()">Kembali</button>
        </div>`
    }
  }

  window.playFirstEpisode = function (dramaId, provider) {
    const epList = document.querySelectorAll('.episode-item')
    if (epList.length > 0) {
      epList[0].click()
    } else {
      showToast('Belum ada episode tersedia', 'error')
    }
  }

  window.toggleBookmarkDetail = async function (provider, dramaId) {
    if (!requireAuth()) return
    const key = provider + ':' + dramaId
    const isBookmarked = S.bookmarks.has(key)
    const btn = $('.detail-bookmark-btn')
    const svg = btn?.querySelector('svg')

    try {
      if (isBookmarked) {
        await API.removeBookmark(provider, dramaId)
        S.bookmarks.delete(key)
        if (btn) btn.classList.remove('active')
        if (btn) btn.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = ' Simpan' })
        if (svg) svg.setAttribute('fill', 'none')
        showToast('Dihapus dari favorit', 'info')
      } else {
        const title = $('.detail-title')?.textContent || ''
        await API.addBookmark({ provider, dramaId, dramaData: { title, cover: '' } })
        S.bookmarks.add(key)
        if (btn) btn.classList.add('active')
        if (btn) btn.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = ' Tersimpan' })
        if (svg) svg.setAttribute('fill', 'currentColor')
        showToast('Ditambahkan ke favorit', 'success')
      }
    } catch (e) {
      showToast('Gagal menyimpan', 'error')
    }
  }

  /* ===================================================================
     PAGE: VIP
  =================================================================== */
  async function vipPage(main) {
    main.innerHTML = `<div class="vip-loading">${renderSkeleton(4)}</div>`

    try {
      const [packagesRes, statusRes] = await Promise.all([
        API.getVipPackages(),
        isLoggedIn() ? API.getVipStatus().catch(() => ({ data: { active: false } })) : Promise.resolve({ data: { active: false } }),
      ])

      const packages = Array.isArray(packagesRes.data) ? packagesRes.data : []
      const vipStatus = statusRes.data || {}

      main.innerHTML = `
        <div class="vip-page">
          <div class="vip-header">
            <div class="vip-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="#e50914"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            </div>
            <h2>VIP Premium</h2>
            <p>Akses semua drama tanpa batas, bebas iklan</p>
            ${vipStatus.active
              ? '<div class="vip-active-badge"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>VIP Active</div>'
              : ''}
          </div>

          <div class="vip-benefits">
            <div class="vip-benefit"><svg width="20" height="20" viewBox="0 0 24 24" fill="#e50914"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg><span>Semua konten premium</span></div>
            <div class="vip-benefit"><svg width="20" height="20" viewBox="0 0 24 24" fill="#e50914"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg><span>Bebas iklan</span></div>
            <div class="vip-benefit"><svg width="20" height="20" viewBox="0 0 24 24" fill="#e50914"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg><span>Kualitas HD</span></div>
            <div class="vip-benefit"><svg width="20" height="20" viewBox="0 0 24 24" fill="#e50914"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg><span>Tonton kapan saja</span></div>
          </div>

          <div class="vip-packages">
            ${packages.map(p => {
              const isPopular = p.is_popular || p.recommended
              return `
                <div class="vip-card ${isPopular ? 'popular' : ''}" onclick="selectVipPackage('${p.id || p.type || ''}','${p.price || 0}')">
                  ${isPopular ? '<div class="vip-card-badge">Terpopuler</div>' : ''}
                  <div class="vip-card-name">${p.name || p.type || 'Paket'}</div>
                  <div class="vip-card-price">${p.price ? 'Rp ' + Number(p.price).toLocaleString('id-ID') : 'Gratis'}</div>
                  ${p.original_price && p.original_price > p.price ? '<div class="vip-card-original">Rp ' + Number(p.original_price).toLocaleString('id-ID') + '</div>' : ''}
                  <div class="vip-card-duration">${p.duration_days || p.days || 0} hari</div>
                  ${p.description ? '<div class="vip-card-desc">' + p.description + '</div>' : ''}
                  <button class="btn ${isPopular ? 'btn-primary' : 'btn-outline'} vip-select-btn">Pilih Paket</button>
                </div>`
            }).join('')}
          </div>

          ${packages.length === 0 ? '<div class="page-empty"><h3>Paket belum tersedia</h3><p>Segera hadir</p></div>' : ''}
        </div>`
    } catch (e) {
      main.innerHTML = '<div class="page-error"><h3>Gagal memuat paket VIP</h3></div>'
    }
  }

  window.selectVipPackage = function (packageId, price) {
    if (!requireAuth()) return
    showBottomSheet(`
      <div class="payment-sheet">
        <h3>Konfirmasi Pembelian</h3>
        <div class="payment-package">${packageId}</div>
        <div class="payment-amount">Rp ${Number(price).toLocaleString('id-ID')}</div>
        <p>Anda akan diarahkan ke halaman pembayaran</p>
        <button class="btn btn-primary payment-btn" onclick="processPayment('${packageId}')">Lanjutkan Pembayaran</button>
        <button class="btn btn-outline payment-cancel" onclick="closeBottomSheet()">Batal</button>
      </div>`)
  }

  window.processPayment = async function (packageId) {
    closeBottomSheet()
    showToast('Menghubungkan ke pembayaran...', 'info')
    try {
      const res = await API.post('/payment/create', { packageId })
      if (res.data?.paymentUrl) {
        TG && TG.openLink && TG.openLink(res.data.paymentUrl)
      } else {
        showToast('Gagal membuat pembayaran', 'error')
      }
    } catch (e) {
      showToast('Gagal: ' + (e.message || 'Unknown'), 'error')
    }
  }

  /* ===================================================================
     PAGE: PLAYER
  =================================================================== */
  async function player(main, dramaId, episodeId, dramaTitle) {
    if (!dramaId || !episodeId) { goBack(); return }

    TG && TG.enableClosingConfirmation && TG.enableClosingConfirmation()

    const provider = S.params.provider || 'dramabox'
    const title = dramaTitle || S.params.drama || 'Memutar...'
    updateHeader(title)

    main.innerHTML = `
      <div class="player-page">
        <div class="player-container">
          <div class="player-loading">
            <div class="spinner"></div>
            <p>Memuat video...</p>
          </div>
          <video id="videoPlayer" class="video-player" playsinline webkit-playsinline
                 controls preload="metadata"
                 onerror="playerError(event)"
                 ontimeupdate="playerTimeUpdate(event)"
                 onloadedmetadata="playerLoaded(event)"
                 onended="playerEnded(event)">
          </video>
          <div class="player-error" id="playerError" style="display:none">
            <h3>Gagal memutar video</h3>
            <p id="playerErrorMessage">Tidak dapat memuat video</p>
            <button class="btn btn-primary" onclick="retryPlayer()">Coba Lagi</button>
          </div>
        </div>
        <div class="player-info">
          <h3>${title}</h3>
          <p>Episode ${episodeId}</p>
        </div>
      </div>`

    window._playerState = { dramaId, episodeId, provider, title, retryCount: 0 }

    try {
      const res = await API.getWatchUrl(dramaId, episodeId, { provider })
      const streamUrl = res.data?.url || res.data?.streamUrl || res.data?.videoUrl || res.data?.source || ''

      if (!streamUrl) {
        showPlayerError('URL video tidak ditemukan')
        return
      }

      const video = $('#videoPlayer')
      if (!video) return

      video.src = streamUrl
      video.load()

      const loadStart = () => {
        $('.player-loading')?.remove()
        video.style.display = 'block'
      }

      video.addEventListener('canplay', loadStart, { once: true })
      video.addEventListener('loadeddata', loadStart, { once: true })

      setTimeout(() => {
        if ($('.player-loading')) {
          $('.player-loading')?.remove()
          video.style.display = 'block'
          video.play().catch(() => {})
        }
      }, 10000)

      video.play().catch(() => {
        setTimeout(() => video.play().catch(() => {}), 500)
      })
    } catch (e) {
      showPlayerError(e.message || 'Gagal memuat video')
    }
  }

  function showPlayerError(msg) {
    $('.player-loading')?.remove()
    const errEl = $('#playerError')
    const msgEl = $('#playerErrorMessage')
    if (msgEl) msgEl.textContent = msg || 'Tidak dapat memuat video'
    if (errEl) errEl.style.display = 'block'
  }

  window.playerError = function (e) {
    const video = e?.target
    const code = video?.error?.code || 0
    const msgs = ['', 'Unknown', 'Connection aborted', 'Decode error', 'Not supported']
    showPlayerError(msgs[code] || 'Error memuat video')
  }

  window.playerTimeUpdate = function (e) {
    const video = e?.target
    if (!video || !video.duration) return
    const { dramaId, episodeId, provider, title } = window._playerState || {}
    if (!dramaId) return

    const position = Math.floor(video.currentTime)
    const duration = Math.floor(video.duration)

    if (position > 0 && position % 15 === 0) {
      trackWatching(dramaId, episodeId, position, duration, { provider, title })
    }
  }

  window.playerLoaded = function (e) {
    $('.player-loading')?.remove()
    const video = e?.target
    if (video) video.style.display = 'block'
  }

  window.playerEnded = function () {
    trackWatching(
      window._playerState?.dramaId,
      window._playerState?.episodeId,
      0, 0,
      { provider: window._playerState?.provider, title: window._playerState?.title }
    )
    showToast('Selesai menonton', 'info')

    const epItems = $$('.episode-item')
    const currentIdx = [...epItems].findIndex(el =>
      el.getAttribute('onclick')?.includes(window._playerState?.episodeId)
    )
    if (currentIdx >= 0 && currentIdx < epItems.length - 1) {
      setTimeout(() => epItems[currentIdx + 1]?.click(), 1500)
    }
  }

  window.retryPlayer = function () {
    const state = window._playerState
    if (!state) { goBack(); return }
    state.retryCount++
    if (state.retryCount > 3) {
      showToast('Gagal memuat setelah 3 kali percobaan', 'error')
      goBack()
      return
    }
    const video = $('#videoPlayer')
    if (video) {
      video.style.display = 'none'
      video.src = ''
      video.load()
    }
    $('#playerError').style.display = 'none'
    $('.player-loading')?.remove()

    const loading = document.createElement('div')
    loading.className = 'player-loading'
    loading.innerHTML = '<div class="spinner"></div><p>Memuat ulang...</p>'
    $('.player-container')?.prepend(loading)

    player(main, state.dramaId, state.episodeId, state.title)
  }

  /* ===================================================================
     OPEN SEARCH (header button)
  =================================================================== */
  window.openSearch = function () {
    navigate('search')
  }

  /* ===================================================================
     WINDOW RESIZE HANDLER
  =================================================================== */
  function handleResize() {
    if (TG && TG.expand) TG.expand()
  }

  /* ===================================================================
     INIT
  =================================================================== */
  async function init() {
    try {
      initTelegram()
      await authenticate()

      const splash = $('#splash')
      const app = $('#app')

      if (splash) splash.classList.remove('active')
      if (app) app.style.display = ''

      if (isLoggedIn()) {
        try {
          const bmRes = await API.getBookmarks()
          ;(bmRes.data || []).forEach(b => {
            if (b.drama_id && b.provider) S.bookmarks.add(b.provider + ':' + b.drama_id)
          })
        } catch (e) { /* ignore */ }
      }

      const urlParams = new URLSearchParams(window.location.search)
      const startDrama = urlParams.get('drama')
      const startPage = urlParams.get('page')

      if (startDrama) {
        navigate('dramaDetail', { id: startDrama, provider: urlParams.get('provider') || 'dramabox' })
      } else if (startPage) {
        navigate(startPage)
      } else {
        navigate('home')
      }
    } catch (e) {
      console.error('Init error:', e)
      const splash = $('#splash')
      if (splash) splash.classList.remove('active')
      const app = $('#app')
      if (app) app.style.display = ''
      navigate('home')
    }

    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)
  }

  document.addEventListener('DOMContentLoaded', init)
  if (document.readyState === 'complete' || document.readyState === 'interactive') init()
})()
