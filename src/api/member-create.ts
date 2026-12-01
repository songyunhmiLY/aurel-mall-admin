import { ApiError, http } from './http'
import { asRecord, readBoolean, readId, readInteger, readString } from './json'

export interface BlankUserResult {
  userId: string
  account: string
  nickname: string
  inviterId: string
  inviterNickname: string
  seated: boolean
  seat: { targetUserId: string; slot: number } | null
}

/** 创建空白用户：指定邀请者，可选指定市场树节点免报单入座。 */
export async function createBlankUser(input: {
  inviterId: string
  account?: string
  nickname?: string
  password?: string
  seatTargetUserId?: string
}): Promise<BlankUserResult> {
  const { data } = await http.post<unknown>('/admin/users/blank', input)
  const record = asRecord(data)
  const userId = readId(record?.userId)
  if (!record || !userId) throw new ApiError('创建响应无效', 500)
  const seatRecord = asRecord(record.seat)
  return {
    userId,
    account: readString(record.account),
    nickname: readString(record.nickname),
    inviterId: readId(record.inviterId),
    inviterNickname: readString(record.inviterNickname),
    seated: readBoolean(record.seated) === true,
    seat: seatRecord
      ? {
          targetUserId: readId(seatRecord.targetUserId),
          slot: readInteger(seatRecord.slot) ?? 0,
        }
      : null,
  }
}

/** 删除后台创建的空白用户。服务端校验：无订单、无下级、无余额等业务数据。 */
export async function deleteBlankUser(userId: string): Promise<void> {
  await http.post(`/admin/users/${userId}/delete-blank`)
}
