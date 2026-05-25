import type { Invite } from '../../storage/schema'
import { voyagerGet } from '../client'
import { transformInvite } from '../transformer'

const PAGE_SIZE = 20
const MAX_PARALLEL = 5

export async function fetchAllInvitations(): Promise<Invite[]> {
  const firstPage = await voyagerGet(
    `/voyager/api/relationships/invitationViews?invitationType=RECEIVED&start=0&count=${PAGE_SIZE}`,
  )
  const first = firstPage as {
    paging: { count: number; start: number; total: number }
    elements: unknown[]
  }
  const total = first.paging.total
  const firstInvites = first.elements.map(transformInvite)

  if (total <= PAGE_SIZE) {
    return firstInvites
  }

  const remainingStarts: number[] = []
  for (let start = PAGE_SIZE; start < total; start += PAGE_SIZE) {
    remainingStarts.push(start)
  }

  const allInvites = [...firstInvites]

  for (let i = 0; i < remainingStarts.length; i += MAX_PARALLEL) {
    const batch = remainingStarts.slice(i, i + MAX_PARALLEL)
    const pages = await Promise.all(
      batch.map((start) =>
        voyagerGet(
          `/voyager/api/relationships/invitationViews?start=${start}&count=${PAGE_SIZE}`,
        ),
      ),
    )
    for (const page of pages) {
      const p = page as { elements: unknown[] }
      allInvites.push(...p.elements.map(transformInvite))
    }
  }

  return allInvites
}
