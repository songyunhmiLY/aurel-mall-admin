import type { WechatPaySettings, WechatPayUpdate } from '@/api/wechat-pay'

export interface WechatPayDraft {
  merchantId: string
  apiCertificate: string
  apiV3Key: string
}

export interface WechatPayStatusCopy {
  tag: string
  alertType: 'success' | 'warning'
  title: string
}

/** 掩码含 *，原样展示。 */
export function isMaskedSecret(value: string): boolean {
  return value.includes('*')
}

export function missingWechatPayFields(settings: WechatPaySettings): string[] {
  const missing: string[] = []
  if (!settings.merchantId.trim()) missing.push('商户号')
  if (!settings.certificateConfigured) missing.push('API 证书')
  if (!settings.apiV3KeyMasked.trim()) missing.push('APIv3 密钥')
  return missing
}

export function wechatPayStatusCopy(settings: WechatPaySettings): WechatPayStatusCopy {
  const missing = missingWechatPayFields(settings)
  if (settings.configured && missing.length === 0) {
    return {
      tag: '已配置',
      alertType: 'success',
      title: '已配置。证书与 APIv3 密钥留空保存表示不修改；更新时间见下方。',
    }
  }
  if (missing.length === 3) {
    return {
      tag: '未配置',
      alertType: 'warning',
      title: '尚未配置。填写商户号、API 证书和 APIv3 密钥后保存到服务器，三项齐备后才能发起真实支付。',
    }
  }
  return {
    tag: '未齐备',
    alertType: 'warning',
    title: `还缺${missing.join('、')}。可以先保存已填写的内容，三项齐备后即可收款。`,
  }
}

/**
 * 商户号填了才提交（必须是纯数字，留空不覆盖）。
 * 证书和密钥只在填了新值时提交，避免把掩码写回服务器。
 */
export function buildWechatPayUpdate(
  draft: WechatPayDraft,
  loaded: WechatPaySettings,
): WechatPayUpdate | null {
  const update: WechatPayUpdate = {}
  const merchantId = draft.merchantId.trim()
  if (merchantId) update.merchantId = merchantId
  const certificate = draft.apiCertificate.trim()
  if (certificate) update.apiCertificate = certificate
  const apiV3Key = draft.apiV3Key.trim()
  if (apiV3Key && apiV3Key !== loaded.apiV3KeyMasked.trim()) update.apiV3Key = apiV3Key
  if (Object.keys(update).length === 0) return null
  return update
}
