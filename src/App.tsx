import {
  startTransition,
  useDeferredValue,
  useEffect,
  useState,
  useTransition,
} from 'react'
import {
  approvePendingAddition,
  createPendingAddition,
  fetchPendingAdditions,
  fetchSongs,
  getStoredAdminToken,
  isApiConfigured,
  setStoredAdminToken,
} from './api/musicManagerApi'
import './App.css'
import { Song } from './models/Song'
import { exportSongsToCsv } from './music/exportSongsCsv'
import { songLibrary } from './music/songLibrary'
import {
  searchChartCandidates,
  type ChartSearchResult,
} from './search/chartSearch'

type LibrarySource = 'csv' | 'api'
type LibrarySectionFilter =
  | 'all'
  | 'library'
  | 'medleys'
  | 'songs-to-add'
  | 'party-ideas'
type SongSort = 'artist-asc' | 'title-asc' | 'recent'

function App() {
  const [librarySongsState, setLibrarySongsState] = useState(songLibrary)
  const [librarySource, setLibrarySource] = useState<LibrarySource>('csv')
  const [backendMessage, setBackendMessage] = useState(
    isApiConfigured()
      ? 'Connecting to backend...'
      : 'Running in CSV mode. Backend is not configured.',
  )
  const [isSavingSong, startSaveTransition] = useTransition()
  const [addMessage, setAddMessage] = useState('')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [searchResults, setSearchResults] = useState<ChartSearchResult[]>([])
  const [searchState, setSearchState] = useState<
    'idle' | 'searching' | 'ready' | 'error'
  >('idle')
  const [searchError, setSearchError] = useState('')
  const [libraryQuery, setLibraryQuery] = useState('')
  const deferredLibraryQuery = useDeferredValue(libraryQuery)
  const [sectionFilter, setSectionFilter] =
    useState<LibrarySectionFilter>('library')
  const [artistFilter, setArtistFilter] = useState('all')
  const [tuningFilter, setTuningFilter] = useState('all')
  const [sortBy, setSortBy] = useState<SongSort>('artist-asc')
  const [pendingSongs, setPendingSongs] = useState<Song[]>([])
  const [serverPendingSongs, setServerPendingSongs] = useState<Song[]>([])
  const [reviewMessage, setReviewMessage] = useState('')
  const [adminTokenInput, setAdminTokenInput] = useState(getStoredAdminToken())
  const [authMessage, setAuthMessage] = useState(
    getStoredAdminToken()
      ? 'Admin access code saved in this browser.'
      : 'Admin actions are locked until you enter the access code.',
  )
  const sampleSong = librarySongsState[0]
  const songFields = sampleSong?.toPlainObject()
  const librarySongs = librarySongsState.filter((song) =>
    song.tags.includes('library'),
  )
  const medleys = librarySongsState.filter((song) => song.tags.includes('medleys'))
  const songsToAdd = librarySongsState.filter((song) =>
    song.tags.includes('songs-to-add'),
  )
  const partyIdeas = librarySongsState.filter((song) =>
    song.tags.includes('party-ideas'),
  )
  const artistOptions = Array.from(
    new Set(librarySongsState.map((song) => song.artist).filter(Boolean)),
  ).sort((left, right) => left.localeCompare(right))
  const tuningOptions = Array.from(
    new Set(librarySongsState.map((song) => song.tuning).filter(Boolean)),
  )
    .filter((value): value is string => Boolean(value))
    .sort((left, right) => left.localeCompare(right))
  const filteredLibrarySongs = librarySongsState
    .filter((song) => {
      if (sectionFilter !== 'all' && !song.tags.includes(sectionFilter)) {
        return false
      }

      if (artistFilter !== 'all' && song.artist !== artistFilter) {
        return false
      }

      if (tuningFilter !== 'all' && song.tuning !== tuningFilter) {
        return false
      }

      return song.matchesQuery(deferredLibraryQuery)
    })
    .sort((left, right) => {
      if (sortBy === 'title-asc') {
        return left.title.localeCompare(right.title)
      }

      if (sortBy === 'recent') {
        return (right.year ?? 0) - (left.year ?? 0)
      }

      const artistCompare = left.artist.localeCompare(right.artist)

      if (artistCompare !== 0) {
        return artistCompare
      }

      return left.title.localeCompare(right.title)
    })

  useEffect(() => {
    if (!isApiConfigured()) {
      return
    }

    let isMounted = true

    fetchSongs()
      .then((songs) => {
        if (!isMounted) {
          return
        }

        const hydratedSongs = songs.map((song) => new Song(song))
        setLibrarySongsState(hydratedSongs)
        setLibrarySource('api')
        setBackendMessage(
          `Connected to backend. ${hydratedSongs.length} songs loaded from D1.`,
        )
      })
      .catch((error: unknown) => {
        if (!isMounted) {
          return
        }

        setLibrarySongsState(songLibrary)
        setLibrarySource('csv')
        setBackendMessage(
          error instanceof Error
            ? `Backend unavailable. Using CSV fallback. ${error.message}`
            : 'Backend unavailable. Using CSV fallback.',
        )
      })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    if (!isApiConfigured()) {
      return
    }

    let isMounted = true

    fetchPendingAdditions()
      .then((songs) => {
        if (!isMounted) {
          return
        }

        setServerPendingSongs(songs.map((song) => new Song(song)))
      })
      .catch((error: unknown) => {
        if (!isMounted) {
          return
        }

        const message =
          error instanceof Error
            ? `Could not load pending additions. ${error.message}`
            : 'Could not load pending additions.'

        setReviewMessage(message)
      })

    return () => {
      isMounted = false
    }
  }, [])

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
    [...librarySongsState, ...pendingSongs].map(
      (song) => `${song.artist}:::${song.title}`,
    ),
  )

  const buildSongFromSearchResult = (result: ChartSearchResult): Song =>
    new Song({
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

  const handleAddSong = (result: ChartSearchResult) => {
    const songKey = `${result.artistName}:::${result.title}`

    if (knownSongIds.has(songKey)) {
      return
    }

    const song = buildSongFromSearchResult(result)

    if (!isApiConfigured()) {
      setPendingSongs((current) => [...current, song])
      setAddMessage('Song queued locally. Export CSV to save it.')
      return
    }

    if (!getStoredAdminToken()) {
      setAddMessage('Enter the admin access code before saving songs to the backend.')
      return
    }

    startSaveTransition(() => {
      createPendingAddition(song.toPlainObject())
        .then(() => {
          setPendingSongs((current) => [...current, song])
          setServerPendingSongs((current) => [song, ...current])
          setAddMessage('Song saved to backend pending additions.')
        })
        .catch((error: unknown) => {
          setPendingSongs((current) => [...current, song])
          setAddMessage(
            error instanceof Error
              ? `Backend save failed. Song kept locally for export. ${error.message}`
              : 'Backend save failed. Song kept locally for export.',
          )
        })
    })
  }

  const refreshLibraryFromApi = () => {
    if (!isApiConfigured()) {
      return
    }

    fetchSongs()
      .then((songs) => {
        const hydratedSongs = songs.map((song) => new Song(song))
        setLibrarySongsState(hydratedSongs)
        setLibrarySource('api')
      })
      .catch(() => {
        // Leave current state in place if refresh fails after approval.
      })
  }

  const handleApprovePendingSong = (songId: string) => {
    if (!isApiConfigured()) {
      return
    }

    if (!getStoredAdminToken()) {
      setReviewMessage('Enter the admin access code before approving songs.')
      return
    }

    startSaveTransition(() => {
      approvePendingAddition(songId)
        .then(() => {
          setServerPendingSongs((current) =>
            current.filter((song) => song.id !== songId),
          )
          setPendingSongs((current) => current.filter((song) => song.id !== songId))
          setReviewMessage('Pending song approved and moved into the library.')
          refreshLibraryFromApi()
        })
        .catch((error: unknown) => {
          setReviewMessage(
            error instanceof Error
              ? `Approval failed. ${error.message}`
              : 'Approval failed.',
          )
        })
    })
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

  const handleSaveAdminToken = () => {
    setStoredAdminToken(adminTokenInput)
    setAuthMessage(
      adminTokenInput.trim()
        ? 'Admin access code saved in this browser.'
        : 'Admin access code cleared.',
    )

    if (isApiConfigured() && adminTokenInput.trim()) {
      fetchPendingAdditions()
        .then((songs) => {
          setServerPendingSongs(songs.map((song) => new Song(song)))
          setReviewMessage('')
        })
        .catch((error: unknown) => {
          setReviewMessage(
            error instanceof Error
              ? `Could not load pending additions. ${error.message}`
              : 'Could not load pending additions.',
          )
        })
    }
  }

  const handleClearAdminToken = () => {
    setAdminTokenInput('')
    setStoredAdminToken('')
    setAuthMessage('Admin access code cleared.')
    setServerPendingSongs([])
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
          <h2>{librarySongsState.length} songs loaded</h2>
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
          <div>
            <p className="label">Source</p>
            <p>{librarySource}</p>
          </div>
        </div>
        <p className="status-banner">{backendMessage}</p>
      </section>

      <section className="metadata-card">
        <div className="section-header section-header-inline">
          <div>
            <h3>Band Access</h3>
            <p>
              Enter the shared admin access code to save songs to the backend and
              approve pending additions.
            </p>
          </div>
        </div>

        <div className="auth-row">
          <label className="search-field auth-field">
            <span className="label">Admin access code</span>
            <input
              type="password"
              value={adminTokenInput}
              onChange={(event) => setAdminTokenInput(event.target.value)}
              placeholder="Enter shared band code"
            />
          </label>
          <div className="result-actions">
            <button
              type="button"
              className="primary-button"
              onClick={handleSaveAdminToken}
            >
              Save code
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={handleClearAdminToken}
            >
              Clear
            </button>
          </div>
        </div>

        <p className="status-banner">{authMessage}</p>
      </section>

      <section className="metadata-card">
        <div className="section-header">
          <h3>Browse song library</h3>
          <p>
            Filter by section, artist, tuning, or search across song and artist
            names.
          </p>
        </div>

        <div className="library-controls">
          <label className="search-field">
            <span className="label">Search library</span>
            <input
              type="search"
              value={libraryQuery}
              onChange={(event) => setLibraryQuery(event.target.value)}
              placeholder="Search title, artist, notes, or tags..."
            />
          </label>

          <label className="filter-field">
            <span className="label">Section</span>
            <select
              value={sectionFilter}
              onChange={(event) =>
                setSectionFilter(event.target.value as LibrarySectionFilter)
              }
            >
              <option value="all">All sections</option>
              <option value="library">Main library</option>
              <option value="medleys">Medleys</option>
              <option value="songs-to-add">Songs to add</option>
              <option value="party-ideas">Party ideas</option>
            </select>
          </label>

          <label className="filter-field">
            <span className="label">Artist</span>
            <select
              value={artistFilter}
              onChange={(event) => setArtistFilter(event.target.value)}
            >
              <option value="all">All artists</option>
              {artistOptions.map((artist) => (
                <option key={artist} value={artist}>
                  {artist}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span className="label">Tuning</span>
            <select
              value={tuningFilter}
              onChange={(event) => setTuningFilter(event.target.value)}
            >
              <option value="all">All tunings</option>
              {tuningOptions.map((tuning) => (
                <option key={tuning} value={tuning}>
                  {tuning}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span className="label">Sort</span>
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SongSort)}
            >
              <option value="artist-asc">Artist A-Z</option>
              <option value="title-asc">Title A-Z</option>
              <option value="recent">Newest year</option>
            </select>
          </label>
        </div>

        <p className="status-banner">
          Showing {filteredLibrarySongs.length} of {librarySongsState.length} songs.
        </p>

        <div className="library-grid">
          {filteredLibrarySongs.slice(0, 60).map((song) => (
            <article key={song.id} className="library-card">
              <p className="label">{song.tags.join(' • ') || 'untagged'}</p>
              <h3>
                {song.title} <span>by {song.artist}</span>
              </h3>
              <p>
                {song.tuning ?? 'Unknown tuning'}
                {song.genre ? ` • ${song.genre}` : ''}
                {song.year ? ` • ${song.year}` : ''}
              </p>
              {song.externalChartLinks[0] ? (
                <a
                  className="secondary-button inline-button"
                  href={song.externalChartLinks[0].url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open chart link
                </a>
              ) : null}
            </article>
          ))}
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
          {isSavingSong ? 'Saving selected song...' : null}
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
        {addMessage ? <p className="status-banner">{addMessage}</p> : null}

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
                    disabled={alreadyAdded || isSavingSong}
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
                <p>
                  {song.notes}
                  {song.externalChartLinks[0]
                    ? ` • ${song.externalChartLinks[0].url}`
                    : ''}
                </p>
              </article>
            ))
          ) : (
            <p>No songs queued yet.</p>
          )}
        </div>
      </section>

      <section className="metadata-card">
        <div className="section-header section-header-inline">
          <div>
            <h3>Review pending additions</h3>
            <p>
              Approve queued songs into the main library. This only appears when
              the backend is configured.
            </p>
          </div>
        </div>

        {reviewMessage ? <p className="status-banner">{reviewMessage}</p> : null}

        <div className="link-list">
          {isApiConfigured() ? (
            serverPendingSongs.length ? (
              serverPendingSongs.map((song) => (
                <article key={song.id} className="result-card">
                  <div className="result-copy">
                    <p className="label">{song.tags.join(' • ')}</p>
                    <h3>
                      {song.title} <span>by {song.artist}</span>
                    </h3>
                    <p>
                      {song.notes ?? 'No notes'}
                      {song.externalChartLinks[0]
                        ? ` • ${song.externalChartLinks[0].url}`
                        : ''}
                    </p>
                  </div>
                  <div className="result-actions">
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => handleApprovePendingSong(song.id)}
                      disabled={isSavingSong}
                    >
                      Approve song
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <p>No backend pending additions right now.</p>
            )
          ) : (
            <p>Backend review is unavailable until `VITE_API_BASE_URL` is set.</p>
          )}
        </div>
      </section>

      <section className="metadata-card">
        <div className="section-header">
          <h3>Sample imported songs</h3>
          <p>The parser is preserving tuning and grouping information as tags.</p>
        </div>

        <div className="link-list">
          {librarySongsState.slice(0, 6).map((song) => (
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
