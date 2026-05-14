(() => {
  const BASE = (window.ISPLAY_CONFIG && window.ISPLAY_CONFIG.API_URL) || '/api'

  const getToken = () => sessionStorage.getItem('isplay_token')

  const headers = (withAuth = true) => {
    const h = { 'Content-Type': 'application/json' }
    if (withAuth) {
      const t = getToken()
      if (t) h['Authorization'] = 'Bearer ' + t
    }
    return h
  }

  const handleRes = async (res) => {
    if (!res.ok) {
      if (res.status === 401) {
        sessionStorage.removeItem('isplay_token')
        localStorage.removeItem('isplay_user')
      }
      const body = await res.json().catch(() => ({}))
      const err = new Error(body.message || ('HTTP ' + res.status))
      err.status = res.status
      throw err
    }
    return res.json()
  }

  const qs = (params) => {
    const s = new URLSearchParams()
    Object.keys(params).forEach(k => {
      if (params[k] !== undefined && params[k] !== null) s.set(k, params[k])
    })
    return s.toString()
  }

  const api = {
    get: (path, params = {}, withAuth = true) => {
      const url = BASE + path + (Object.keys(params).length ? '?' + qs(params) : '')
      return fetch(url, { headers: headers(withAuth) }).then(handleRes)
    },

    post: (path, body = {}, withAuth = true) => {
      return fetch(BASE + path, {
        method: 'POST',
        headers: headers(withAuth),
        body: JSON.stringify(body),
      }).then(handleRes)
    },

    del: (path, withAuth = true) => {
      return fetch(BASE + path, {
        method: 'DELETE',
        headers: headers(withAuth),
      }).then(handleRes)
    },

    login: (initData, startParam) =>
      api.post('/auth/telegram', { start_param: startParam || '' }, false),

    verifyToken: () => api.get('/auth/verify'),

    getHome: (params) => api.get('/dramas/home', params, false),
    getTrending: (params) => api.get('/dramas/trending', params, false),
    getLatest: (params) => api.get('/dramas/latest', params, false),
    getPopular: (params) => api.get('/dramas/popular', params, false),
    getRecommended: (params) => api.get('/dramas/recommended', params, false),
    search: (params) => api.get('/dramas/search', params, false),
    getDramaDetail: (id, params) => api.get('/dramas/drama/' + id, params, false),
    getEpisodes: (id, params) => api.get('/dramas/drama/' + id + '/episodes', params, false),
    getWatchUrl: (id, ep, params) => api.get('/dramas/watch/' + id + '/' + ep, params, false),

    getProfile: () => api.get('/user/profile'),
    getBookmarks: () => api.get('/user/bookmarks'),
    addBookmark: (data) => api.post('/user/bookmarks', data),
    removeBookmark: (provider, dramaId) => api.del('/user/bookmarks/' + provider + '/' + dramaId),
    getContinueWatching: () => api.get('/user/continue-watching'),
    updateContinueWatching: (data) => api.post('/user/continue-watching', data),

    getVipPackages: () => api.get('/vip/packages', {}, false),
    getVipStatus: () => api.get('/vip/status'),
  }

  window.ISPLAY_API = api
})()
