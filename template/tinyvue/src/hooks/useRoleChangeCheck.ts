import { Modal } from '@opentiny/vue'
import { isAxiosError } from 'axios'
import { watch } from 'vue'
import { checkRoleStatus, getUserInfo } from '@/api/user'
import { useMenuStore } from '@/store/modules/router'
import useUserStore from '@/store/modules/user'
import type { Role } from '@/store/modules/user/types'
import { flushRouter } from '@/router/guard/menu'

const CHECK_INTERVAL = 30_000
const MAX_CONSECUTIVE_ERRORS = 3

export function useRoleChangeCheck() {
  let timer: ReturnType<typeof setInterval> | null = null
  let consecutiveErrors = 0
  let hasShownNetworkWarning = false
  const userStore = useUserStore()

  function isRouteAccessible(router: any, routeName: string | symbol | undefined): boolean {
    if (!routeName || typeof routeName !== 'string') return false
    if (routeName === 'notFound') return false
    return router.hasRoute(routeName)
  }

  async function redirectToSafeRoute(router: any) {
    const currentRoute = router.currentRoute.value
    if (isRouteAccessible(router, currentRoute.name)) return
    const menuStore = useMenuStore()
    if (menuStore.flatMenuList.length > 0) {
      const firstMenu = menuStore.flatMenuList.find((m: any) => m.url)
      if (firstMenu) {
        router.replace(firstMenu.url)
        return
      }
    }
    router.replace({ name: 'login' })
  }

  async function handleRoleChange() {
    const menuStore = useMenuStore()

    try {
      Modal.message({
        message: '检测到角色权限变更，正在刷新…',
        status: 'info',
        duration: 5000,
      })

      const { data } = await getUserInfo()
      if (!data || !data.role || !data.role.length) return

      const newRoleId = data.role[0].id
      const newRoleName = data.role[0].name
      const roleChanged = newRoleId !== userStore.roleId
      const permissionChanged = hasPermissionChanged(
        data.role as unknown as Role[],
        userStore.rolePermission ?? []
      )

      if (!roleChanged && !permissionChanged) return

      userStore.setInfo({
        role: newRoleName,
        job: newRoleName,
        roleId: newRoleId,
      })
      userStore.rolePermission = (data.role as unknown as Role[])
        .flatMap(r => r.permission)
        .map(p => p.name)

      menuStore.menuList = []
      const router = (await import('@/router')).default
      await flushRouter(router)
      await redirectToSafeRoute(router)

      Modal.message({
        message: '角色权限已更新，菜单已刷新',
        status: 'success',
      })
    } catch {
      Modal.message({
        message: '角色权限刷新失败，请稍后手动刷新页面',
        status: 'warning',
      })
    }
  }

  function hasPermissionChanged(roles: Role[], oldPermissions: string[]): boolean {
    const newPermissions = roles.flatMap(r => r.permission).map(p => p.name)
    const newSet = new Set(newPermissions)
    const oldSet = new Set(oldPermissions)
    if (newSet.size !== oldSet.size) return true
    for (const p of newSet) {
      if (!oldSet.has(p)) return true
    }
    return false
  }

  async function poll() {
    if (!userStore.accessToken) return
    try {
      const { data } = await checkRoleStatus()
      consecutiveErrors = 0
      hasShownNetworkWarning = false
      if (data?.changed) {
        await handleRoleChange()
      }
    } catch (err) {
      if (isAxiosError(err) && (err.response?.status === 401 || err.response?.status === 403)) {
        stop()
        return
      }
      consecutiveErrors += 1
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS && !hasShownNetworkWarning) {
        hasShownNetworkWarning = true
        Modal.message({
          message: '角色变更检测连接异常，请检查网络连接',
          status: 'warning',
        })
      }
    }
  }

  function start() {
    if (timer) return
    consecutiveErrors = 0
    hasShownNetworkWarning = false
    timer = setInterval(poll, CHECK_INTERVAL)
  }

  function stop() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  watch(
    () => userStore.accessToken,
    (token) => {
      if (token) {
        start()
      } else {
        stop()
      }
    },
    { immediate: true }
  )

  return { start, stop }
}
