import { createApp } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'

import App from '@/App.vue'
import router from '@/router'
import { setUnauthorizedHandler } from '@/api/http'
import { bindAuthStore, useAuthStore } from '@/stores/auth'
import '@/styles/index.css'

const app = createApp(App)
const pinia = createPinia()

// 路由安装会触发首次导航，先激活 Pinia，确保守卫内可以创建 auth store。
setActivePinia(pinia)
app.use(pinia)
bindAuthStore(pinia)
app.use(router)
app.use(ElementPlus, { locale: zhCn })

setUnauthorizedHandler(() => {
  useAuthStore().signOut()
  const current = router.currentRoute.value
  if (current.name !== 'login') {
    void router.replace({
      name: 'login',
      query: { redirect: current.fullPath },
    })
  }
})

app.mount('#app')
