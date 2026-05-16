import {
  Activity,
  ArrowDownUp,
  BadgeCheck,
  Ban,
  Calendar,
  Check,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Film,
  Flame,
  Gauge,
  Globe2,
  HardDrive,
  ListFilter,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'
import { sourceProfiles } from './data/mockSources'
import type {
  MediaTypeFilter,
  NetworkMode,
  QualityFilter,
  ResourceItem,
  SearchFilters,
  SearchResponse,
  SizeRange,
  SortMode,
  SourceProfile,
} from './domain/types'
import { aggregateSearch } from './services/searchEngine'
import {
  formatBytes,
  formatDate,
  healthLabel,
  mediaTypeLabel,
  networkModeLabel,
  qualityLabel,
  sizeRangeLabel,
  sortModeLabel,
} from './utils/formatters'

const networkModes: NetworkMode[] = ['auto', 'domestic', 'global', 'stable']
const sortModes: SortMode[] = ['relevance', 'hot', 'size', 'time']
const mediaFilters: MediaTypeFilter[] = ['all', 'movie', 'series', 'documentary', 'animation', 'short']
const qualityFilters: QualityFilter[] = ['all', '4K', '1080p', '720p', '480p']
const sizeRanges: SizeRange[] = ['all', 'compact', 'standard', 'large', 'archive']

const sourceSignature = (sources: SourceProfile[]) =>
  sources
    .map((source) => `${source.id}:${source.enabled}:${source.health}:${source.priority}`)
    .join('|')

const complianceLabel: Record<ResourceItem['compliance'], string> = {
  'public-domain': '公共领域',
  authorized: '授权目录',
  'creator-submitted': '创作者提交',
}

const sourceStatusLabel = (source: SourceProfile) => {
  if (source.complianceStatus === 'review-required') {
    return '待审'
  }

  if (source.complianceStatus === 'deprecated') {
    return '无效'
  }

  return source.enabled ? '开' : '关'
}

const canToggleSource = (source: SourceProfile) =>
  (source.complianceStatus ?? 'approved') === 'approved'

const defaultQuery = new URLSearchParams(window.location.search).get('q') || 'documentary'

const typeCompactLabel: Record<MediaTypeFilter, string> = {
  all: '全',
  movie: '影',
  series: '剧',
  documentary: '纪',
  animation: '动',
  short: '短',
}

function App() {
  const [query, setQuery] = useState(defaultQuery)
  const [submittedQuery, setSubmittedQuery] = useState(defaultQuery)
  const [networkMode, setNetworkMode] = useState<NetworkMode>('auto')
  const [sortMode, setSortMode] = useState<SortMode>('relevance')
  const [filters, setFilters] = useState<SearchFilters>({
    mediaType: 'all',
    quality: 'all',
    sizeRange: 'all',
  })
  const [sources, setSources] = useState<SourceProfile[]>(sourceProfiles)
  const [response, setResponse] = useState<SearchResponse | null>(null)
  const [selected, setSelected] = useState<ResourceItem | undefined>()
  const [isSearching, setIsSearching] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const enabledSourceCount = sources.filter((source) => source.enabled).length
  const onlineSourceCount = sources.filter(
    (source) => source.enabled && source.health !== 'offline',
  ).length
  const signature = useMemo(() => sourceSignature(sources), [sources])

  useEffect(() => {
    let isMounted = true

    Promise.resolve().then(() => {
      if (isMounted) {
        setIsSearching(true)
      }
    })

    aggregateSearch(
      {
        query: submittedQuery,
        networkMode,
        sortMode,
        filters,
      },
      sources,
    )
      .then((nextResponse) => {
        if (!isMounted) {
          return
        }

        setResponse(nextResponse)
        setSelected((current) => {
          const sameItem =
            current && nextResponse.results.find((item) => item.infoHash === current.infoHash)

          return sameItem ?? nextResponse.results[0]
        })
      })
      .finally(() => {
        if (isMounted) {
          setIsSearching(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [submittedQuery, networkMode, sortMode, filters, signature, sources])

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextQuery = query.trim()
    const params = new URLSearchParams(window.location.search)

    if (nextQuery) {
      params.set('q', nextQuery)
    } else {
      params.delete('q')
    }

    const nextUrl = params.toString()
      ? `${window.location.pathname}?${params.toString()}`
      : window.location.pathname

    window.history.replaceState(null, '', nextUrl)
    setSubmittedQuery(nextQuery)
  }

  const updateFilter = <Key extends keyof SearchFilters>(key: Key, value: SearchFilters[Key]) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }))
  }

  const toggleSource = (sourceId: string) => {
    setSources((current) =>
      current.map((source) =>
        source.id === sourceId && canToggleSource(source)
          ? {
              ...source,
              enabled: !source.enabled,
            }
          : source,
      ),
    )
  }

  const copyMagnet = async (item: ResourceItem) => {
    try {
      await navigator.clipboard.writeText(item.magnetUri)
      setCopiedId(item.id)
      window.setTimeout(() => setCopiedId(null), 1500)
    } catch {
      setCopiedId(null)
    }
  }

  const resetSources = () => {
    setSources(sourceProfiles)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup" aria-label="SeekMagnet">
          <div className="brand-mark">
            <Film size={21} aria-hidden="true" />
          </div>
          <div>
            <strong>SeekMagnet</strong>
            <span>合规磁力元搜索</span>
          </div>
        </div>

        <div className="topbar-metrics" aria-label="系统状态">
          <span>
            <Database size={15} aria-hidden="true" />
            {enabledSourceCount}/{sources.length} 源
          </span>
          <span>
            <Activity size={15} aria-hidden="true" />
            {onlineSourceCount} 在线
          </span>
          <span>
            <ShieldCheck size={15} aria-hidden="true" />
            审核模式
          </span>
        </div>
      </header>

      <section className="search-console" aria-label="搜索控制台">
        <div className="search-heading">
          <div>
            <p className="eyebrow">聚合搜索</p>
            <h1>影视资源发现工作台</h1>
          </div>
          <div className="health-pill">
            {isSearching ? <RefreshCw size={16} aria-hidden="true" /> : <Zap size={16} aria-hidden="true" />}
            <span>{isSearching ? '聚合中' : '就绪'}</span>
          </div>
        </div>

        <form className="search-bar" onSubmit={handleSearch}>
          <Search size={22} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="搜索关键词"
            placeholder="输入片名、年份、清晰度或标签"
          />
          <button type="submit">搜索</button>
        </form>

        <div className="control-strip" aria-label="搜索模式">
          <div className="segmented-control">
            {networkModes.map((mode) => (
              <button
                key={mode}
                type="button"
                className={networkMode === mode ? 'active' : ''}
                aria-pressed={networkMode === mode}
                onClick={() => setNetworkMode(mode)}
              >
                {mode === 'global' ? <Globe2 size={16} /> : <Wifi size={16} />}
                {networkModeLabel[mode]}
              </button>
            ))}
          </div>

          <div className="segmented-control sort-control">
            {sortModes.map((mode) => (
              <button
                key={mode}
                type="button"
                className={sortMode === mode ? 'active' : ''}
                aria-pressed={sortMode === mode}
                onClick={() => setSortMode(mode)}
              >
                {mode === 'hot' && <Flame size={16} />}
                {mode === 'size' && <HardDrive size={16} />}
                {mode === 'time' && <Calendar size={16} />}
                {mode === 'relevance' && <ArrowDownUp size={16} />}
                {sortModeLabel[mode]}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="workspace-grid">
        <aside className="filter-panel" aria-label="筛选">
          <div className="panel-title">
            <SlidersHorizontal size={18} aria-hidden="true" />
            <h2>筛选</h2>
          </div>

          <div className="filter-group">
            <span className="filter-label">类型</span>
            <div className="type-grid">
              {mediaFilters.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={filters.mediaType === item ? 'active' : ''}
                  title={mediaTypeLabel[item]}
                  aria-label={mediaTypeLabel[item]}
                  aria-pressed={filters.mediaType === item}
                  onClick={() => updateFilter('mediaType', item)}
                >
                  {typeCompactLabel[item]}
                </button>
              ))}
            </div>
          </div>

          <label className="select-field">
            <span>清晰度</span>
            <select
              value={filters.quality}
              onChange={(event) => updateFilter('quality', event.target.value as QualityFilter)}
            >
              {qualityFilters.map((item) => (
                <option key={item} value={item}>
                  {qualityLabel[item]}
                </option>
              ))}
            </select>
          </label>

          <label className="select-field">
            <span>大小</span>
            <select
              value={filters.sizeRange}
              onChange={(event) => updateFilter('sizeRange', event.target.value as SizeRange)}
            >
              {sizeRanges.map((item) => (
                <option key={item} value={item}>
                  {sizeRangeLabel[item]}
                </option>
              ))}
            </select>
          </label>

          <div className="source-switches">
            <div className="filter-label-row">
              <span className="filter-label">来源</span>
              <button type="button" onClick={resetSources}>
                重置
              </button>
            </div>
            {sources.map((source) => (
              <button
                key={source.id}
                type="button"
                className={`source-toggle ${source.enabled ? 'enabled' : ''} ${
                  source.complianceStatus ?? 'approved'
                }`}
                aria-pressed={source.enabled}
                disabled={!canToggleSource(source)}
                title={source.reviewNote || source.homepageUrl || source.legalScope}
                onClick={() => toggleSource(source.id)}
              >
                <span className={`status-dot ${source.health}`} />
                <span>{source.name}</span>
                <strong>{sourceStatusLabel(source)}</strong>
              </button>
            ))}
          </div>
        </aside>

        <section className="result-stage" aria-label="搜索结果">
          <div className="result-toolbar">
            <div>
              <h2>{response?.results.length ?? 0} 条结果</h2>
              <p>
                {response
                  ? `${response.sourcesUsed.length} 个来源，去重 ${response.duplicateCount} 条，${response.elapsedMs}ms`
                  : '等待搜索'}
              </p>
            </div>
            <div className="toolbar-badges">
              <span>
                <ListFilter size={14} aria-hidden="true" />
                {mediaTypeLabel[filters.mediaType]}
              </span>
              <span>{qualityLabel[filters.quality]}</span>
            </div>
          </div>

          <div className="results-list">
            {isSearching &&
              Array.from({ length: 3 }).map((_, index) => (
                <div className="result-card skeleton" key={index}>
                  <div />
                  <section>
                    <span />
                    <strong />
                    <p />
                  </section>
                </div>
              ))}

            {!isSearching &&
              response?.results.map((item) => (
                <article
                  className={`result-card ${selected?.id === item.id ? 'selected' : ''}`}
                  key={item.id}
                  onClick={() => setSelected(item)}
                >
                  <div className={`poster-tile ${item.posterTone}`}>
                    <Film size={24} aria-hidden="true" />
                    <span>{item.quality}</span>
                  </div>

                  <section className="result-body">
                    <div className="result-kicker">
                      <span>{complianceLabel[item.compliance]}</span>
                      <span>{item.sourceName}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <div className="result-meta">
                      <span>{mediaTypeLabel[item.type]}</span>
                      <span>{item.year}</span>
                      <span>{formatBytes(item.sizeBytes)}</span>
                      <span>{formatDate(item.publishedAt)}</span>
                    </div>
                    <div className="tag-row">
                      {item.tags.slice(0, 4).map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  </section>

                  <aside className="result-score">
                    <div>
                      <strong>{Math.round(item.relevanceScore)}</strong>
                      <span>相关</span>
                    </div>
                    <div>
                      <strong>{Math.round(item.hotScore)}</strong>
                      <span>热度</span>
                    </div>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        copyMagnet(item)
                      }}
                    >
                      {copiedId === item.id ? <Check size={16} /> : <Copy size={16} />}
                      {copiedId === item.id ? '已复制' : '复制'}
                    </button>
                  </aside>
                </article>
              ))}

            {!isSearching && response?.results.length === 0 && (
              <div className="empty-state">
                <WifiOff size={28} aria-hidden="true" />
                <h3>暂无匹配结果</h3>
                <p>可切换网络模式、放宽筛选或启用更多来源。</p>
              </div>
            )}
          </div>
        </section>

        <aside className="inspector-panel" aria-label="资源详情">
          <div className="panel-title">
            <Settings2 size={18} aria-hidden="true" />
            <h2>详情</h2>
          </div>

          {selected ? (
            <div className="detail-stack">
              <div className={`detail-poster ${selected.posterTone}`}>
                <Film size={38} aria-hidden="true" />
                <span>{selected.quality}</span>
              </div>

              <div>
                <p className="eyebrow">{selected.sourceName}</p>
                <h3>{selected.title}</h3>
              </div>

              <div className="detail-grid">
                <span>
                  <Clock size={15} />
                  {formatDate(selected.publishedAt)}
                </span>
                <span>
                  <HardDrive size={15} />
                  {formatBytes(selected.sizeBytes)}
                </span>
                <span>
                  <Flame size={15} />
                  {selected.peerStatsEstimated ? '约 ' : ''}
                  {selected.seeders} / {selected.leechers}
                </span>
                <span>
                  <BadgeCheck size={15} />
                  {complianceLabel[selected.compliance]}
                </span>
              </div>

              <div className="score-bars">
                <label>
                  <span>相关度</span>
                  <meter min="0" max="100" value={selected.relevanceScore} />
                </label>
                <label>
                  <span>热度</span>
                  <meter min="0" max="100" value={selected.hotScore} />
                </label>
                <label>
                  <span>来源可信度</span>
                  <meter min="0" max="1" value={selected.sourceTrust} />
                </label>
              </div>

              <div className="magnet-box">
                <span>InfoHash</span>
                <code>{selected.infoHash}</code>
              </div>

              <div className="detail-actions">
                <button type="button" onClick={() => copyMagnet(selected)}>
                  <Copy size={16} />
                  复制磁力
                </button>
                {selected.externalUrl && (
                  <a href={selected.externalUrl} target="_blank" rel="noreferrer">
                    <ExternalLink size={16} />
                    详情页
                  </a>
                )}
                {selected.torrentUrl && (
                  <a href={selected.torrentUrl} target="_blank" rel="noreferrer">
                    <Download size={16} />
                    种子
                  </a>
                )}
                <button type="button" className="report-action">
                  <Ban size={16} />
                  举报
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-side">
              <Film size={24} aria-hidden="true" />
              <span>选择一个结果</span>
            </div>
          )}
        </aside>
      </section>

      <section className="operations-band" aria-label="来源运维">
        <div className="ops-header">
          <div>
            <p className="eyebrow">SourceOps</p>
            <h2>来源健康与接入边界</h2>
          </div>
          <span>{response?.generatedAt ? formatDate(response.generatedAt) : '未生成'}</span>
        </div>

        <div className="source-table">
          {sources.map((source) => (
            <article className="source-row" key={source.id}>
              <div>
                <span className={`status-dot ${source.health}`} />
                <strong>{source.name}</strong>
                <small>
                  {source.legalScope}
                  {source.homepageUrl ? ` · ${source.homepageUrl}` : ''}
                </small>
              </div>
              <span>{source.region}</span>
              <span>
                <Gauge size={14} aria-hidden="true" />
                {source.healthScore}
              </span>
              <span>{source.latencyMs}ms</span>
              <span>{healthLabel[source.health]}</span>
              <button
                type="button"
                disabled={!canToggleSource(source)}
                title={source.reviewNote || source.legalScope}
                onClick={() => toggleSource(source.id)}
              >
                {canToggleSource(source) ? (source.enabled ? '禁用' : '启用') : sourceStatusLabel(source)}
              </button>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

export default App
