import 'dotenv/config'

const digits = v => String(v || '').replace(/\D/g, '')

const config = {
  // ─── Identity ──────────────────────────────────────────────
  name: 'DANGER BOY MD',
  version: '1.0.0',
  ownerName: 'DANGER BOY',
  ownerNumber: process.env.OWNER_NUMBER ? [digits(process.env.OWNER_NUMBER)] : [], // empty = bot's own number becomes owner automatically

  // ─── Behaviour ─────────────────────────────────────────────
  prefixes: ['.', '!', '#', '/'], // change anytime with  .setprefix
  MODE: 'public',                 // 'public' or 'private'  (change with .setmode)
  autoRead: false,                // true = blue-tick every incoming message (change with .autoread)
  usePairingCode: true,
  useButtons: true,               // real footer + tap buttons on some cards; set false if they don't show on your phone
  browser: 'Chrome',

  antiSpam: {
    enabled: true,
    maxCmds: 5,       // max commands ...
    windowMs: 8000,   // ... inside this window
    muteMs: 15000,    // then ignore the user for this long
  },

  // ─── Folders ───────────────────────────────────────────────
  sessionDir: './session',
  dataDir: './data',

  // ─── Links & artwork ───────────────────────────────────────
  ownerUrl: 'https://t.me/dangerboy_official',
  connectedImage: 'https://i.ibb.co/gMnzK6Wv/file-00000000973481f5a9c7de038183683a.png',
}

export default config
