/** Tiny className joiner — avoids pulling in a classnames dependency. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
