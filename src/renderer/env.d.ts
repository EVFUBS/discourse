import type { DiscourseApi } from '../shared/types'

declare global {
  interface Window {
    discourse: DiscourseApi
  }
}
