// R2 configuration guard (D-27, NFR-06). A missing key, endpoint or bucket
// name used to surface as the AWS SDK's own "No value provided for input
// HTTP label: Bucket" — an unhandled 500 the counter could only show as
// "something went wrong". The guard refuses at the first storage call
// instead, through `refuse`, which the deps files turn into a coded 503
// (StorageNotConfiguredError). Routes that build the deps but never touch
// storage (listing, verification) keep working. No h3 here, so it stays
// testable in plain node.

export interface StorageConfig {
  accessKeyId: string
  secretAccessKey: string
  endpoint: string
  bucket: string
}

export function missingStorageConfig(config: StorageConfig): (keyof StorageConfig)[] {
  return (Object.keys(config) as (keyof StorageConfig)[]).filter((key) => !config[key]?.trim())
}

// Wraps every method of a storage gateway so that, with configuration
// missing, it calls `refuse` instead of R2.
export function guardStorageGateway<T extends object>(
  gateway: T,
  config: StorageConfig,
  refuse: (missing: (keyof StorageConfig)[]) => never,
): T {
  const missing = missingStorageConfig(config)
  if (missing.length === 0) return gateway
  return Object.fromEntries(
    Object.entries(gateway).map(([key, value]) => [
      key,
      typeof value === 'function' ? () => refuse(missing) : value,
    ]),
  ) as T
}
