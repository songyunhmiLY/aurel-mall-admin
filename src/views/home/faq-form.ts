import type { FaqCreateBody, FaqUpdateBody } from '@/api/home'
import { faqAnswerMax, faqQuestionMax, sortMax, sortMin } from '@/api/home'

export interface FaqDraft {
  question: string
  answer: string
  sortOrder: number | null
  publishNow: boolean
}

export function emptyFaqDraft(): FaqDraft {
  return { question: '', answer: '', sortOrder: 0, publishNow: false }
}

export function faqDraftProblem(draft: FaqDraft): string {
  const question = draft.question.trim()
  if (!question || question.length > faqQuestionMax) return '问题不正确'
  const answer = draft.answer.trim()
  if (!answer || answer.length > faqAnswerMax) return '答案不正确'
  const order = draft.sortOrder
  if (order == null || !Number.isInteger(order) || order < sortMin || order > sortMax) {
    return '排序不正确'
  }
  return ''
}

export function faqCreateBody(draft: FaqDraft): FaqCreateBody {
  const body: FaqCreateBody = {
    question: draft.question.trim(),
    answer: draft.answer.trim(),
    sortOrder: draft.sortOrder ?? 0,
  }
  if (draft.publishNow) body.visible = true
  return body
}

export function faqUpdateBody(draft: FaqDraft): FaqUpdateBody {
  return {
    question: draft.question.trim(),
    answer: draft.answer.trim(),
    sortOrder: draft.sortOrder ?? 0,
  }
}
