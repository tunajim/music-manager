import type { SongInput } from '../models/Song'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim()

export interface PendingAdditionRecord {
  id: string
  title: string
  artist: string
  status: 'pending'
  createdAt: string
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
    },
    body: JSON.stringify(song),
  })

  return readJson<PendingAdditionRecord>(response)
}
