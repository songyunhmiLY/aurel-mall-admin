import { computed, ref } from 'vue'
import { defineStore, type Pinia } from 'pinia'

import { login as requestLogin, type LoginPayload } from '@/api/auth'
import { clearSession, readSession, writeSession } from '@/utils/storage'

const defineAuthStore = defineStore('auth', () => {
  const stored = readSession()
  const token = ref(stored.token)
  const username = ref(stored.username)
  const isAuthenticated = computed(() => token.value.length > 0)

  async function signIn(payload: LoginPayload): Promise<void> {
    const result = await requestLogin(payload)
    token.value = result.token
    username.value = result.username
    writeSession(result.token, result.username)
  }

  function signOut(): void {
    token.value = ''
    username.value = ''
    clearSession()
  }

  return {
    token,
    username,
    isAuthenticated,
    signIn,
    signOut,
  }
})

let authStore: ReturnType<typeof defineAuthStore> | undefined

/** 在应用安装路由前绑定当前应用的 Pinia，避免首次导航时没有活跃实例。 */
export function bindAuthStore(pinia: Pinia): void {
  authStore = defineAuthStore(pinia)
}

export function useAuthStore(): ReturnType<typeof defineAuthStore> {
  if (!authStore) {
    throw new Error('auth store 尚未绑定 Pinia')
  }
  return authStore
}
