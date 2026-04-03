import type { SongInput } from '../models/Song'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim()
const ADMIN_TOKEN_STORAGE_KEY = 'music-manager-admin-token'

export interface PendingAdditionRecord {
  id: string
  title: string
  artist: string
  status: 'pending'
  createdAt: string
}

export interface ApprovalRecord {
  id: string
  title: string
  artist: string
  status: 'approved'
}

const buildUrl = (path: string): string => {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not configured.')
  }

  return new URL(path, API_BASE_URL).toString()
}

const readJson = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}`)
  }

  return (await response.json()) as T
}

export const isApiConfigured = (): boolean => Boolean(API_BASE_URL)

export const getStoredAdminToken = (): string => {
  if (typeof window === 'undefined') {
    return ''
  }

  return window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) ?? ''
}

export const setStoredAdminToken = (token: string): void => {
  if (typeof window === 'undefined') {
    return
  }

  if (token.trim()) {
    window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token.trim())
    return
  }

  window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY)
}

const getAuthHeaders = (): HeadersInit => {
  const token = getStoredAdminToken()

  if (!token) {
    return {}
  }

  return {
    'X-Admin-Token': token,
  }
}

export const fetchSongs = async (): Promise<SongInput[]> => {
  const response = await fetch(buildUrl('/songs'))
  return readJson<SongInput[]>(response)
}

export const createPendingAddition = async (
  song: SongInput,
): Promise<PendingAdditionRecord> => {
  const response = await fetch(buildUrl('/pending-additions'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(song),
  })

  return readJson<PendingAdditionRecord>(response)
}

export const fetchPendingAdditions = async (): Promise<SongInput[]> => {
  const response = await fetch(buildUrl('/pending-additions'), {
    headers: {
      ...getAuthHeaders(),
    },
  })
  return readJson<SongInput[]>(response)
}

export const approvePendingAddition = async (
  pendingId: string,
): Promise<ApprovalRecord> => {
  const response = await fetch(buildUrl(`/pending-additions/${pendingId}/approve`), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
  })

  return readJson<ApprovalRecord>(response)
}
