import { ApiError, http } from './http'

/** 与 GET/PUT /api/v1/admin/settings/wechat-pay 的 data 对应。 */
export interface WechatPaySettings {
  merchantId: string
  /** APIv3 密钥掩码（含 *），未配置时为空串。客户端不接触原文。 */
  apiV3KeyMasked: string
  /** 商户证书是否已配置且可解析。 */
  certificateConfigured: boolean
  /** 微信支付公钥是否已配置且可解析（回调验签用）。 */
  publicKeyConfigured: boolean
  /** 微信支付公钥 ID（PUB_KEY_ID_ 开头）。 */
  publicKeyId: string
  /** 三项齐备才为 true（公钥不影响此项，只影响回调验签）。 */
  configured: boolean
  updatedAt: string | null
}

export interface WechatPayUpdate {
  merchantId?: string
  apiCertificate?: string
  apiV3Key?: string
  publicKeyId?: string
  publicKey?: string
}

const path = '/admin/settings/wechat-pay'

export async function fetchWechatPaySettings(): Promise<WechatPaySettings> {
  const { data } = await http.get<unknown>(path)
  return normalizeWechatPaySettings(data)
}

export async function saveWechatPaySettings(body: WechatPayUpdate): Promise<WechatPaySettings> {
  const { data } = await http.put<unknown>(path, body)
  if (data == null) throw new ApiError('保存响应无效', 500)
  return normalizeWechatPaySettings(data)
}

export function normalizeWechatPaySettings(data: unknown): WechatPaySettings {
  if (data == null || typeof data !== 'object') {
    throw new ApiError('微信支付配置响应无效', 500)
  }
  const record = data as Record<string, unknown>
  return {
    merchantId: asString(record.merchantId),
    apiV3KeyMasked: asString(record.apiV3KeyMasked),
    certificateConfigured: record.certificateConfigured === true,
    publicKeyConfigured: record.publicKeyConfigured === true,
    publicKeyId: asString(record.publicKeyId),
    configured: record.configured === true,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : null,
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}
