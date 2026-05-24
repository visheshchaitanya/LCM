// Returns the largest-width artifact URL from a LinkedIn VectorImage, or fallback
export function extractPictureUrl(picture: unknown, fallback: string | null = null): string | null {
  if (!picture || typeof picture !== 'object') return fallback
  const vectorImage = (picture as Record<string, unknown>)['com.linkedin.common.VectorImage']
  if (!vectorImage || typeof vectorImage !== 'object') return fallback
  const { rootUrl, artifacts } = vectorImage as {
    rootUrl?: string
    artifacts?: Array<{ fileIdentifyingUrlPathSegment: string; width: number }>
  }
  if (!rootUrl || !artifacts || artifacts.length === 0) return fallback
  const largest = artifacts.reduce((best, a) => (a.width > best.width ? a : best), artifacts[0])
  return `${rootUrl}${largest.fileIdentifyingUrlPathSegment}`
}
