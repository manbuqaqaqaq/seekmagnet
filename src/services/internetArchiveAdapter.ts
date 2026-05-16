import type {
  HealthStatus,
  MediaType,
  Quality,
  RawSourceResult,
  ResourceItem,
  SearchRequest,
  SourceAdapter,
  SourceProfile,
} from '../domain/types'

interface ArchiveSearchDoc {
  identifier: string
  title?: string
  year?: number | string
  downloads?: number
  item_size?: number
  date?: string
  publicdate?: string
  licenseurl?: string
}

interface ArchiveSearchResponse {
  response?: {
    docs?: ArchiveSearchDoc[]
  }
}

interface ArchiveFile {
  name: string
  format?: string
  btih?: string
  old_version?: string
}

interface ArchiveMetadataResponse {
  files?: ArchiveFile[]
  metadata?: {
    title?: string
    year?: number | string
    publicdate?: string
    licenseurl?: string
    language?: string | string[]
  }
}

const ARCHIVE_API = 'https://archive.org'
const DEFAULT_QUERY = 'public domain documentary'
const TRACKERS = ['http://bt1.archive.org:6969/announce', 'http://bt2.archive.org:6969/announce']
const posterTones = ['teal', 'blue', 'gold', 'rose', 'ink'] as const

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .replace(/[._()[\]{}:,/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const fetchJson = async <Result>(url: string, timeoutMs = 9000): Promise<Result> => {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, {
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`Internet Archive request failed: ${response.status}`)
    }

    return (await response.json()) as Result
  } finally {
    window.clearTimeout(timeout)
  }
}

const plainQuery = (query: string) =>
  query
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\b(4k|2160p|1080p|720p|480p)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const buildSearchUrl = (request: SearchRequest) => {
  const terms = plainQuery(request.query) || DEFAULT_QUERY
  const legalScope = '(licenseurl:*publicdomain* OR licenseurl:*creativecommons*)'
  const archiveQuery = `mediatype:movies AND format:"Archive BitTorrent" AND ${legalScope} AND (${terms})`
  const params = new URLSearchParams()

  params.set('q', archiveQuery)
  params.append('fl[]', 'identifier')
  params.append('fl[]', 'title')
  params.append('fl[]', 'year')
  params.append('fl[]', 'downloads')
  params.append('fl[]', 'item_size')
  params.append('fl[]', 'date')
  params.append('fl[]', 'publicdate')
  params.append('fl[]', 'licenseurl')
  params.set('rows', '8')
  params.set('page', '1')
  params.set('output', 'json')
  params.set('sort[]', request.sortMode === 'time' ? 'date desc' : 'downloads desc')

  return `${ARCHIVE_API}/advancedsearch.php?${params.toString()}`
}

const inferQuality = (title: string, sizeBytes: number): Quality => {
  const lower = title.toLowerCase()

  if (/\b(4k|2160p|uhd)\b/.test(lower) || sizeBytes > 12_000_000_000) {
    return '4K'
  }

  if (/\b1080p\b/.test(lower) || sizeBytes > 2_000_000_000) {
    return '1080p'
  }

  if (/\b720p\b/.test(lower) || sizeBytes > 700_000_000) {
    return '720p'
  }

  return '480p'
}

const inferMediaType = (title: string, request: SearchRequest): MediaType => {
  if (request.filters.mediaType !== 'all') {
    return request.filters.mediaType
  }

  const lower = title.toLowerCase()

  if (/documentary|lecture|course/.test(lower)) {
    return 'documentary'
  }

  if (/animation|cartoon|anime/.test(lower)) {
    return 'animation'
  }

  if (/\b(s\d{1,2}|season|episode|ep\d+)\b/.test(lower)) {
    return 'series'
  }

  if (/short/.test(lower)) {
    return 'short'
  }

  return 'movie'
}

const languageLabel = (language?: string | string[]) => {
  if (Array.isArray(language)) {
    return language.join('/')
  }

  return language || 'unknown'
}

const magnetFrom = (btih: string, title: string) => {
  const trackerParams = TRACKERS.map((tracker) => `tr=${encodeURIComponent(tracker)}`).join('&')

  return `magnet:?xt=urn:btih:${btih}&dn=${encodeURIComponent(title)}&${trackerParams}`
}

