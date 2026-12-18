(function (global) {
  'use strict';

  var PG = (global.ParkingGame = global.ParkingGame || {});

  // Konfiguracja wspólnego rankingu online (Supabase).
  // Wklej Project URL oraz Publishable key (sb_publishable_...) z Supabase -> Project Settings -> API / API Keys.
  // Przy kolejnych aktualizacjach gry zachowaj ten plik bez nadpisywania.
  PG.Config = {
    supabaseUrl: 'https://yzrkebycxgnhzrtvtade.supabase.co/rest/v1/',
    supabaseAnonKey: 'sb_publishable_TALMWWN9FMRUJ_j-w1ASYg_iiPx2UHR',
    leaderboardTable: 'leaderboard'
  };
})(window);
