interface ImportMetaEnv {
  readonly MAIN_VITE_SUPABASE_URL?: string
  readonly MAIN_VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly MAIN_VITE_PLANS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
