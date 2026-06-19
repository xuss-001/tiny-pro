import type { LocationQueryRaw, Router } from 'vue-router'
import type { Role } from '@/store/modules/user/types'
import NProgress from 'nprogress'
import { getUserInfo } from '@/api/user'
import { _i18 } from '@/locale'
import { useUserStore } from '@/store'
import { useMenuStore } from '@/store/modules/router'
import { useLocales } from '@/store/modules/locales'
import { setToken } from '@/utils/auth'
import { flushRouter } from '@/router/guard/menu'

function findFirstAccessiblePath(menuStore: ReturnType<typeof useMenuStore>): string | null {
  const first = menuStore.flatMenuList.find((m: any) => m.url)
  return first?.url ?? null
}

export default function setupInfoGuard(router: Router) {
  router.beforeEach(async (to, from, next) => {
    NProgress.start()
    if (to.name === 'login') {
      next()
      NProgress.done()
      return
    }
    const userStore = useUserStore()
    const localesStore = useLocales()

    let data = null
    try {
      const res = await getUserInfo()
      data = res.data
    } catch {
      data = null
    }

    if (!data) {
      next({
        name: 'login',
        query: {
          redirect: to.name,
          ...to.query,
        } as LocationQueryRaw,
      })
      setToken('')
      NProgress.done()
      return
    }
    if (localesStore.shouldFetch) {
      await localesStore.fetchLang()
      await localesStore.fetchLocalTable()
    }
    if (localesStore.shouldMerge) {
      const entries = Object.entries(localesStore.localTable)
      for (let i = 0; i < entries.length; i += 1) {
        const lang = entries[i][0]
        const value = entries[i][1]
        _i18?.global.mergeLocaleMessage(lang, value)
      }
    }
    localesStore.$patch({
      shouldFetch: false,
      shouldMerge: false,
    })

    const prevRoleId = userStore.roleId
    const prevPermissions = [...(userStore.rolePermission ?? [])]

    userStore.setInfo(data)
    userStore.setInfo({
      role: data.role[0].name,
      job: data.role[0].name,
      roleId: data.role[0].id,
    })
    userStore.rolePermission = (data.role as unknown as Role[])
      .flatMap(role => role.permission)
      .map(permission => permission.name)

    const roleChanged = prevRoleId && prevRoleId !== data.role[0].id
    let permissionChanged = false
    if (!roleChanged && prevPermissions.length > 0) {
      const newPermissions = (data.role as unknown as Role[])
        .flatMap(role => role.permission)
        .map(permission => permission.name)
      const newSet = new Set(newPermissions)
      const oldSet = new Set(prevPermissions)
      permissionChanged = newSet.size !== oldSet.size
      if (!permissionChanged) {
        for (const p of newSet) {
          if (!oldSet.has(p)) {
            permissionChanged = true
            break
          }
        }
      }
    }

    if (roleChanged || permissionChanged) {
      const menuStore = useMenuStore()
      menuStore.menuList = []
      await flushRouter(router)

      if (typeof to.name === 'string' && to.name !== 'notFound' && !router.hasRoute(to.name)) {
        const safePath = findFirstAccessiblePath(menuStore)
        if (safePath) {
          next({ path: safePath, replace: true })
        } else {
          next({ name: 'login', replace: true })
        }
        NProgress.done()
        return
      }

      next({ ...to, replace: true })
      NProgress.done()
      return
    }

    next()
    NProgress.done()
  })
}
