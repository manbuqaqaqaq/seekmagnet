import type {
  MediaType,
  NetworkMode,
  QualityFilter,
  SizeRange,
  SortMode,
  SourceHealth,
} from '../domain/types'

export const formatBytes = (bytes: number) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`
}

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

export const mediaTypeLabel: Record<MediaType | 'all', string> = {
  all: '全部类型',
  movie: '电影',
  series: '剧集',
  documentary: '纪录片',
  animation: '动画',
  short: '短片',
}

export const sortModeLabel: Record<SortMode, string> = {
  relevance: '相关度',
  hot: '热度',
  size: '大小',
  time: '时间',
}

export const networkModeLabel: Record<NetworkMode, string> = {
  auto: '自动',
  domestic: '国内优先',
  global: '全球优先',
  stable: '稳定源',
}

export const qualityLabel: Record<QualityFilter, string> = {
  all: '全部清晰度',
  '4K': '4K',
  '1080p': '1080p',
  '720p': '720p',
  '480p': '480p',
}

export const sizeRangeLabel: Record<SizeRange, string> = {
  all: '全部大小',
  compact: '< 1GB',
  standard: '1GB - 5GB',
  large: '5GB - 20GB',
  archive: '> 20GB',
}

export const healthLabel: Record<SourceHealth, string> = {
  online: '在线',
  slow: '偏慢',
  offline: '离线',
}
