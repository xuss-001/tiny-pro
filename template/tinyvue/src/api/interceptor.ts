import type { AxiosRequestConfig, AxiosResponse } from 'axios'
import { Modal } from '@opentiny/vue'
import locale from '@opentiny/vue-locale'
import axios from 'axios'
import router from '@/router'
import { clearToken, getToken } from '@/utils/auth'

export interface HttpResponse<T = unknown> {
  errMsg: string
  code: string | number
  data: T
}

const { VITE_API_BASE_URL, VITE_BASE_API, VITE_MOCK_IGNORE, DEV } = import.meta
  .env || { VITE_BASE_API: '', VITE_MOCK_IGNORE: '', DEV: false }

if (VITE_API_BASE_URL) {
  axios.defaults.baseURL = VITE_API_BASE_URL
}

let isRedirectingToLogin = false
let networkErrorToastId: string | number | null = null
const NETWORK_ERROR_COOLDOWN = 3000

const showNetworkError = (message: string) => {
  if (networkErrorToastId) {
    return
  }
  const result = Modal.message({
    message,
    status: 'error',
  })
  networkErrorToastId = result?.id || Date.now()
  setTimeout(() => {
    networkErrorToastId = null
  }, NETWORK_ERROR_COOLDOWN)
}

const ignoreMockApiList = VITE_MOCK_IGNORE?.split(',') || []
axios.interceptors.request.use(
  (config: AxiosRequestConfig): any => {
    const isProxy = ignoreMockApiList.includes(config.url)
    if (isProxy) {
      config.url = config.url?.replace(VITE_BASE_API, '/api/v1')
    }

    const token = getToken()
    if (token) {
      if (!config.headers) {
        config.headers = {}
      }
      config.headers.Authorization = `Bearer ${token}`
    }

    config.headers = { ...config.headers }
    config.headers['x-lang'] = localStorage.getItem('tiny-locale') ?? 'zhCN'

    return config
  },
  (error) => {
    if (DEV) {
      console.error('[Request Error]', error)
    }
    return Promise.reject(error)
  },
)
// add response interceptors
axios.interceptors.response.use(
  (response: AxiosResponse<HttpResponse>) => {
    const res = response
    if (res.request.responseURL.includes('mock')) {
      return res.data
    }
    return res
  },
  (error) => {
    let status: number | undefined
    let data: any = {}
    let messageKey = 'http.error.Unknown'

    if (error.response) {
      status = error.response.status
      data = error.response.data || {}
    } else if (error.request) {
      if (error.code === 'ECONNABORTED' && error.message?.includes('timeout')) {
        messageKey = 'http.error.Timeout'
      } else if (
        error.message === 'Network Error' ||
        error.code === 'ERR_NETWORK'
      ) {
        messageKey = 'http.error.NetworkError'
      } else {
        messageKey = 'http.error.ServerUnavailable'
      }
      data.message = locale.t(messageKey)
    } else {
      data.message = error.message || locale.t(messageKey)
    }

    if (status === 403 && error.config?.method?.toLowerCase() === 'get') {
      Modal.message({
        message: data.message,
        status: 'error',
      })
    }
    if (status === 401) {
      if (!isRedirectingToLogin) {
        isRedirectingToLogin = true
        Modal.message({
          message: locale.t('http.error.TokenExpire'),
          status: 'error',
        })
        clearToken()

        const removeAfterEach = router.afterEach(() => {
          isRedirectingToLogin = false
          removeAfterEach()
        })

        router.replace({ name: 'login' }).catch(() => {
          isRedirectingToLogin = false
          removeAfterEach()
        })
      }
      return Promise.reject(
        Object.assign(error, {
          __handled401: true,
        }),
      )
    }
    if (status === 400) {
      data.message = error.response?.data?.errors?.[0] ?? data.message
    }

    if (!error.response) {
      showNetworkError(data.message || locale.t(messageKey))
    }

    if (DEV) {
      console.error('[Response Error]', {
        url: error.config?.url,
        status,
        code: error.code,
        message: data.message || error.message,
      })
    }

    return Promise.reject(error)
  },
)
