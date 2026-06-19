import { Modal } from '@opentiny/vue'
import { onBeforeUnmount, onMounted } from 'vue'
import { checkRoleStatus, getUserInfo } from '@/api/user'
import { useMenuStore } from '@/store/modules/router'
import useUserStore from '@/store/modules/user'
import { isLogin } from '@/utils/auth'
import type { Role } from '@/store/modules/user/types'
import { flushRouter } from '@/router/guard/menu'

const CHECK_INTERVAL = 30_000

export function useRoleChangeCheck() {
  let timer: ReturnType<typeof setInterval> | null = null

  async function handleRoleChange() {
    const userStore = useUserStore()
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
    if (!isLogin()) return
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

  onMounted(() => {
    start()
  })

  onBeforeUnmount(() => {
    stop()
  })

  return { start, stop }
}
