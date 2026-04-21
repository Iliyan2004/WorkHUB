import { createClient, type SupabaseClient } from '@supabase/supabase-js'

type JsonObject = Record<string, unknown>

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
const TABLE_NAME = 'workhub_state'
const ROW_ID = 'default'

let cachedClient: SupabaseClient | null = null

function getClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return null
  }

  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  }

  return cachedClient
}

export function isCloudSyncConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
}

export async function fetchCloudState<T extends JsonObject>(): Promise<T | null> {
  const client = getClient()
  if (!client) {
    return null
  }

  const { data, error } = await client.from(TABLE_NAME).select('payload').eq('id', ROW_ID).maybeSingle()
  if (error) {
    throw error
  }

  if (!data?.payload || typeof data.payload !== 'object') {
    return null
  }

  return data.payload as T
}

export async function saveCloudState<T extends JsonObject>(payload: T): Promise<void> {
  const client = getClient()
  if (!client) {
    return
  }

  const { error } = await client.from(TABLE_NAME).upsert({
    id: ROW_ID,
    payload,
    updated_at: new Date().toISOString(),
  })

  if (error) {
    throw error
  }
}
