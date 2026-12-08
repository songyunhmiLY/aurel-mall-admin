import { http } from './http'
import { asRecord, readString } from './json'

export interface MediaAsset {
  id: string
  kind: 'image' | 'video'
  mime: string
  sizeBytes: string
  url: string
  provider: 'cos' | 'database'
  ref: string
  originalName: string
  uploaderAdminId: string
  createdAt: string
}

export interface AssetListResult {
  items: MediaAsset[]
  total: number
  page: number
  pageSize: number
}

export interface AssetQuery {
  kind?: 'image' | 'video'
  search?: string
  page?: number
  pageSize?: number
}

/** 素材库上传：图片或视频，multipart 字段名 file。 */
export async function uploadAsset(file: File): Promise<MediaAsset> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await http.post<unknown>('/admin/assets/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  })
  const record = asRecord(data)
  if (!record) throw new Error('素材上传响应无效')
  return {
    id: readString(record.id),
    kind: record.kind === 'video' ? 'video' : 'image',
    mime: readString(record.mime),
    sizeBytes: readString(record.sizeBytes),
    url: readString(record.url),
    provider: record.provider === 'cos' ? 'cos' : 'database',
    ref: readString(record.ref),
    originalName: readString(record.originalName),
    uploaderAdminId: readString(record.uploaderAdminId),
    createdAt: readString(record.createdAt),
  }
}

export async function fetchAssets(query: AssetQuery = {}): Promise<AssetListResult> {
  const { data } = await http.get<unknown>('/admin/assets', { params: query })
  const record = asRecord(data)
  if (!record) throw new Error('素材列表响应无效')
  const items = Array.isArray(record.items) ? record.items : []
  return {
    items: items.map((item) => {
      const row = asRecord(item) ?? {}
      return {
        id: readString(row.id),
        kind: row.kind === 'video' ? 'video' : 'image',
        mime: readString(row.mime),
        sizeBytes: readString(row.sizeBytes),
        url: readString(row.url),
        provider: row.provider === 'cos' ? 'cos' : 'database',
        ref: readString(row.ref),
        originalName: readString(row.originalName),
        uploaderAdminId: readString(row.uploaderAdminId),
        createdAt: readString(row.createdAt),
      }
    }),
    total: Number(record.total) || 0,
    page: Number(record.page) || 1,
    pageSize: Number(record.pageSize) || 20,
  }
}

export async function deleteAsset(id: string): Promise<void> {
  await http.delete(`/admin/assets/${id}`)
}
