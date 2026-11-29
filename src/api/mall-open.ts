import { ApiError, http } from './http'
import { asRecord } from './json'

/** 商城开放开关：开启后普通会员也能购买会员商城产品。默认关闭。 */
export interface MallOpenSetting {
  enabled: boolean
  updatedAt: string | null
}

const mallOpenPath = '/admin/settings/mall-open-to-non-members'

export async function fetchMallOpen(): Promise<MallOpenSetting> {
  const { data } = await http.get<unknown>(mallOpenPath)
  return readMallOpen(data)
}

export async function saveMallOpen(enabled: boolean): Promise<MallOpenSetting> {
  const { data } = await http.put<unknown>(mallOpenPath, { enabled })
  return readMallOpen(data)
}

function readMallOpen(data: unknown): MallOpenSetting {
  const record = asRecord(data)
  if (!record || typeof record.enabled !== 'boolean') {
    throw new ApiError('商城开放开关响应无效', 500)
  }
  const updatedAt =
    typeof record.updatedAt === 'string' && record.updatedAt ? record.updatedAt : null
  return { enabled: record.enabled, updatedAt }
}
