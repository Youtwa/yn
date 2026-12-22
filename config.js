// generated at deploy time
window.YN_CONFIG = {
  vapidPublic: 'BCtdWnME7KiF470sQ-Z2biW9bEa09JPnFjd3GonhAPpj87XL9UqOuuKFdYzvcsoi_4pcVpqEiiqs07wVA35ffiM',
  appName: "T_CHAT",
  url: "https://mwxzyhslvtvqmwrpuwfg.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im13eHp5aHNsdnR2cW13cnB1d2ZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5NDc0MDksImV4cCI6MjExMzUyMzQwOX0.F5v3QoOoS05_RXGOAEHSpmwbM1XhWue3Z3ug4FOyy7c",
  ice: {
    // STUN only: the public openrelay / freestun / expressturn TURN credentials are dead
    // (tested 22 Dec 2026: no relay candidates, while STUN returns srflx). Real TURN
    // credentials from a free metered.ca account drop in here as extra iceServers entries.
    iceServers: [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      { urls: "stun:stun.relay.metered.ca:80" }
    ]
  }
};
