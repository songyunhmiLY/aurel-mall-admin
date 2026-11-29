import { ApiError, http } from './http'
import { asRecord, readBoolean, readId, readInteger, readNullableString, readString } from './json'

export interface MarketPerson {
  userId: string
  nickname: string
  inviteCode: string
  member: boolean
}

export interface MarketMember {
  userId: string
  nickname: string
  depth: number
  placedAt: string
}

export interface MarketBranch {
  userId: string
  nickname: string
  placedAt: string
  memberCount: number
  members: MarketMember[]
}

export interface MarketTree {
  userId: string
  seated: boolean
  depth: number | null
  placedAt: string
  parent: MarketPerson | null
  markets: MarketBranch[]
}

export interface MarketSubtreeItem {
  userId: string
  nickname: string
  inviteCode: string | null
  member: boolean
  parentUserId: string | null
  slot: number | null
  childCount: number
  /** 相对查询用户的层数（查询用户自身为 0）。 */
  depth: number
  placedAt: string | null
}

export interface MarketSubtree {
  depth: number
  seated: boolean
  items: MarketSubtreeItem[]
}

export async function fetchMarketTree(userId: string): Promise<MarketTree> {
  const { data } = await http.get<unknown>(`/admin/users/${encodeURIComponent(userId)}/market-tree`)
  return readTree(data)
}

export async function fetchMarketSubtree(userId: string, depth: number): Promise<MarketSubtree> {
  const { data } = await http.get<unknown>(
    `/admin/users/${encodeURIComponent(userId)}/market-subtree`,
    { params: { depth: String(depth) } },
  )
  const record = asRecord(data)
  const reported = readInteger(record?.depth)
  const seated = readBoolean(record?.seated)
  const items = record?.items
  if (!record || reported == null || seated == null || !Array.isArray(items)) {
    throw new ApiError('市场子树响应无效', 500)
  }
  return {
    depth: reported,
    seated,
    items: items.map((item) => {
      const row = asRecord(item)
      const id = readId(row?.userId)
      const nodeDepth = readInteger(row?.depth)
      if (!row || !id || nodeDepth == null) throw new ApiError('市场子树响应无效', 500)
      return {
        userId: id,
        nickname: readString(row.nickname),
        inviteCode: readNullableString(row.inviteCode),
        member: readBoolean(row.member) === true,
        parentUserId: row.parentUserId == null ? null : readId(row.parentUserId),
        slot: readInteger(row.slot),
        childCount: readInteger(row.childCount) ?? 0,
        depth: nodeDepth,
        placedAt: readNullableString(row.placedAt),
      }
    }),
  }
}

function readTree(data: unknown): MarketTree {
  const record = asRecord(data)
  const userId = readId(record?.userId)
  const seated = readBoolean(record?.seated)
  const markets = record?.markets
  if (!record || !userId || seated == null || !Array.isArray(markets)) {
    throw new ApiError('市场关系响应无效', 500)
  }
  return {
    userId,
    seated,
    depth: readInteger(record.depth),
    placedAt: readNullableString(record.placedAt),
    parent: record.parent == null ? null : readPerson(record.parent),
    markets: markets.map((item) => readBranch(item)),
  }
}

function readPerson(data: unknown): MarketPerson {
  const record = asRecord(data)
  const userId = readId(record?.userId)
  const member = readBoolean(record?.member)
  if (!record || !userId || member == null) throw new ApiError('市场关系响应无效', 500)
  return {
    userId,
    nickname: readString(record.nickname),
    inviteCode: readNullableString(record.inviteCode),
    member,
  }
}

function readBranch(data: unknown): MarketBranch {
  const record = asRecord(data)
  const userId = readId(record?.userId)
  const memberCount = readInteger(record?.memberCount)
  const members = record?.members
  if (!record || !userId || memberCount == null || !Array.isArray(members)) {
    throw new ApiError('市场关系响应无效', 500)
  }
  return {
    userId,
    nickname: readString(record.nickname),
    placedAt: readNullableString(record.placedAt),
    memberCount,
    members: members.map((item) => readMember(item)),
  }
}

function readMember(data: unknown): MarketMember {
  const record = asRecord(data)
  const userId = readId(record?.userId)
  const depth = readInteger(record?.depth)
  if (!record || !userId || depth == null) throw new ApiError('市场关系响应无效', 500)
  return {
    userId,
    nickname: readString(record.nickname),
    depth,
    placedAt: readNullableString(record.placedAt),
  }
}
