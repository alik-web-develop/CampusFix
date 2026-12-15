const FOCUSED_ROUTE_PATTERNS = [
  /^\/news\/[^/]+$/,
  /^\/tickets\/new$/,
  /^\/tickets\/[^/]+(?:\/edit)?$/,
  /^\/management\/publications\/(?:new|[^/]+\/edit)$/,
]

export function isFocusedNavigationRoute(pathname) {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/'
  return FOCUSED_ROUTE_PATTERNS.some((pattern) => pattern.test(normalizedPath))
}
