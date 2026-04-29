(function bootstrapSupabaseClient() {
  const supabaseLibrary = window.supabase;
  const url = window.DIAGNO_SUPABASE_URL;
  const anonKey = window.DIAGNO_SUPABASE_ANON_KEY;

  if (!supabaseLibrary?.createClient || !url || !anonKey) {
    window.diagnoSupabase = {
      client: null,
      ready: false,
      reason: "Supabase client unavailable or missing configuration.",
    };
    return;
  }

  const client = supabaseLibrary.createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  window.diagnoSupabase = {
    client,
    ready: true,
    reason: "",
  };
})();