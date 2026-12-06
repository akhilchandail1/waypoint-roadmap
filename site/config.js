/* Local development uses the stack from `supabase start`.
   For hosting, paste your project values into HOSTED (Project Settings > API).
   Both are meant to be public: row level security protects the data.
   NEVER put a secret or service_role key in this file. */
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const HOSTED = {
  url: "",  // https://YOUR-PROJECT.supabase.co
  key: "",  // publishable (or legacy anon) key
  emailAuth: false,
  google: true
};
window.CONFIG = LOCAL ? {
  url: "http://127.0.0.1:54321",
  key: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",  // default local key
  emailAuth: true,
  google: false
} : HOSTED;
/* Never-expiring invite to the Waypoint server. Empty or non-Discord values hide the footer button. */
window.CONFIG.discord = "https://discord.gg/aSGnaxbyVY";
