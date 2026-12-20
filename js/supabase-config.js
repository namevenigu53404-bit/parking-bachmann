/*
 * Labirynt Sokobana — Konfiguracja Supabase.com dla tabeli wyników online (Top 10).
 *
 * Jak uruchomić ranking online:
 * 1. Utwórz darmowy projekt na https://supabase.com
 * 2. W Supabase Dashboard -> SQL Editor wklej i uruchom plik: supabase/schema.sql
 * 3. W Project Settings -> API skopiuj:
 *    - Project URL (np. https://twoj-projekt.supabase.co)
 *    - anon / publishable key
 * 4. Wklej je poniżej LUB wpisz w grze w oknie "Top 10" -> "Konfiguracja Supabase".
 */
(function () {
  "use strict";

  window.SOKOBAN_SUPABASE_CONFIG = {
    url: "https://vckxdxomhfyquyuslvnz.supabase.co",
    anonKey: "sb_publishable_ds2r0Hyiaz3D8cCE4Ynmyw_-PreboFn",
    table: "sokoban_scores"
  };
})();
