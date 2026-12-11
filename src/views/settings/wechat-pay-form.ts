import type { WechatPaySettings, WechatPayUpdate } from '@/api/wechat-pay'

export interface WechatPayDraft {
  merchantId: string
  apiCertificate: string
  apiV3Key: string
  publicKeyId: string
  publicKey: string
}

export interface WechatPayStatusCopy {
  tag: string
  alertType: 'success' | 'warning'
  title: string
  /** 公钥未配置时的额外提示：不影响发起支付，但会导致收不到回调。 */
  publicKeyHint: string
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
  const publicKeyHint = settings.publicKeyConfigured
    ? ''
    : '微信支付公钥未配置：如果商户平台已切换为「公钥」验签模式，支付回调将无法验签，用户付款后订单不会自动变为已支付。请在下方填写公钥 ID 与公钥。'
  if (settings.configured && missing.length === 0) {
    return {
      tag: '已配置',
      alertType: 'success',
      title: '已配置。证书、公钥与 APIv3 密钥留空保存表示不修改；更新时间见下方。',
      publicKeyHint,
    }
  }
  if (missing.length === 3) {
    return {
      tag: '未配置',
      alertType: 'warning',
      title: '尚未配置。填写商户号、API 证书和 APIv3 密钥后保存到服务器，三项齐备后才能发起真实支付。',
      publicKeyHint,
    }
  }
  return {
    tag: '未齐备',
    alertType: 'warning',
    title: `还缺${missing.join('、')}。可以先保存已填写的内容，三项齐备后即可收款。`,
    publicKeyHint,
  }
}

/**
 * 商户号填了才提交（必须是纯数字，留空不覆盖）。
 * 证书、公钥和密钥只在填了新值时提交，避免把掩码写回服务器。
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
  const publicKeyId = draft.publicKeyId.trim()
  if (publicKeyId && publicKeyId !== loaded.publicKeyId.trim()) update.publicKeyId = publicKeyId
  const publicKey = draft.publicKey.trim()
  if (publicKey) update.publicKey = publicKey
  if (Object.keys(update).length === 0) return null
  return update
}
