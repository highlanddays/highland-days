declare const __APP_VERSION__: string;
declare const __BUILD_ID__: string;
declare const __ASSET_VERSION__: string;
declare const __ASSET_ORIGIN__: string;
declare const __DEBUG_ALLOWED__: boolean;
declare const __ASSET_MANIFEST__: readonly (readonly [path: string, bytes: number, hash: string])[];

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
