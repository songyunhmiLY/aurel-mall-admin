import { http } from './http'
import { asRecord, readId, readNullableString, readPage, readString } from './json'

export type FeedbackStatus = 'unread' | 'processing' | 'done'

export interface Feedback {
  id: string
  userId: string
  content: string
  contact: string
  status: FeedbackStatus
  viewedAt: string
  viewedByAdminId: string
  handledAt: string
  handledBy: string
  handlingNote: string
  createdAt: string
  updatedAt: string
}

export interface FeedbackListResult {
  items: Feedback[]
  total: number
  page: number
  pageSize: number
  unreadCount: number
}

export interface FeedbackQuery {
  status?: FeedbackStatus
  search?: string
  page?: number
  pageSize?: number
}

export async function fetchFeedback(query: FeedbackQuery = {}): Promise<FeedbackListResult> {
  const { data } = await http.get<unknown>('/admin/feedback', { params: query })
  const page = readPage(data, '反馈')
  const record = asRecord(data)
  return { ...page, items: page.items.map(readFeedback), unreadCount: Number(record?.unreadCount) || 0 }
}

export async function fetchFeedbackDetail(id: string): Promise<Feedback> {
  const { data } = await http.get<unknown>(`/admin/feedback/${id}`)
  return readFeedback(data)
}

export async function handleFeedback(id: string, handledBy: string, handlingNote: string): Promise<Feedback> {
  const { data } = await http.post<unknown>(`/admin/feedback/${id}/handle`, { handledBy, handlingNote })
  return readFeedback(data)
}

export async function deleteFeedback(id: string): Promise<void> {
  await http.delete(`/admin/feedback/${id}`)
}

function readFeedback(value: unknown): Feedback {
  const row = asRecord(value) ?? {}
  const status = readString(row.status)
  return {
    id: readId(row.id),
    userId: readId(row.userId),
    content: readString(row.content),
    contact: readNullableString(row.contact),
    status: status === 'processing' || status === 'done' ? status : 'unread',
    viewedAt: readNullableString(row.viewedAt),
    viewedByAdminId: readId(row.viewedByAdminId),
    handledAt: readNullableString(row.handledAt),
    handledBy: readNullableString(row.handledBy),
    handlingNote: readNullableString(row.handlingNote),
    createdAt: readString(row.createdAt),
    updatedAt: readString(row.updatedAt),
  }
}
