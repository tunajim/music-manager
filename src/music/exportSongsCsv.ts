import { Song } from '../models/Song'

const escapeCsv = (value: string): string => {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }

  return value
}

export const exportSongsToCsv = (songs: Song[]): string => {
  const header = ['Artist', 'Song', 'Tuning', 'Notes']
  const rows = songs.map((song) => [
    song.artist,
    song.title,
    song.tuning ?? '',
    song.notes ?? '',
  ])

  return [header, ...rows]
    .map((row) => row.map((value) => escapeCsv(value)).join(','))
    .join('\n')
}
