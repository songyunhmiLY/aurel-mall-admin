import { ApiError, http } from './http'
import { asRecord, readBoolean, readId, readInteger, readNullableString, readString } from './json'

export interface TreeLookup {
  userId: string
  nickname: string
  inviteCode: string | null
  seated: boolean
  parentUserId: string | null
  childCount: number
  depth: number | null
  inviterUserId: string | null
}

export interface TreeNodeInfo {
  userId: string
  nickname: string
  parentUserId: string | null
  depth: number
  childCount: number
  path: string
}

export interface TreeGate {
  open: boolean
  performanceMonth: string | null
  payoutDate: string | null
  blocked: boolean
  reason: string | null
}

export interface TreeMovePreview {
  ok: boolean
  blockers: string[]
  source: TreeNodeInfo | null
  target: TreeNodeInfo | null
  subtreeSize: number
  maxNewPathLength: number
  gate: TreeGate
}

export interface TreeSeatPreview {
  ok: boolean
  blockers: string[]
  user: { userId: string; nickname: string; seated: boolean } | null
  target: TreeNodeInfo | null
  gate: TreeGate
}

export interface TreeMoveResult {
  sourceUserId: string
  targetUserId: string
  movedCount: number
  slot: number
}

export interface TreeSeatResult {
  userId: string
  targetUserId: string
  slot: number
}

/** 按用户 ID 或邀请码找一个人，附带席位概要。找不到返回 null。 */
export async function lookupTreeUser(query: string): Promise<TreeLookup | null> {
  const { data } = await http.get<unknown>(
    `/admin/network-tree/lookup?query=${encodeURIComponent(query)}`,
  )
  if (data == null) return null
  const record = asRecord(data)
  const userId = readId(record?.userId)
  if (!record || !userId) return null
  return {
    userId,
    nickname: readString(record.nickname),
    inviteCode: readNullableString(record.inviteCode),
    seated: readBoolean(record.seated) === true,
    parentUserId: readId(record.parentUserId) || null,
    childCount: readInteger(record.childCount) ?? 0,
    depth: readInteger(record.depth),
    inviterUserId: readId(record.inviterUserId) || null,
  }
}

export async function fetchMovePreview(source: string, target: string): Promise<TreeMovePreview> {
  const { data } = await http.get<unknown>(
    `/admin/network-tree/move-preview?source=${encodeURIComponent(source)}&target=${encodeURIComponent(target)}`,
  )
  const record = asRecord(data)
  if (!record) throw new ApiError('预检响应无效', 500)
  return {
    ok: readBoolean(record.ok) === true,
    blockers: Array.isArray(record.blockers) ? record.blockers.map((item) => readString(item)) : [],
    source: readNode(record.source),
    target: readNode(record.target),
    subtreeSize: readInteger(record.subtreeSize) ?? 0,
    maxNewPathLength: readInteger(record.maxNewPathLength) ?? 0,
    gate: readGate(record.gate),
  }
}

export async function fetchSeatPreview(userId: string, target: string): Promise<TreeSeatPreview> {
  const { data } = await http.get<unknown>(
    `/admin/network-tree/seat-preview?userId=${encodeURIComponent(userId)}&target=${encodeURIComponent(target)}`,
  )
  const record = asRecord(data)
  if (!record) throw new ApiError('预检响应无效', 500)
  const user = asRecord(record.user)
  return {
    ok: readBoolean(record.ok) === true,
    blockers: Array.isArray(record.blockers) ? record.blockers.map((item) => readString(item)) : [],
    user: user
      ? {
          userId: readId(user.userId),
          nickname: readString(user.nickname),
          seated: readBoolean(user.seated) === true,
        }
      : null,
    target: readNode(record.target),
    gate: readGate(record.gate),
  }
}

export async function moveTree(
  sourceUserId: string,
  targetUserId: string,
  opType: 'move' | 'remove',
): Promise<TreeMoveResult> {
  const { data } = await http.post<unknown>('/admin/network-tree/move', {
    sourceUserId,
    targetUserId,
    opType,
  })
  const record = asRecord(data)
  if (!record) throw new ApiError('操作响应无效', 500)
  return {
    sourceUserId: readId(record.sourceUserId),
    targetUserId: readId(record.targetUserId),
    movedCount: readInteger(record.movedCount) ?? 0,
    slot: readInteger(record.slot) ?? 0,
  }
}

export async function seatTree(userId: string, targetUserId: string): Promise<TreeSeatResult> {
  const { data } = await http.post<unknown>('/admin/network-tree/seat', {
    userId,
    targetUserId,
  })
  const record = asRecord(data)
  if (!record) throw new ApiError('操作响应无效', 500)
  return {
    userId: readId(record.userId),
    targetUserId: readId(record.targetUserId),
    slot: readInteger(record.slot) ?? 0,
  }
}

function readNode(value: unknown): TreeNodeInfo | null {
  const record = asRecord(value)
  const userId = readId(record?.userId)
  if (!record || !userId) return null
  return {
    userId,
    nickname: readString(record.nickname),
    parentUserId: readId(record.parentUserId) || null,
    depth: readInteger(record.depth) ?? 0,
    childCount: readInteger(record.childCount) ?? 0,
    path: readString(record.path),
  }
}

function readGate(value: unknown): TreeGate {
  const record = asRecord(value)
  return {
    open: readBoolean(record?.open) === true,
    performanceMonth: readNullableString(record?.performanceMonth) || null,
    payoutDate: readNullableString(record?.payoutDate) || null,
    blocked: readBoolean(record?.blocked) === true,
    reason: readNullableString(record?.reason) || null,
  }
}