const getCurrentTorrent = (metadata: ArchiveMetadataResponse, identifier: string) =>
  metadata.files?.find(
    (file) =>
      file.format === 'Archive BitTorrent' &&
      file.btih &&
      file.name === `${identifier}_archive.torrent` &&
      file.old_version !== 'true',
  ) ??
  metadata.files?.find(
    (file) => file.format === 'Archive BitTorrent' && file.btih && file.old_version !== 'true',
  )

export class InternetArchiveAdapter implements SourceAdapter {
  profile: SourceProfile

  constructor(profile: SourceProfile) {
    this.profile = profile
  }

  async healthCheck(): Promise<HealthStatus> {
    const started = performance.now()

    try {
      await fetchJson<ArchiveSearchResponse>(
        `${ARCHIVE_API}/advancedsearch.php?q=mediatype%3Amovies&rows=0&output=json`,
        5000,
      )

      return {
        sourceId: this.profile.id,
        health: 'online',
        latencyMs: Math.round(performance.now() - started),
        successRate: 1,
        checkedAt: new Date().toISOString(),
      }
    } catch {
      return {
        sourceId: this.profile.id,
        health: 'slow',
        latencyMs: Math.round(performance.now() - started),
        successRate: 0.6,
        checkedAt: new Date().toISOString(),
      }
    }
  }

  async search(request: SearchRequest): Promise<RawSourceResult[]> {
    if (!this.profile.enabled) {
      return []
    }

    const search = await fetchJson<ArchiveSearchResponse>(buildSearchUrl(request))
    const docs = search.response?.docs ?? []
    const hydrated = await Promise.all(
      docs.map(async (doc) => {
        try {
          const metadata = await fetchJson<ArchiveMetadataResponse>(
            `${ARCHIVE_API}/metadata/${encodeURIComponent(doc.identifier)}`,
            7000,
          )
          const torrent = getCurrentTorrent(metadata, doc.identifier)

          if (!torrent?.btih) {
            return undefined
          }

          const title = doc.title || metadata.metadata?.title || doc.identifier
          const sizeBytes = Number(doc.item_size ?? 0)
          const quality = inferQuality(title, sizeBytes)
          const type = inferMediaType(title, request)

          if (request.filters.quality !== 'all' && request.filters.quality !== quality) {
            return undefined
          }

          if (request.filters.mediaType !== 'all' && request.filters.mediaType !== type) {
            return undefined
          }

          const downloads = Number(doc.downloads ?? 0)
          const estimatedSeeders = Math.max(1, Math.round(downloads / 120))
          const torrentUrl = `${ARCHIVE_API}/download/${encodeURIComponent(
            doc.identifier,
          )}/${encodeURIComponent(torrent.name)}`

          const result: RawSourceResult = {
            sourceId: this.profile.id,
            rawId: doc.identifier,
            title,
            type,
            year: Number(doc.year || metadata.metadata?.year || 0) || new Date().getFullYear(),
            quality,
            sizeBytes,
            magnetUri: magnetFrom(torrent.btih, title),
            infoHash: torrent.btih.toUpperCase(),
            seeders: estimatedSeeders,
            leechers: 0,
            downloads,
            publishedAt:
              doc.date || doc.publicdate || metadata.metadata?.publicdate || new Date().toISOString(),
            language: languageLabel(metadata.metadata?.language),
            subtitle: 'unknown',
            tags: ['internet-archive', 'archive-bittorrent', 'open-license'],
            externalUrl: `${ARCHIVE_API}/details/${encodeURIComponent(doc.identifier)}`,
            torrentUrl,
            licenseUrl: doc.licenseurl || metadata.metadata?.licenseurl,
            peerStatsEstimated: true,
          }

          return result
        } catch {
          return undefined
        }
      }),
    )

    return hydrated.filter((item): item is RawSourceResult => Boolean(item))
  }

  normalize(raw: RawSourceResult, query: string): ResourceItem {
    const toneIndex = Math.abs(
      [...`${raw.infoHash}${query}`].reduce((sum, char) => sum + char.charCodeAt(0), 0),
    ) % posterTones.length

    return {
      ...raw,
      id: `${raw.infoHash}-${this.profile.id}`,
      normalizedTitle: normalizeText(raw.title),
      sourceName: this.profile.name,
      sourceTrust: this.profile.trustScore,
      relevanceScore: 0,
      hotScore: 0,
      posterTone: posterTones[toneIndex],
      compliance: raw.licenseUrl?.includes('publicdomain') ? 'public-domain' : 'authorized',
    }
  }
}
