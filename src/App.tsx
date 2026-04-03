import {
  startTransition,
  useDeferredValue,
  useEffect,
  useState,
} from 'react'
import './App.css'
import { Song } from './models/Song'
import { exportSongsToCsv } from './music/exportSongsCsv'
import { songLibrary } from './music/songLibrary'
import {
  searchChartCandidates,
  type ChartSearchResult,
} from './search/chartSearch'

function App() {
  const sampleSong = songLibrary[0]
  const songFields = sampleSong?.toPlainObject()
  const librarySongs = songLibrary.filter((song) => song.tags.includes('library'))
  const medleys = songLibrary.filter((song) => song.tags.includes('medleys'))
  const songsToAdd = songLibrary.filter((song) =>
    song.tags.includes('songs-to-add'),
  )
  const partyIdeas = songLibrary.filter((song) =>
    song.tags.includes('party-ideas'),
  )
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [searchResults, setSearchResults] = useState<ChartSearchResult[]>([])
  const [searchState, setSearchState] = useState<
    'idle' | 'searching' | 'ready' | 'error'
  >('idle')
  const [searchError, setSearchError] = useState('')
  const [pendingSongs, setPendingSongs] = useState<Song[]>([])

  useEffect(() => {
    const trimmedQuery = deferredQuery.trim()

    if (trimmedQuery.length < 2) {
      setSearchResults([])
      setSearchState('idle')
      setSearchError('')
      return
    }

    const controller = new AbortController()
    setSearchState('searching')
    setSearchError('')

    searchChartCandidates(trimmedQuery, controller.signal)
      .then((results) => {
        startTransition(() => {
          setSearchResults(results)
          setSearchState('ready')
        })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }

        setSearchResults([])
        setSearchState('error')
        setSearchError(
          error instanceof Error ? error.message : 'Unable to search songs.',
        )
      })

    return () => controller.abort()
  }, [deferredQuery])

  const knownSongIds = new Set(
    [...songLibrary, ...pendingSongs].map((song) => `${song.artist}:::${song.title}`),
  )

  const handleAddSong = (result: ChartSearchResult) => {
    const songKey = `${result.artistName}:::${result.title}`

    if (knownSongIds.has(songKey)) {
      return
    }

    const song = new Song({
      id: result.id,
      artist: result.artistName,
      title: result.title,
      genre: 'Unknown',
      tags: ['songs-to-add', 'search-import'],
      status: 'learning',
      rightsStatus: 'external_link_only',
      externalChartLinks: [
        {
          provider: result.chartProvider,
          label: `Best chart lookup for ${result.title}`,
          url: result.chartUrl,
          type: 'chords',
          rating: Number((result.matchScore / 20).toFixed(1)),
          notes: `Match confidence: ${result.matchLabel}`,
        },
      ],
      notes: `Added from search. Match confidence: ${result.matchLabel}.`,
      year: result.year,
      album: result.album,
    })

    setPendingSongs((current) => [...current, song])
  }

  const handleExportPendingSongs = () => {
    if (!pendingSongs.length) {
      return
    }

    const csv = exportSongsToCsv(pendingSongs)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'songs-to-add.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <section className="intro">
        <p className="eyebrow">Music Manager</p>
        <h1>Imported song library</h1>
        <p className="lede">
          Your CSV is now being parsed into `Song` objects. This gives us a real
          dataset to build filtering, search, and chart-link workflows on top of.
        </p>
      </section>

      <section className="summary-card">
        <div>
          <p className="label">Library snapshot</p>
          <h2>{songLibrary.length} songs imported</h2>
        </div>
        <div className="summary-grid">
          <div>
            <p className="label">Main library</p>
            <p>{librarySongs.length}</p>
          </div>
          <div>
            <p className="label">Medleys</p>
            <p>{medleys.length}</p>
          </div>
          <div>
            <p className="label">Songs to add</p>
            <p>{songsToAdd.length}</p>
          </div>
          <div>
            <p className="label">Party ideas</p>
            <p>{partyIdeas.length}</p>
          </div>
          <div>
            <p className="label">Rights</p>
            <p>external_link_only</p>
          </div>
        </div>
      </section>

      <section className="metadata-card">
        <div className="section-header">
          <h3>Find a song to add</h3>
          <p>
            Search by song title. Results are grouped by artist so the same song
            title can appear under multiple artists. The chart link currently
            points to the best Ultimate Guitar lookup for that artist/title pair.
          </p>
        </div>

        <label className="search-field">
          <span className="label">Song title search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Start typing a song title..."
          />
        </label>

        <div className="search-status" aria-live="polite">
          {searchState === 'idle' ? 'Type at least 2 characters to search.' : null}
          {searchState === 'searching' ? 'Searching song catalog...' : null}
          {searchState === 'error' ? `Search failed: ${searchError}` : null}
          {searchState === 'ready' && !searchResults.length
            ? 'No strong song matches found.'
            : null}
          {searchState === 'ready' && searchResults.length
            ? `${searchResults.length} artist matches found.`
            : null}
        </div>

        <div className="search-results">
          {searchResults.map((result) => {
            const songKey = `${result.artistName}:::${result.title}`
            const alreadyAdded = knownSongIds.has(songKey)

            return (
              <article key={result.id} className="result-card">
                <div className="result-copy">
                  <p className="label">
                    {result.matchLabel} match • score {result.matchScore}
                  </p>
                  <h3>
                    {result.title} <span>by {result.artistName}</span>
                  </h3>
                  <p>
                    {result.album ? `${result.album}` : 'Album unavailable'}
                    {result.year ? ` • ${result.year}` : ''}
                  </p>
                </div>
                <div className="result-actions">
                  <a
                    className="secondary-button"
                    href={result.chartUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open chart search
                  </a>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => handleAddSong(result)}
                    disabled={alreadyAdded}
                  >
                    {alreadyAdded ? 'Already added' : 'Add song'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="metadata-card">
        <div className="section-header section-header-inline">
          <div>
            <h3>Pending additions</h3>
            <p>
              These entries are ready to export as CSV rows. The browser cannot
              directly rewrite `songs.csv`.
            </p>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={handleExportPendingSongs}
            disabled={!pendingSongs.length}
          >
            Export additions CSV
          </button>
        </div>

        <div className="link-list">
          {pendingSongs.length ? (
            pendingSongs.map((song) => (
              <article key={song.id} className="link-card">
                <p className="label">{song.tags.join(' • ')}</p>
                <h3>
                  {song.title} <span>by {song.artist}</span>
                </h3>
                <p>{song.notes}</p>
              </article>
            ))
          ) : (
            <p>No songs queued yet.</p>
          )}
        </div>
      </section>

      <section className="metadata-card">
        <div className="section-header">
          <h3>Sample imported songs</h3>
          <p>The parser is preserving tuning and grouping information as tags.</p>
        </div>

        <div className="link-list">
          {songLibrary.slice(0, 6).map((song) => (
            <article key={song.id} className="link-card">
              <p className="label">{song.tags.join(' • ')}</p>
              <h3>
                {song.title} <span>by {song.artist}</span>
              </h3>
              <p>
                Tuning: {song.tuning ?? 'Unknown'}
                {song.notes ? ` • Note: ${song.notes}` : ''}
              </p>
            </article>
          ))}
        </div>
      </section>

      {songFields ? (
        <section className="metadata-card">
          <div className="section-header">
            <h3>Parsed song shape</h3>
            <p>This is the current object shape after importing the CSV.</p>
          </div>

          <dl className="metadata-grid">
            {Object.entries(songFields).map(([field, value]) => (
              <div key={field} className="metadata-item">
                <dt>{field}</dt>
                <dd>
                  {Array.isArray(value)
                    ? value.join(', ') || 'None'
                    : value?.toString() || 'Not set'}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </main>
  )
}

export default App
