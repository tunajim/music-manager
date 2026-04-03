import { Song, type SongInput } from '../models/Song'

type SectionConfig = {
  section: string
  titleFirst: boolean
}

const SECTION_CONFIGS: Record<string, SectionConfig> = {
  medleys: { section: 'medleys', titleFirst: false },
  "these are songs we've done but need to add": {
    section: 'songs_to_add',
    titleFirst: true,
  },
  'these are just some party song ideas i had in case we are bored': {
    section: 'party_ideas',
    titleFirst: true,
  },
}

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const splitCsvLine = (line: string): string[] => {
  const values: string[] = []
  let current = ''
  let inQuotes = false

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]

    if (char === '"') {
      const nextChar = line[index + 1]

      if (inQuotes && nextChar === '"') {
        current += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }

      continue
    }

    if (char === ',' && !inQuotes) {
      values.push(current)
      current = ''
      continue
    }

    current += char
  }

  values.push(current)
  return values
}

const normalizeCell = (value: string | undefined): string =>
  value?.replace(/^\uFEFF/, '').trim() ?? ''

const isDividerRow = (first: string, second: string): boolean =>
  Boolean(first) && first === second && /^[A-Z#]$/.test(first)

const createSongInput = (
  artist: string,
  title: string,
  tuning: string,
  section: string,
  notes: string,
): SongInput => ({
  id: slugify(`${artist}-${title}`),
  artist,
  title,
  genre: 'Unknown',
  tuning: tuning || undefined,
  notes: notes || undefined,
  tags: [section.replaceAll('_', '-')],
  rightsStatus: 'external_link_only',
  status: section === 'songs_to_add' ? 'learning' : 'active',
})

export const parseSongsCsv = (csvText: string): Song[] => {
  const rows = csvText
    .split(/\r?\n/)
    .map((line) => splitCsvLine(line).map(normalizeCell))

  const songs: Song[] = []
  let currentSection = 'library'
  let titleFirst = false

  for (const row of rows) {
    const [first = '', second = '', third = '', , , sixth = ''] = row

    if (!first && !second && !third && !sixth) {
      continue
    }

    const normalizedFirst = first.toLowerCase()
    const sectionConfig = SECTION_CONFIGS[normalizedFirst]

    if (sectionConfig) {
      currentSection = sectionConfig.section
      titleFirst = sectionConfig.titleFirst
      continue
    }

    if (second.toLowerCase() === 'song' || isDividerRow(first, second)) {
      currentSection = 'library'
      titleFirst = false
      continue
    }

    const fallbackNote = sixth
    const tuning = third

    const artist = titleFirst ? second : first
    const title = titleFirst ? first : second

    if (!artist && !title) {
      continue
    }

    if (!title) {
      continue
    }

    songs.push(
      new Song(createSongInput(artist || 'Unknown Artist', title, tuning, currentSection, fallbackNote)),
    )
  }

  return songs
}
