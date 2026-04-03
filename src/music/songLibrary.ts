import songsCsv from './songs.csv?raw'
import { parseSongsCsv } from './parseSongsCsv'

export const songLibrary = parseSongsCsv(songsCsv)
