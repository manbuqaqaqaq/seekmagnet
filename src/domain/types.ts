export type NetworkMode = 'auto' | 'domestic' | 'global' | 'stable'

export type SortMode = 'relevance' | 'hot' | 'size' | 'time'

export type MediaType =
  | 'movie'
  | 'series'
  | 'documentary'
  | 'animation'
  | 'short'

export type MediaTypeFilter = 'all' | MediaType

export type Quality = '4K' | '1080p' | '720p' | '480p'

export type QualityFilter = 'all' | Quality

export type SizeRange = 'all' | 'compact' | 'standard' | 'large' | 'archive'

export type SourceRegion = 'domestic' | 'global' | 'regional'

export type SourceHealth = 'online' | 'slow' | 'offline'

export type SourceComplianceStatus = 'approved' | 'review-required' | 'deprecated'

export interface SearchFilters {
  mediaType: MediaTypeFilter
  quality: QualityFilter
  sizeRange: SizeRange
}

export interface SearchRequest {
  query: string
  networkMode: NetworkMode
  sortMode: SortMode
  filters: SearchFilters
}

export interface SourceProfile {
  id: string
  name: string
  region: SourceRegion
  enabled: boolean
  priority: number
  trustScore: number
  health: SourceHealth
  healthScore: number
  latencyMs: number
  successRate: number
  results24h: number
  legalScope: string
  endpointType: 'api' | 'rss' | 'index' | 'mirror'
  lastChecked: string
  supportedModes: NetworkMode[]
  homepageUrl?: string
  complianceStatus?: SourceComplianceStatus
  reviewNote?: string
}

export interface HealthStatus {
  sourceId: string
  health: SourceHealth
  latencyMs: number
  successRate: number
  checkedAt: string
}

export interface RawSourceResult {
  sourceId: string
  rawId: string
  title: string
  type: MediaType
  year: number
  quality: Quality
  sizeBytes: number
  magnetUri: string
  infoHash: string
  seeders: number
  leechers: number
  downloads: number
  publishedAt: string
  language: string
  subtitle: string
  tags: string[]
  externalUrl?: string
  torrentUrl?: string
  licenseUrl?: string
  peerStatsEstimated?: boolean
}

export interface ResourceItem extends RawSourceResult {
  id: string
  normalizedTitle: string
  sourceName: string
  sourceTrust: number
  relevanceScore: number
  hotScore: number
  posterTone: 'teal' | 'blue' | 'gold' | 'rose' | 'ink'
  compliance: 'public-domain' | 'authorized' | 'creator-submitted'
}

export interface SourceAdapter {
  profile: SourceProfile
  healthCheck: () => Promise<HealthStatus>
  search: (request: SearchRequest) => Promise<RawSourceResult[]>
  normalize: (raw: RawSourceResult, query: string) => ResourceItem
}

export interface SearchResponse {
  results: ResourceItem[]
  sourcesUsed: SourceProfile[]
  sourcesSkipped: SourceProfile[]
  duplicateCount: number
  elapsedMs: number
  generatedAt: string
}
