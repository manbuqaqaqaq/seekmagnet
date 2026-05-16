import { createAdapters, normalizeForSearch } from './sourceAdapters'
import type {
  NetworkMode,
  ResourceItem,
  SearchRequest,
  SearchResponse,
  SizeRange,
  SourceProfile,
} from '../domain/types'

const sizeRangeBounds: Record<SizeRange, [number, number]> = {
  all: [0, Number.POSITIVE_INFINITY],
  compact: [0, 1_000_000_000],
  standard: [1_000_000_000, 5_000_000_000],
  large: [5_000_000_000, 20_000_000_000],
  archive: [20_000_000_000, Number.POSITIVE_INFINITY],
}

const modeLabel: Record<NetworkMode, (source: SourceProfile) => boolean> = {
  auto: (source) => source.supportedModes.includes('auto'),
  domestic: (source) => source.supportedModes.includes('domestic'),
  global: (source) => source.supportedModes.includes('global'),
  stable: (source) => source.supportedModes.includes('stable') && source.healthScore >= 85,
}

const scoreRelevance = (item: ResourceItem, query: string) => {
  const normalizedQuery = normalizeForSearch(query)

  if (!normalizedQuery) {
    return 58 + item.sourceTrust * 16 + item.seeders / 120
  }

  const terms = normalizedQuery.split(' ').filter(Boolean)
  const title = item.normalizedTitle
  const tagText = item.tags.join(' ').toLowerCase()
  const matchedTitleTerms = terms.filter((term) => title.includes(term)).length
  const matchedTagTerms = terms.filter((term) => tagText.includes(term)).length
  const exactBonus = title.includes(normalizedQuery) ? 28 : 0
  const yearBonus = terms.includes(String(item.year)) ? 10 : 0
  const qualityBonus = terms.includes(item.quality.toLowerCase()) ? 8 : 0
  const sourceBonus = item.sourceTrust * 12

  return Math.min(
    100,
    32 +
      exactBonus +
      matchedTitleTerms * 14 +
      matchedTagTerms * 6 +
      yearBonus +
      qualityBonus +
      sourceBonus,
  )
}

const scoreHot = (item: ResourceItem) => {
  const seedScore = Math.log10(item.seeders + 1) * 22
  const downloadScore = Math.log10(item.downloads + 1) * 13
  const peerBalance = Math.max(0, 10 - item.leechers / Math.max(item.seeders, 1))
  const freshnessDays =
    (Date.now() - new Date(item.publishedAt).getTime()) / (1000 * 60 * 60 * 24)
  const freshnessScore = Math.max(0, 18 - freshnessDays * 1.4)

  return Math.min(100, seedScore + downloadScore + peerBalance + freshnessScore)
}

const filterBySize = (item: ResourceItem, range: SizeRange) => {
  const [min, max] = sizeRangeBounds[range]
  return item.sizeBytes >= min && item.sizeBytes < max
}

const dedupeResults = (items: ResourceItem[]) => {
  const merged = new Map<string, ResourceItem>()
  let duplicateCount = 0

  for (const item of items) {
    const current = merged.get(item.infoHash)

    if (!current) {
      merged.set(item.infoHash, item)
      continue
    }

    duplicateCount += 1

    const better =
      item.seeders + item.downloads / 100 + item.sourceTrust * 40 >
      current.seeders + current.downloads / 100 + current.sourceTrust * 40

    if (better) {
      merged.set(item.infoHash, {
        ...item,
        tags: Array.from(new Set([...current.tags, ...item.tags])),
      })
    } else {
      merged.set(item.infoHash, {
        ...current,
        seeders: Math.max(current.seeders, item.seeders),
        downloads: Math.max(current.downloads, item.downloads),
        tags: Array.from(new Set([...current.tags, ...item.tags])),
      })
    }
  }

  return { results: Array.from(merged.values()), duplicateCount }
}

export const aggregateSearch = async (
  request: SearchRequest,
  profiles: SourceProfile[],
): Promise<SearchResponse> => {
  const started = performance.now()
  const availableSources = profiles
    .filter((source) => source.enabled)
    .filter((source) => source.health !== 'offline')
    .filter(modeLabel[request.networkMode])
    .sort((a, b) => b.priority * b.trustScore - a.priority * a.trustScore)

  const skippedSources = profiles.filter((source) => !availableSources.includes(source))
  const adapters = createAdapters(availableSources)
  const rawResults = await Promise.all(
    adapters.map(async (adapter) => {
      try {
        const rows = await adapter.search(request)
        return rows.map((row) => adapter.normalize(row, request.query))
      } catch {
        return []
      }
    }),
  )

  const scored = rawResults
    .flat()
    .filter((item) => filterBySize(item, request.filters.sizeRange))
    .map((item) => ({
      ...item,
      relevanceScore: scoreRelevance(item, request.query),
      hotScore: scoreHot(item),
    }))

  const deduped = dedupeResults(scored)
  const sorted = deduped.results.sort((a, b) => {
    if (request.sortMode === 'hot') {
      return b.hotScore - a.hotScore
    }

    if (request.sortMode === 'size') {
      return b.sizeBytes - a.sizeBytes
    }

    if (request.sortMode === 'time') {
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    }

    return b.relevanceScore - a.relevanceScore
  })

  return {
    results: sorted,
    sourcesUsed: availableSources,
    sourcesSkipped: skippedSources,
    duplicateCount: deduped.duplicateCount,
    elapsedMs: Math.round(performance.now() - started),
    generatedAt: new Date().toISOString(),
  }
}
