import { Modal } from '@opentiny/vue'
import { watch } from 'vue'
import { checkRoleStatus, getUserInfo } from '@/api/user'
import { useMenuStore } from '@/store/modules/router'
import useUserStore from '@/store/modules/user'
import type { Role } from '@/store/modules/user/types'
import { flushRouter } from '@/router/guard/menu'

const CHECK_INTERVAL = 30_000

export function useRoleChangeCheck() {
  let timer: ReturnType<typeof setInterval> | null = null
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
        message: '您的角色权限已更新，菜单已刷新',
        status: 'info',
      })
    } catch {
      // ignore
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
      if (data?.changed) {
        await handleRoleChange()
      }
    } catch {
      // ignore - e.g. 401 when token expired
    }
  }

  function start() {
    if (timer) return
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
