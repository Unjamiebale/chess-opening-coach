import type { Theory } from '../entries'

/** What the Learn page needs to list and find a library page before the page itself is loaded. */
export type Shelf = Pick<Theory, 'title' | 'match' | 'side' | 'style' | 'line'> & {
  /** The file in this folder that holds the full page. */
  chunk: string
}
