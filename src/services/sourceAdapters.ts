import { sourceCatalog } from '../data/mockSources'
import type {
  HealthStatus,
  RawSourceResult,
  ResourceItem,
  SearchRequest,
  SourceAdapter,
  SourceProfile,
} from '../domain/types'
import { InternetArchiveAdapter } from './internetArchiveAdapter'

const posterTones: ResourceItem['posterTone'][] = ['teal', 'blue', 'gold', 'rose', 'ink']

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .replace(/[._()[\]{}:,/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const includesQuery = (item: RawSourceResult, query: string) => {
  const normalizedQuery = normalizeText(query)

  if (!normalizedQuery) {
    return true
  }

  const haystack = normalizeText(
    `${item.title} ${item.year} ${item.quality} ${item.language} ${item.subtitle} ${item.tags.join(' ')}`,
  )

  return normalizedQuery
    .split(' ')
    .filter(Boolean)
    .every((term) => haystack.includes(term) || item.title.includes(term))
}

const complianceFor = (raw: RawSourceResult): ResourceItem['compliance'] => {
  if (raw.tags.includes('public-domain') || raw.licenseUrl?.includes('publicdomain')) {
    return 'public-domain'
  }

  if (raw.tags.includes('creator') || raw.tags.includes('creator-submitted')) {
    return 'creator-submitted'
  }

  return 'authorized'
}

export class MockSourceAdapter implements SourceAdapter {
  profile: SourceProfile

  constructor(profile: SourceProfile) {
    this.profile = profile
  }

  async healthCheck(): Promise<HealthStatus> {
    await sleep(Math.min(this.profile.latencyMs / 5, 260))

    return {
      sourceId: this.profile.id,
      health: this.profile.health,
      latencyMs: this.profile.latencyMs,
      successRate: this.profile.successRate,
      checkedAt: new Date().toISOString(),
    }
  }

  async search(request: SearchRequest): Promise<RawSourceResult[]> {
    const penalty = this.profile.health === 'slow' ? 220 : 0
    const latency = Math.min(this.profile.latencyMs / 3 + penalty, 900)

    await sleep(latency)

    if (!this.profile.enabled || this.profile.health === 'offline') {
      return []
    }

    return (sourceCatalog[this.profile.id] ?? []).filter((item) => {
      if (!includesQuery(item, request.query)) {
        return false
      }

      if (request.filters.mediaType !== 'all' && item.type !== request.filters.mediaType) {
        return false
      }

      if (request.filters.quality !== 'all' && item.quality !== request.filters.quality) {
        return false
      }

      return true
    })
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
      compliance: complianceFor(raw),
    }
  }
}

export const createAdapters = (profiles: SourceProfile[]) =>
  profiles.map((profile) =>
    profile.id === 'internet-archive'
      ? new InternetArchiveAdapter(profile)
      : new MockSourceAdapter(profile),
  )

export const normalizeForSearch = normalizeText
