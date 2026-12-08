import { createPinia } from 'pinia'

// 所有 store 共用同一个实例，避免路由首次导航早于应用挂载时找不到 Pinia。
export const pinia = createPinia()
