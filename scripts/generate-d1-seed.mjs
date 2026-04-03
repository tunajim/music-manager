import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')
const csvPath = resolve(rootDir, 'src/music/songs.csv')
const outputPath = resolve(rootDir, 'worker/seed.sql')

const SECTION_CONFIGS = {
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

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const splitCsvLine = (line) => {
  const values = []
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

const normalizeCell = (value) => value?.replace(/^\uFEFF/, '').trim() ?? ''

const isDividerRow = (first, second) =>
  Boolean(first) && first === second && /^[A-Z#]$/.test(first)

const parseSongsCsv = (csvText) => {
  const rows = csvText
    .split(/\r?\n/)
    .map((line) => splitCsvLine(line).map(normalizeCell))

  const songs = []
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

    const artist = titleFirst ? second : first
    const title = titleFirst ? first : second

    if (!title) {
      continue
    }

    songs.push({
      id: slugify(`${artist || 'Unknown Artist'}-${title}`),
      artist: artist || 'Unknown Artist',
      title,
      genre: 'Unknown',
      tuning: third || null,
      notes: sixth || null,
      tags: [currentSection.replaceAll('_', '-')],
      rightsStatus: 'external_link_only',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
  }

  return songs
}

const sqlString = (value) => {
  if (value === null || value === undefined) {
    return 'NULL'
  }

  return `'${String(value).replaceAll("'", "''")}'`
}

const toInsertStatement = (song) => {
  const values = [
    song.id,
    song.title,
    song.artist,
    song.genre,
    song.tuning,
    song.notes,
    JSON.stringify(song.tags),
    song.rightsStatus,
    JSON.stringify([]),
    song.createdAt,
    song.updatedAt,
  ]

  return `INSERT OR REPLACE INTO songs (
  id,
  title,
  artist,
  genre,
  tuning,
  notes,
  tags_json,
  rights_status,
  external_chart_links_json,
  created_at,
  updated_at
) VALUES (
  ${values.map(sqlString).join(',\n  ')}
);`
}

const main = async () => {
  const csvText = await readFile(csvPath, 'utf8')
  const songs = parseSongsCsv(csvText)
  const sql = [
    '-- Generated from src/music/songs.csv',
    'DELETE FROM songs;',
    ...songs.map(toInsertStatement),
    '',
  ].join('\n\n')

  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, sql, 'utf8')

  console.log(`Generated ${songs.length} song inserts at ${outputPath}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
