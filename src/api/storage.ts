import { http } from './http'
import { asRecord, readNullableString, readString } from './json'

export interface StorageSettings {
  configured: boolean
  secretIdMasked: string | null
  secretKeyMasked: string | null
  bucket: string | null
  region: string | null
  customDomain: string | null
  pathPrefix: string | null
  publicBaseUrl: string | null
  updatedAt: string | null
}

export interface StorageUpdate {
  secretId?: string
  secretKey?: string
  bucket?: string
  region?: string
  customDomain?: string
  pathPrefix?: string
}

export interface StorageTestResult {
  ok: boolean
  message: string
}

export interface ImageUploadResult {
  url: string
  provider: 'cos' | 'database'
  ref: string
}

function readSettings(record: Record<string, unknown> | null): StorageSettings {
  const r = record ?? {}
  const nullable = (key: string): string | null => {
    const value = r[key]
    return typeof value === 'string' && value !== '' ? value : null
  }
  return {
    configured: r.configured === true,
    secretIdMasked: nullable('secretIdMasked'),
    secretKeyMasked: nullable('secretKeyMasked'),
    bucket: nullable('bucket'),
    region: nullable('region'),
    customDomain: nullable('customDomain'),
    pathPrefix: nullable('pathPrefix'),
    publicBaseUrl: nullable('publicBaseUrl'),
    updatedAt: nullable('updatedAt'),
  }
}

export async function fetchStorageSettings(): Promise<StorageSettings> {
  const { data } = await http.get<unknown>('/admin/storage/settings')
  return readSettings(asRecord(data))
}

export async function saveStorageSettings(update: StorageUpdate): Promise<StorageSettings> {
  const { data } = await http.put<unknown>('/admin/storage/settings', update)
  return readSettings(asRecord(data))
}

export async function clearStorageSettings(): Promise<StorageSettings> {
  const { data } = await http.delete<unknown>('/admin/storage/settings')
  return readSettings(asRecord(data))
}

/** 连接测试用当前表单里的凭据，不依赖已保存配置。 */
export async function testStorageSettings(update: StorageUpdate): Promise<StorageTestResult> {
  const { data } = await http.post<unknown>('/admin/storage/settings/test', update)
  const record = asRecord(data) ?? {}
  return { ok: record.ok === true, message: readString(record.message) }
}

/** 通用图片上传。返回可直接写进正文/商品字段的地址。 */
export async function uploadImage(file: File): Promise<ImageUploadResult> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await http.post<unknown>('/admin/storage/uploads/image', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30_000,
  })
  const record = asRecord(data) ?? {}
  return {
    url: readString(record.url),
    provider: record.provider === 'cos' ? 'cos' : 'database',
    ref: readString(record.ref),
  }
}

/** 兼容富文本编辑器：老接口返回 { url }。 */
export async function uploadRichTextImage(file: File): Promise<string> {
  const result = await uploadImage(file)
  return result.url
}
