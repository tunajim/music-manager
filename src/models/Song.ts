export type SongStatus = 'active' | 'learning' | 'retired'
export type SongRightsStatus =
  | 'original'
  | 'public_domain'
  | 'licensed_chart'
  | 'external_link_only'

export type ChartLinkProvider =
  | 'ultimate_guitar'
  | 'songsterr'
  | 'youtube'
  | 'spotify'
  | 'other'

export type ChartLinkType =
  | 'chords'
  | 'tab'
  | 'lead_sheet'
  | 'lyrics'
  | 'reference_audio'

export interface ExternalChartLinkInput {
  provider: ChartLinkProvider
  label: string
  url: string
  type: ChartLinkType
  rating?: number
  notes?: string
}

export interface SongInput {
  id: string
  title: string
  artist: string
  genre: string
  subgenre?: string
  album?: string
  year?: number
  durationSeconds?: number
  key?: string
  tempoBpm?: number
  timeSignature?: string
  tuning?: string
  capo?: number
  leadVocalist?: string
  harmonyVocalists?: string[]
  instruments?: string[]
  tags?: string[]
  notes?: string
  lyricsUrl?: string
  chartUrl?: string
  audioReferenceUrl?: string
  externalChartLinks?: ExternalChartLinkInput[]
  isCover?: boolean
  language?: string
  status?: SongStatus
  rightsStatus?: SongRightsStatus
}

export class ExternalChartLink {
  readonly provider: ChartLinkProvider
  readonly label: string
  readonly url: string
  readonly type: ChartLinkType
  readonly rating?: number
  readonly notes?: string

  constructor(input: ExternalChartLinkInput) {
    this.provider = input.provider
    this.label = input.label.trim()
    this.url = input.url.trim()
    this.type = input.type
    this.rating = input.rating
    this.notes = input.notes?.trim()
  }
}

const normalizeList = (values: string[] | undefined): string[] =>
  values
    ?.map((value) => value.trim())
    .filter(Boolean)
    .filter((value, index, list) => list.indexOf(value) === index) ?? []

export class Song {
  readonly id: string
  readonly title: string
  readonly artist: string
  readonly genre: string
  readonly subgenre?: string
  readonly album?: string
  readonly year?: number
  readonly durationSeconds?: number
  readonly key?: string
  readonly tempoBpm?: number
  readonly timeSignature?: string
  readonly tuning?: string
  readonly capo?: number
  readonly leadVocalist?: string
  readonly harmonyVocalists: string[]
  readonly instruments: string[]
  readonly tags: string[]
  readonly notes?: string
  readonly lyricsUrl?: string
  readonly chartUrl?: string
  readonly audioReferenceUrl?: string
  readonly externalChartLinks: ExternalChartLink[]
  readonly isCover: boolean
  readonly language?: string
  readonly status: SongStatus
  readonly rightsStatus: SongRightsStatus

  constructor(input: SongInput) {
    this.id = input.id.trim()
    this.title = input.title.trim()
    this.artist = input.artist.trim()
    this.genre = input.genre.trim()
    this.subgenre = input.subgenre?.trim()
    this.album = input.album?.trim()
    this.year = input.year
    this.durationSeconds = input.durationSeconds
    this.key = input.key?.trim()
    this.tempoBpm = input.tempoBpm
    this.timeSignature = input.timeSignature?.trim()
    this.tuning = input.tuning?.trim()
    this.capo = input.capo
    this.leadVocalist = input.leadVocalist?.trim()
    this.harmonyVocalists = normalizeList(input.harmonyVocalists)
    this.instruments = normalizeList(input.instruments)
    this.tags = normalizeList(input.tags)
    this.notes = input.notes?.trim()
    this.lyricsUrl = input.lyricsUrl?.trim()
    this.chartUrl = input.chartUrl?.trim()
    this.audioReferenceUrl = input.audioReferenceUrl?.trim()
    this.externalChartLinks =
      input.externalChartLinks?.map((link) => new ExternalChartLink(link)) ?? []
    this.isCover = input.isCover ?? true
    this.language = input.language?.trim()
    this.status = input.status ?? 'active'
    this.rightsStatus = input.rightsStatus ?? 'external_link_only'
  }

  get durationLabel(): string {
    if (!this.durationSeconds) {
      return 'Unknown'
    }

    const minutes = Math.floor(this.durationSeconds / 60)
    const seconds = this.durationSeconds % 60

    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  get searchableText(): string {
    return [
      this.title,
      this.artist,
      this.genre,
      this.subgenre,
      this.album,
      this.key,
      this.leadVocalist,
      this.language,
      ...this.harmonyVocalists,
      ...this.instruments,
      ...this.tags,
      ...this.externalChartLinks.map((link) => link.label),
      this.notes,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }

  matchesQuery(query: string): boolean {
    const normalizedQuery = query.trim().toLowerCase()

    if (!normalizedQuery) {
      return true
    }

    return this.searchableText.includes(normalizedQuery)
  }

  toPlainObject(): SongInput {
    return {
      id: this.id,
      title: this.title,
      artist: this.artist,
      genre: this.genre,
      subgenre: this.subgenre,
      album: this.album,
      year: this.year,
      durationSeconds: this.durationSeconds,
      key: this.key,
      tempoBpm: this.tempoBpm,
      timeSignature: this.timeSignature,
      tuning: this.tuning,
      capo: this.capo,
      leadVocalist: this.leadVocalist,
      harmonyVocalists: this.harmonyVocalists,
      instruments: this.instruments,
      tags: this.tags,
      notes: this.notes,
      lyricsUrl: this.lyricsUrl,
      chartUrl: this.chartUrl,
      audioReferenceUrl: this.audioReferenceUrl,
      externalChartLinks: this.externalChartLinks.map((link) => ({
        provider: link.provider,
        label: link.label,
        url: link.url,
        type: link.type,
        rating: link.rating,
        notes: link.notes,
      })),
      isCover: this.isCover,
      language: this.language,
      status: this.status,
      rightsStatus: this.rightsStatus,
    }
  }
}
