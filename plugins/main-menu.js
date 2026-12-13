import db from "../lib/db.js";
import { sendInteractive } from "../lib/buttons.js";
import { buildHeader, buildList, sectionKeys } from "../lib/menu.js";
import { formatUptime, getTimezone, numberFromJid, smallCaps } from "../lib/utils.js";

// ─── Menu artwork (change these links to change the menu) ───────
const MENU_IMAGES = [
  "https://res.cloudinary.com/dqqyvozdw/image/upload/v1796988279/rdgt8tgbjmwk1h1rof1f.png",
  "https://res.cloudinary.com/dqqyvozdw/image/upload/v1796988537/na5rwlbtbrok8p9mwal2.png",
  "https://res.cloudinary.com/dqqyvozdw/image/upload/v1796988768/fxefjlmw8zkm9r1zhdjr.png"
];
const CHANNEL_URL = "https://whatsapp.com/channel/0029VbChrMwLY6dFOA9PxV2G";
const MENU_AUDIO = "https://files.catbox.moe/7bq1em.ogg"; // set "" for no voice note

const pick = list => list[Math.floor(Math.random() * list.length)];

const botTimezone = ctx => getTimezone(numberFromJid(ctx.sock.user?.id));

function clock(ctx) {
  const tz = botTimezone(ctx);
  const now = new Date();
  const time = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: tz });
  const date = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: tz });
  return { time, date, tz };
}

// A realistic 64-bar waveform so WhatsApp shows a proper voice note.
function waveform() {
  const bars = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    const edge = Math.abs(i - 32) / 32;
    bars[i] = Math.min(100, Math.max(2, Math.round(Math.pow(1 - edge, 0.5) * 80 + Math.random() * 40 - 20)));
  }
  return Buffer.from(bars);
}

export default [
  {
    name: "menu",
    aliases: ["helpme", "start"],
    category: "General",
    description: "Open the DANGER BOY MD menu. Use .menu <category> for one section.",
    run: async ctx => {
      const prefix = ctx.config.prefix;
      const only = String(ctx.args || "").trim();
      const list = buildList({ commands: ctx.commands, prefix, only });

      if (!list) {
        await ctx.reply("❌ ɴᴏ sᴜᴄʜ ᴄᴀᴛᴇɢᴏʀʏ.\n\nᴛʀʏ: " + sectionKeys().map(key => "*" + prefix + "menu " + key + "*").slice(0, 8).join(" • "));
        return;
      }
      if (only) {
        await ctx.reply(list);
        return;
      }

      await ctx.sock.sendMessage(ctx.jid, { react: { text: "🐺", key: ctx.msg.key } }).catch(() => {});

      const { time, date } = clock(ctx);
      const total = ctx.commands.filter(command => !command.hidden).length;
      const caption = buildHeader({
        name: ctx.config.name,
        user: ctx.pushName || "User",
        owner: ctx.config.ownerName,
        prefixes: db.getPrefixes(),
        mode: ctx.mode.charAt(0).toUpperCase() + ctx.mode.slice(1),
        uptime: formatUptime(process.uptime()),
        time: time + " • " + date,
        total
      });
      // Image + menu text + real WhatsApp footer + an Owner button. If WhatsApp refuses the button
      // message it falls back to image + caption, and then to plain text.
      const footer = "⚡ " + smallCaps("powered by danger boy md");
      const body = caption + "\n\n" + buildList({ commands: ctx.commands, prefix, footer: false });
      const fallbackText = body + "\n\n" + footer;

      try {
        await sendInteractive(ctx.sock, ctx.jid, {
          image: pick(MENU_IMAGES),
          text: body,
          footer,
          buttons: [
            { type: "url", text: "👑 Owner", url: ctx.config.ownerUrl },
            { type: "url", text: "📢 Channel", url: CHANNEL_URL }
          ],
          quoted: ctx.msg,
          fallbackText
        });
      } catch {
        await ctx.reply(fallbackText);
      }

      if (MENU_AUDIO) {
        try {
          const response = await fetch(MENU_AUDIO, { signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error("HTTP " + response.status);
          await ctx.send({
            audio: Buffer.from(await response.arrayBuffer()),
            mimetype: "audio/ogg; codecs=opus",
            ptt: true,
            waveform: waveform()
          }, { quoted: ctx.msg });
        } catch { /* the voice note is optional */ }
      }
    }
  }
];
