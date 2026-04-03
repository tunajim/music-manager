interface Env {
  DB: D1Database
  FRONTEND_ORIGIN: string
  ADMIN_TOKEN: string
}

type ChartLinkRecord = {
  provider: string
  label: string
  url: string
  type: string
  rating?: number
  notes?: string
}

type SongDocument = {
  id: string
  title: string
  artist: string
  genre: string
  tuning?: string
  notes?: string
  tags?: string[]
  rightsStatus?: string
  externalChartLinks?: ChartLinkRecord[]
  createdAt?: string
  updatedAt?: string
}

type PendingAdditionRecord = {
  id: string
  title: string
  artist: string
  status: 'pending'
  createdAt: string
}

type SongRow = {
  id: string
  title: string
  artist: string
  genre: string
  tuning: string | null
  notes: string | null
  tags_json: string | null
  rights_status: string | null
  external_chart_links_json: string | null
  created_at: string
  updated_at: string
}

const json = (body: unknown, init?: ResponseInit): Response =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })

const buildCorsHeaders = (env: Env): HeadersInit => ({
  'Access-Control-Allow-Origin': env.FRONTEND_ORIGIN,
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,X-Admin-Token',
})

const withCors = (response: Response, env: Env): Response => {
  const headers = new Headers(response.headers)

  Object.entries(buildCorsHeaders(env)).forEach(([key, value]) => {
    headers.set(key, value)
  })

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

const parseJsonArray = <T>(value: string | null): T[] => {
  if (!value) {
    return []
  }

  try {
    return JSON.parse(value) as T[]
  } catch {
    return []
  }
}

const mapSongRow = (row: SongRow): SongDocument => ({
  id: row.id,
  title: row.title,
  artist: row.artist,
  genre: row.genre,
  tuning: row.tuning ?? undefined,
  notes: row.notes ?? undefined,
  tags: parseJsonArray<string>(row.tags_json),
  rightsStatus: row.rights_status ?? undefined,
  externalChartLinks: parseJsonArray<ChartLinkRecord>(
    row.external_chart_links_json,
  ),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const requireAdmin = (request: Request, env: Env): Response | null => {
  const token = request.headers.get('X-Admin-Token')

  if (!token || token !== env.ADMIN_TOKEN) {
    return json({ error: 'Unauthorized' }, { status: 401 })
  }

  return null
}

const listSongs = async (env: Env): Promise<Response> => {
  const result = await env.DB.prepare(
    `
      SELECT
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
      FROM songs
      ORDER BY artist ASC, title ASC
      LIMIT 500
    `,
  ).all<SongRow>()

  return json((result.results ?? []).map(mapSongRow))
}

const listPendingAdditions = async (env: Env): Promise<Response> => {
  const result = await env.DB.prepare(
    `
      SELECT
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
      FROM pending_additions
      WHERE status = 'pending'
      ORDER BY created_at DESC
      LIMIT 200
    `,
  ).all<SongRow>()

  return json((result.results ?? []).map(mapSongRow))
}

const createPendingAddition = async (
  request: Request,
  env: Env,
): Promise<Response> => {
  const payload = (await request.json()) as SongDocument
  const timestamp = new Date().toISOString()

  await env.DB.prepare(
    `
      INSERT INTO pending_additions (
        id,
        title,
        artist,
        genre,
        tuning,
        notes,
        tags_json,
        rights_status,
        external_chart_links_json,
        status,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  )
    .bind(
      payload.id,
      payload.title,
      payload.artist,
      payload.genre,
      payload.tuning ?? null,
      payload.notes ?? null,
      JSON.stringify(payload.tags ?? []),
      payload.rightsStatus ?? null,
      JSON.stringify(payload.externalChartLinks ?? []),
      'pending',
      timestamp,
      timestamp,
    )
    .run()

  const response: PendingAdditionRecord = {
    id: payload.id,
    title: payload.title,
    artist: payload.artist,
    status: 'pending',
    createdAt: timestamp,
  }

  return json(response, { status: 201 })
}

const approvePendingAddition = async (
  pendingId: string,
  env: Env,
): Promise<Response> => {
  const pendingResult = await env.DB.prepare(
    `
      SELECT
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
      FROM pending_additions
      WHERE id = ? AND status = 'pending'
      LIMIT 1
    `,
  )
    .bind(pendingId)
    .first<SongRow>()

  if (!pendingResult) {
    return json({ error: 'Pending addition not found' }, { status: 404 })
  }

  const song = mapSongRow(pendingResult)
  const timestamp = new Date().toISOString()

  await env.DB.batch([
    env.DB.prepare(
      `
        INSERT OR REPLACE INTO songs (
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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    ).bind(
      song.id,
      song.title,
      song.artist,
      song.genre,
      song.tuning ?? null,
      song.notes ?? null,
      JSON.stringify(song.tags ?? []),
      song.rightsStatus ?? null,
      JSON.stringify(song.externalChartLinks ?? []),
      song.createdAt ?? timestamp,
      timestamp,
    ),
    env.DB.prepare(
      `
        UPDATE pending_additions
        SET status = 'approved', updated_at = ?
        WHERE id = ?
      `,
    ).bind(timestamp, pendingId),
  ])

  return json({
    id: song.id,
    title: song.title,
    artist: song.artist,
    status: 'approved',
  })
}

const handleRequest = async (request: Request, env: Env): Promise<Response> => {
  const url = new URL(request.url)

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(env),
    })
  }

  if (request.method === 'GET' && url.pathname === '/songs') {
    return listSongs(env)
  }

  if (request.method === 'GET' && url.pathname === '/pending-additions') {
    const authError = requireAdmin(request, env)

    if (authError) {
      return authError
    }

    return listPendingAdditions(env)
  }

  if (request.method === 'POST' && url.pathname === '/pending-additions') {
    const authError = requireAdmin(request, env)

    if (authError) {
      return authError
    }

    return createPendingAddition(request, env)
  }

  if (
    request.method === 'POST' &&
    url.pathname.startsWith('/pending-additions/') &&
    url.pathname.endsWith('/approve')
  ) {
    const parts = url.pathname.split('/')
    const pendingId = parts[2]

    if (!pendingId) {
      return json({ error: 'Missing pending addition id' }, { status: 400 })
    }

    const authError = requireAdmin(request, env)

    if (authError) {
      return authError
    }

    return approvePendingAddition(pendingId, env)
  }

  if (request.method === 'GET' && url.pathname === '/health') {
    return json({ ok: true })
  }

  return json({ error: 'Not found' }, { status: 404 })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return withCors(await handleRequest(request, env), env)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected server error'

      return withCors(json({ error: message }, { status: 500 }), env)
    }
  },
}
