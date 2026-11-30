/** Map a public vX.Y.Z[.N] release version onto the npm manifest version. */
export function normalizeReleaseVersion(input: string): string

/** Rewrite package.json and package-lock.json for the release version. */
export function applyReleaseVersion(root: string, input: string): Promise<string>
