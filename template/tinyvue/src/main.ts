import { initializeWebMCPPolyfill } from '@mcp-b/webmcp-polyfill';
import TinySearchBox from '@opentiny/vue-search-box'
import { Modal } from '@opentiny/vue'
import { createApp } from 'vue'
import type { ErrorReporterFn } from '@/types/report-error'
import globalComponents from '@/components'
import App from './App.vue'
import directive from './directive'
import i18n from './locale'
import router from './router'
import store from './store'
import '@/api/interceptor'
import '@/assets/style/global.less'
import '@opentiny/vue-search-box/dist/index.css'
import 'virtual:uno.css'
import '@opentiny/icons/style/all.css'

initializeWebMCPPolyfill();

const isDev = import.meta.env.DEV

const captureException: ErrorReporterFn = (err, extra) => {
  if (isDev) {
    console.group('[Error Captured]')
    console.error('Error:', err)
    if (extra) {
      console.error('Extra:', extra)
    }
    console.trace()
    console.groupEnd()
  } else {
    console.error('[Production Error]', err, extra)
  }
}

const app = createApp(App)

app.config.errorHandler = (err, vm, info) => {
  captureException(err, {
    type: 'vue-error',
    info,
    component: vm?.$options?.name || vm?.$type?.name || 'anonymous',
  })
  if (!isDev && typeof err === 'string' && err.includes('Cannot destructure property')) {
    Modal.message({
      message: '系统发生异常，请刷新页面重试',
      status: 'error',
    })
  }
}

app.config.warnHandler = (msg, vm, trace) => {
  if (isDev) {
    console.warn('[Vue Warn]', msg, trace)
  }
}

if (!isDev) {
  window.addEventListener('unhandledrejection', (event) => {
    captureException(event.reason, {
      type: 'unhandled-promise-rejection',
      url: window.location.href,
    })
  })

  window.addEventListener('error', (event) => {
    const shouldIntercept = typeof event.message === 'string'
      && event.message.includes('Cannot destructure property')

    captureException(event.error || event.message, {
      type: 'global-error',
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    })

    if (shouldIntercept) {
      event.preventDefault()
      Modal.message({
        message: '系统发生异常，请刷新页面重试',
        status: 'error',
      })
    }
  })
}

app.config.globalProperties.$reportError = captureException

app.use(router)
app.use(store)
app.use(i18n({ locale: localStorage.getItem('tiny-locale') }))
app.use(globalComponents)
app.use(directive)
app.use(TinySearchBox)

app.mount('#app')
