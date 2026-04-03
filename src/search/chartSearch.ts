export interface CatalogTrack {
  artistName: string
  trackName: string
  collectionName?: string
  releaseDate?: string
}

export interface ChartSearchResult {
  id: string
  artistName: string
  title: string
  album?: string
  year?: number
  chartProvider: 'ultimate_guitar'
  chartUrl: string
  matchScore: number
  matchLabel: 'exact' | 'strong' | 'possible'
}

interface ITunesTrackResult {
  artistName?: string
  trackName?: string
  collectionName?: string
  releaseDate?: string
  kind?: string
}

interface ITunesSearchResponse {
  results?: ITunesTrackResult[]
}

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const slugify = (value: string): string =>
  normalize(value).replace(/\s+/g, '-')

const buildUltimateGuitarSearchUrl = (artist: string, title: string): string =>
  `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(
    `${artist} ${title}`,
  )}`

const scoreTrackTitle = (query: string, trackTitle: string): number => {
  const normalizedQuery = normalize(query)
  const normalizedTitle = normalize(trackTitle)

  if (!normalizedQuery || !normalizedTitle) {
    return 0
  }

  if (normalizedQuery === normalizedTitle) {
    return 100
  }

  if (normalizedTitle.startsWith(normalizedQuery)) {
    return 92
  }

  if (normalizedTitle.includes(normalizedQuery)) {
    return 84
  }

  const queryTokens = normalizedQuery.split(' ')
  const titleTokens = new Set(normalizedTitle.split(' '))
  const overlap = queryTokens.filter((token) => titleTokens.has(token)).length
  const overlapRatio = overlap / queryTokens.length

  if (overlapRatio >= 0.8) {
    return 74
  }

  if (overlapRatio >= 0.5) {
    return 62
  }

  return 0
}

const getMatchLabel = (score: number): ChartSearchResult['matchLabel'] => {
  if (score >= 95) {
    return 'exact'
  }

  if (score >= 80) {
    return 'strong'
  }

  return 'possible'
}

const compareTracks = (query: string, left: CatalogTrack, right: CatalogTrack): number => {
  const leftScore = scoreTrackTitle(query, left.trackName)
  const rightScore = scoreTrackTitle(query, right.trackName)

  if (rightScore !== leftScore) {
    return rightScore - leftScore
  }

  return left.trackName.length - right.trackName.length
}

export const searchChartCandidates = async (
  query: string,
  signal?: AbortSignal,
): Promise<ChartSearchResult[]> => {
  const trimmedQuery = query.trim()

  if (trimmedQuery.length < 2) {
    return []
  }

  const url = new URL('https://itunes.apple.com/search')
  url.searchParams.set('term', trimmedQuery)
  url.searchParams.set('media', 'music')
  url.searchParams.set('entity', 'song')
  url.searchParams.set('country', 'US')
  url.searchParams.set('limit', '50')

  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(`Search request failed with status ${response.status}`)
  }

  const data = (await response.json()) as ITunesSearchResponse
  const tracks: CatalogTrack[] =
    data.results
      ?.filter(
        (item): item is Required<Pick<ITunesTrackResult, 'artistName' | 'trackName'>> &
          ITunesTrackResult =>
          item.kind === 'song' &&
          Boolean(item.artistName?.trim()) &&
          Boolean(item.trackName?.trim()),
      )
      .map((item) => ({
        artistName: item.artistName!,
        trackName: item.trackName!,
        collectionName: item.collectionName,
        releaseDate: item.releaseDate,
      })) ?? []

  const groupedByArtist = new Map<string, CatalogTrack>()

  for (const track of tracks) {
    const currentBest = groupedByArtist.get(track.artistName)

    if (!currentBest || compareTracks(trimmedQuery, currentBest, track) > 0) {
      groupedByArtist.set(track.artistName, track)
    }
  }

  return Array.from(groupedByArtist.values())
    .map((track) => {
      const matchScore = scoreTrackTitle(trimmedQuery, track.trackName)

      return {
        id: slugify(`${track.artistName}-${track.trackName}`),
        artistName: track.artistName,
        title: track.trackName,
        album: track.collectionName,
        year: track.releaseDate
          ? new Date(track.releaseDate).getFullYear()
          : undefined,
        chartProvider: 'ultimate_guitar' as const,
        chartUrl: buildUltimateGuitarSearchUrl(track.artistName, track.trackName),
        matchScore,
        matchLabel: getMatchLabel(matchScore),
      }
    })
    .filter((result) => result.matchScore >= 62)
    .sort((left, right) => {
      if (right.matchScore !== left.matchScore) {
        return right.matchScore - left.matchScore
      }

      return left.artistName.localeCompare(right.artistName)
    })
    .slice(0, 12)
}
