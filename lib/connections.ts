/** Browser localStorage key for saved connection profiles */
export const CONNECTIONS_STORAGE_KEY = "sqlui-saved-connections-v1"

export type SavedConnection = {
  id: string
  name: string
  /** postgres:// or postgresql:// connection string */
  url: string
}
