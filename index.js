console.clear();
require('dotenv').config();
const config = () => require('./settings/config');
process.on("uncaughtException", console.error);

// Redirect tmp to container's own space — fixes ENOSPC on Pterodactyl
const fs_tmp = require('fs');
const path_tmp = require('path');
const tmpDir = path_tmp.join(__dirname, 'data', 'tmp');
if (!fs_tmp.existsSync(tmpDir)) fs_tmp.mkdirSync(tmpDir, { recursive: true });
process.env.TMPDIR = tmpDir;
process.env.TEMP   = tmpDir;
process.env.TMP    = tmpDir;

let makeWASocket, Browsers, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, jidDecode, downloadContentFromMessage, jidNormalizedUser, isPnUser, WAMessageStubType;

const loadBaileys = async () => {
  const baileys = await import('@whiskeysockets/baileys');
  
  makeWASocket = baileys.default;
  Browsers = baileys.Browsers;
  useMultiFileAuthState = baileys.useMultiFileAuthState;
  DisconnectReason = baileys.DisconnectReason;
  fetchLatestBaileysVersion = baileys.fetchLatestBaileysVersion;
  jidDecode = baileys.jidDecode;
  downloadContentFromMessage = baileys.downloadContentFromMessage;
  jidNormalizedUser = baileys.jidNormalizedUser;
  isPnUser = baileys.isPnUser;
  WAMessageStubType = baileys.WAMessageStubType;
};

const pino = require('pino');
const FileType = require('file-type');
const readline = require("readline");
const fs = require('fs');
const chalk = require("chalk");
const path = require("path");

const { Boom } = require('@hapi/boom');
const { getBuffer } = require('./library/function');
const { smsg } = require('./library/serialize');
const { videoToWebp, writeExifImg, writeExifVid, addExif, toPTT, toAudio } = require('./library/exif');
const { useSingleFileAuthState } = require('./library/singleFileAuthState');
const { restoreSessionFromEnv } = require('./library/restoreSession');
const { ensureGitRepo } = require('./library/gitBootstrap');
const { getWelcomeSettings, getGoodbyeSettings } = require('./library/greetingsStore');
const { buildGreeting } = require('./library/greetings');
const listcolor = ['cyan', 'magenta', 'green', 'yellow', 'blue'];
const randomcolor = listcolor[Math.floor(Math.random() * listcolor.length)];

const question = (text) => {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    return new Promise((resolve) => {
        rl.question(chalk.yellow(text), (answer) => {
            resolve(answer);
            rl.close();
        });
    });
};

const WOLF_ART = `
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡴⢾⣿⣶⣄⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣼⣷⣾⣿⣿⣿⡆⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣠⣾⣿⣿⣿⣿⣿⡟⣷⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣠⣤⣶⣿⣿⣿⣿⣿⣿⡟⠻⡇⠙⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣴⣾⣿⡿⠋⣼⣿⣿⠟⠛⠻⢿⣧⠀⠀⠀⣸⣷
⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣴⣿⣿⣿⣯⣶⣿⣿⣿⢇⡴⠿⣿⣶⣬⣥⣴⣾⣿⡿
⠀⠀⠀⠀⠀⠀⠀⠀⢠⣾⡿⢟⠛⣻⣿⣿⣿⣿⣿⡜⠀⣀⠌⠻⣿⣿⣿⣿⠟⠁
⠀⠀⠀⠀⠀⣀⣴⠁⢋⣥⣾⠃⣴⡿⢫⣿⣿⣿⣿⣿⣿⣧⣤⠄⢹⣿⣿⠏⠀⠀
⢀⣤⠶⠿⢿⣿⣿⠖⠛⠻⣿⢠⣿⠃⠈⢁⣼⣿⣿⣿⣿⣿⡁⢀⠂⣿⡏⠀⠀⠀
⠻⣯⡀⠀⠀⢈⡇⠀⠀⠀⠈⠸⣿⡆⢠⣿⡟⣹⣿⣿⡟⠛⡉⣸⠀⣿⠀⠀⠀⠀
⠀⠈⠙⠿⢿⣿⣿⣶⡤⠖⢈⡀⢻⣿⣼⣿⣧⣿⣿⣿⡿⠋⠀⣿⡄⡏⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⣉⣁⣠⣶⣿⣷⡀⠙⢿⣿⣿⣿⣿⣟⠛⣁⠀⢻⣇⠃⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠈⠉⢁⣼⣿⣿⣦⣄⡀⠉⠉⠛⠻⣷⡜⡆⢸⣿⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠘⠻⣿⡛⠿⣿⣿⣿⣦⡀⠀⠀⢹⡇⠇⢸⡿⡀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⡘⣿⡄⠀⠙⢿⣿⣿⣆⠀⠀⡇⠀⣸⣿⠁⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠑⣿⣿⠇⠈⣿⣿⠘⣿⡄⠀⠁⣰⡿⠁⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⢀⣿⠟⠀⠀⣿⠏⠀⢸⡇⠀⠐⣉⣴⠂⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠛⠁⠀⠀⣸⠏⠀⠀⣼⠁⢀⣿⣿⠃⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠠⠚⠁⠀⢀⠜⠁⢀⣼⡿⠁⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠠⠒⠁⠀⣠⠞⠃⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠠⠊⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀`;

let isReconnecting = false;
let hasSentConnectedMsg = false;

const clientstart = async () => {
    if (isReconnecting) return;
    isReconnecting = true;
    try {
        await _clientstart();
    } finally {
        isReconnecting = false;
    }
};

const _clientstart = async() => {
    await loadBaileys();

    // Fetch creds.json from the session generator server using SESSION_ID
    // (from .env) BEFORE useSingleFileAuthState reads the session file.
    // Pairing no longer happens inside the bot at all — if SESSION_ID is
    // missing/invalid this logs a clear reason and exits.
    await restoreSessionFromEnv();

    const browserOptions = [
        Browsers.macOS('Safari'),
        Browsers.macOS('Chrome'),
        Browsers.windows('Firefox'),
        Browsers.ubuntu('Chrome'),
        Browsers.baileys('Baileys'),
        Browsers.macOS('Edge'),
        Browsers.windows('Edge'),
    ];
    
    const randomBrowser = browserOptions[Math.floor(Math.random() * browserOptions.length)];
    
    const store = {
        messages: new Map(),
        contacts: new Map(),
        groupMetadata: new Map(),
        loadMessage: async (jid, id) => store.messages.get(`${jid}:${id}`) || null,
        bind: (ev) => {
            ev.on('messages.upsert', ({ messages }) => {
                for (const msg of messages) {
                    if (msg.key?.remoteJid && msg.key?.id) {
                        store.messages.set(`${msg.key.remoteJid}:${msg.key.id}`, msg);
                    }
                }
            });
            
            ev.on('lid-mapping.update', ({ mappings }) => {
                console.log(chalk.cyan('📋 LID Mapping Update:'), mappings);
            });
        }
    };
    
    const { state, saveCreds } = await useSingleFileAuthState(path.join(__dirname, config().session, 'creds.json'));
    const { version, isLatest } = await fetchLatestBaileysVersion();
    
    const sock = makeWASocket({
        logger: pino({ level: "silent" }),
        printQRInTerminal: false,
        auth: state,
        version: version,
        browser: randomBrowser,
        connectTimeoutMs: 120000,
        keepAliveIntervalMs: 10000,
        retryRequestDelayMs: 2000,
        maxMsgRetryCount: 15,
        qrTimeout: 60000,
        defaultQueryTimeoutMs: 60000,
        generateHighQualityLinkPreview: false,
        syncFullHistory: false,
        markOnlineOnConnect: false,
    });

    store.bind(sock.ev);
    
    const lidMapping = sock.signalRepository.lidMapping;
    
    sock.getLIDForPN = async (phoneNumber) => {
        try {
            const lid = await lidMapping.getLIDForPN(phoneNumber);
            return lid;
        } catch (error) {
            console.log('No LID found for PN:', phoneNumber);
            return null;
        }
    };
    
    sock.getPNForLID = async (lid) => {
        try {
            const pn = await lidMapping.getPNForLID(lid);
            return pn;
        } catch (error) {
            console.log('No PN found for LID:', lid);
            return null;
        }
    };
    
    sock.storeLIDPNMapping = async (lid, phoneNumber) => {
        try {
            await lidMapping.storeLIDPNMapping(lid, phoneNumber);
            console.log(chalk.green(`✓ Stored LID<->PN mapping: ${lid} <-> ${phoneNumber}`));
        } catch (error) {
            console.log('Error storing LID/PN mapping:', error);
        }
    };
    
    sock.ev.on('creds.update', saveCreds);
    
    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (connection === 'connecting') {
            console.log(chalk.yellow('🔄 Connecting to WhatsApp...'));
        }
        
        if (connection === 'open') {
            if (config().status.terminal) {
                process.stdout.write(chalk.hex('#FF69B4')(WOLF_ART) + '\n');
                process.stdout.write(chalk.bold.cyan('\n         D A N G E R - B O Y - M D\n\n'));
            }

            console.log(chalk.green('✅ DANGER-BOY-MD Connected!'));

            const tinyCapMap = {
                a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',
                i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',
                q:'ǫ',r:'ʀ',s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',
                y:'ʏ',z:'ᴢ',' ':' ','.':'.',':':':','!':'!','-':'-',
                '0':'0','1':'1','2':'2','3':'3','4':'4',
                '5':'5','6':'6','7':'7','8':'8','9':'9'
            };
            const tc = str => str.toLowerCase().split('').map(c => tinyCapMap[c] || c).join('');

            const uptimeSec = process.uptime();
            const h = Math.floor(uptimeSec / 3600);
            const min = Math.floor((uptimeSec % 3600) / 60);
            const s = Math.floor(uptimeSec % 60);
            const uptime = `${h}ʜ ${min}ᴍ ${s}s`;
            const prefix = config().prefix || '.';
            const mode = sock.public ? 'public' : 'self';

            const connectedText =
                `*DANGER-BOY-MD*\n` +
                `${tc('connected successfully')}\n\n` +
                `${tc('bot')}     :  DANGER-BOY-MD\n` +
                `${tc('owner')}   :  ${tc('danger boy')}\n` +
                `${tc('prefix')}  :  ${prefix}\n` +
                `${tc('uptime')}  :  ${uptime}`;

            const botNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net';
            if (!hasSentConnectedMsg) {
                hasSentConnectedMsg = true;
                sock.sendMessage(botNumber, { text: connectedText }).catch(console.error);
            }
        }
        
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const msg = lastDisconnect?.error?.message || '';
            // 440 = WhatsApp detected two sessions — must stop this instance
            if (statusCode === 440 || msg.includes('conflict')) {
                console.log(chalk.red('⛔ Session conflict (440) — stopping this instance.'));
                process.exit(1);
            }
            console.log(chalk.red('❌ Connection closed:'), msg || statusCode || '');
        }
        
        if (qr && !config().status.terminal) {
            console.log(chalk.blue('📱 Scan the QR code above to connect.'));
        }
        
        const { konek } = require('./library/connection/connection');
        konek({
            sock, 
            update, 
            clientstart, 
            DisconnectReason, 
            Boom
        });
    });

    sock.ev.on('messages.upsert', async chatUpdate => {
        try {
            const mek = chatUpdate.messages[0];
            if (!mek.message) return;
            
            mek.message = Object.keys(mek.message)[0] === 'ephemeralMessage' 
                ? mek.message.ephemeralMessage.message 
                : mek.message;
            
            if (config().status.reactsw && mek.key && mek.key.remoteJid === 'status@broadcast') {
                let emoji = ['😘', '😭', '😂', '😹', '😍', '😋', '🙏', '😜', '😢', '😠', '🤫', '😎'];
                let sigma = emoji[Math.floor(Math.random() * emoji.length)];
                await sock.readMessages([mek.key]);
                await sock.sendMessage('status@broadcast', { 
                    react: { 
                        text: sigma, 
                        key: mek.key 
                    }
                }, { statusJidList: [mek.key.participant] });
            }
            
            // 🔧 FIXED: Private mode - restrict DMs only, allow groups for antilink
            // In private mode: DMs from non-owner/sudo are blocked
            // Group messages ALWAYS pass through for antilink/group features
            if (!sock.public && !mek.key.fromMe && chatUpdate.type === 'notify') {
                try {
                    // Check if it's a group chat (group IDs end with @g.us)
                    const isGroupChat = mek.key.remoteJid?.endsWith('@g.us');
                    
                    // Only restrict DMs in private mode, NOT group messages
                    if (!isGroupChat) {
                        const bareJid = jid => (jid || '').replace(/@.+/, '').replace(/:\d+$/, '');
                        const senderJid = mek.key.participant || mek.key.remoteJid;
                        const senderNum = bareJid(senderJid);
                        const botNum = bareJid(sock.user?.id?.split(':')[0] || '');
                        
                        let isOwner = senderNum === botNum;
                        let isSudo = false;
                        
                        if (!isOwner) {
                            try {
                                const path = require('path');
                                const sudoFile = path.join(__dirname, 'library', 'database', 'owner.json');
                                if (require('fs').existsSync(sudoFile)) {
                                    const raw = JSON.parse(require('fs').readFileSync(sudoFile, 'utf8'));
                                    const sudoNums = (Array.isArray(raw) ? raw : []).filter(Boolean);
                                    isSudo = sudoNums.includes(senderNum);
                                }
                            } catch {}
                        }
                        
                        // Block non-owner DMs in private mode
                        if (!isOwner && !isSudo) return;
                    }
                    // ✅ Group messages pass through - antilink will handle them
                } catch {
                    return;
                }
            }
            if (mek.key.id.startsWith('DNGR-') && mek.key.id.length === 12) return;
            
            const m = await smsg(sock, mek, store);
            require("./message")(sock, m, chatUpdate, store);
        } catch (err) {
            console.log(err);
        }
    });

    sock.decodeJid = (jid) => {
        if (!jid) return jid;
        if (/:\d+@/gi.test(jid)) {
            let decode = jidDecode(jid) || {};
            return decode.user && decode.server && decode.user + '@' + decode.server || jid;
        } else return jid;
    };

    sock.ev.on('contacts.update', update => {
        for (let contact of update) {
            let id = contact.id;
            if (store && store.contacts) {
                store.contacts.set(id, {
                    id: id,
                    lid: contact.lid || null,
                    phoneNumber: contact.phoneNumber || null,
                    name: contact.notify || contact.name || null
                });
            }
        }
    });

    // Welcome / goodbye messages
    // ─────────────────────────────────────────────────────────────
    // Baileys 7 rc builds have known event-delivery bugs (contacts.upsert,
    // chat.update, etc. silently not firing on some rc versions — see
    // WhiskeySockets/Baileys issues #1957 / #1993). group-participants.update
    // has been unreliable the same way, which is why welcome/goodbye could
    // stop firing even though this code was never wrong.
    //
    // Fix: listen on BOTH the normal event AND the raw messageStubType that
    // WhatsApp sends inside messages.upsert (this is exactly what Baileys'
    // own internals use to build group-participants.update in the first
    // place, so it's a reliable fallback path). A short dedup window stops
    // both paths from double-sending if a future Baileys version fixes the
    // event and both fire for the same join/leave.

    const recentGreetEvents = new Map();
    const GREET_DEDUP_WINDOW_MS = 8000;

    function shouldProcessGreetEvent(groupJid, action, participants) {
        try {
            const key = `${groupJid}|${action}|${[...participants].sort().join(',')}`;
            const now = Date.now();
            const last = recentGreetEvents.get(key);
            if (last && (now - last) < GREET_DEDUP_WINDOW_MS) return false;
            recentGreetEvents.set(key, now);
            if (recentGreetEvents.size > 200) {
                for (const [k, t] of recentGreetEvents) {
                    if (now - t > GREET_DEDUP_WINDOW_MS) recentGreetEvents.delete(k);
                }
            }
            return true;
        } catch (e) {
            console.error('[greet] dedup check failed:', e.message);
            return true; // fail open — better a rare duplicate than a silent miss
        }
    }

    async function handleGreetUpdate(groupJid, participants, action) {
        try {
            if (action !== 'add' && action !== 'remove') return;
            if (!groupJid || !Array.isArray(participants) || !participants.length) return;
            if (!shouldProcessGreetEvent(groupJid, action, participants)) return;

            const settingsStore = action === 'add' ? getWelcomeSettings() : getGoodbyeSettings();
            const settings = settingsStore[groupJid];
            console.log(`[greet] action=${action} group=${groupJid} settings=${JSON.stringify(settings)}`);
            if (!settings || !settings.enabled || !settings.message) return;

            const meta = await sock.groupMetadata(groupJid);

            for (const userJid of participants) {
                try {
                    const { text, imageUrl, mentions } = await buildGreeting(sock, {
                        template: settings.message,
                        groupJid,
                        userJid,
                        groupName: meta.subject,
                        groupDesc: meta.desc,
                        memberCount: meta.participants.length
                    });

                    if (imageUrl) {
                        await sock.sendMessage(groupJid, {
                            image: { url: imageUrl },
                            caption: text,
                            mentions
                        });
                    } else {
                        await sock.sendMessage(groupJid, { text, mentions });
                    }
                } catch (innerErr) {
                    console.error('[greet] failed to send for', userJid, ':', innerErr.message);
                }
            }
        } catch (e) {
            console.error('welcome/goodbye error:', e.message);
        }
    }

    // Path 1: the normal Baileys event (works when the library emits it)
    sock.ev.on('group-participants.update', async (update) => {
        console.log('[greet] group-participants.update fired:', JSON.stringify(update));
        const { id: groupJid, participants, action } = update || {};
        await handleGreetUpdate(groupJid, participants, action);
    });

    // Path 2: fallback — read the raw join/leave stub straight out of
    // messages.upsert, independent of public/self mode or command routing.
    sock.ev.on('messages.upsert', async ({ messages }) => {
        try {
            if (!Array.isArray(messages)) return;

            for (const msg of messages) {
                const stubType = msg?.messageStubType;
                if (stubType === undefined || stubType === null) continue;

                const groupJid = msg.key?.remoteJid;
                if (!groupJid || !groupJid.endsWith('@g.us')) continue;

                const ADD = WAMessageStubType && [
                    WAMessageStubType.GROUP_PARTICIPANT_ADD,
                    WAMessageStubType.GROUP_PARTICIPANT_INVITE,
                    WAMessageStubType.GROUP_PARTICIPANT_ADD_REQUEST_JOIN
                ].filter(v => v !== undefined);
                const REMOVE = WAMessageStubType && [
                    WAMessageStubType.GROUP_PARTICIPANT_LEAVE,
                    WAMessageStubType.GROUP_PARTICIPANT_REMOVE
                ].filter(v => v !== undefined);

                let action = null;
                if (ADD && ADD.includes(stubType)) action = 'add';
                else if (REMOVE && REMOVE.includes(stubType)) action = 'remove';
                if (!action) continue;

                let participants = [];
                try {
                    participants = (msg.messageStubParameters || [])
                        .map(p => {
                            try {
                                const parsed = JSON.parse(p);
                                if (typeof parsed === 'string') return parsed;
                                return (parsed && (parsed.id || parsed.jid)) || null;
                            } catch (_) {
                                return (typeof p === 'string' && p.includes('@')) ? p : null;
                            }
                        })
                        .filter(Boolean);
                } catch (parseErr) {
                    console.error('[greet] failed to parse stub participants:', parseErr.message);
                    continue;
                }

                if (!participants.length) continue;

                console.log(`[greet] stub fallback fired: action=${action} group=${groupJid} participants=${JSON.stringify(participants)}`);
                await handleGreetUpdate(groupJid, participants, action);
            }
        } catch (e) {
            console.error('[greet] stub-fallback error:', e.message);
        }
    });

    // .mode command persists overrides to data/mode.json — prefer that over
    // config.js's default so switching public/self survives a restart.
    let persistedPublic = null;
    try {
        const modeFile = path.join(__dirname, 'data', 'mode.json');
        if (fs.existsSync(modeFile)) {
            persistedPublic = JSON.parse(fs.readFileSync(modeFile, 'utf-8')).public;
        }
    } catch (e) { /* fall through to config default */ }
    sock.public = persistedPublic !== null ? persistedPublic : config().status.public;
    
    sock.sendText = async (jid, text, quoted = '', options) => {
        return sock.sendMessage(jid, {
            text: text,
            ...options
        }, { quoted });
    };
    
    sock.downloadMediaMessage = async (message) => {
        let mime = (message.msg || message).mimetype || '';
        let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];
        const stream = await downloadContentFromMessage(message, messageType);
        let buffer = Buffer.from([]);
        for await(const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }
        return buffer;
    };

    sock.sendImageAsSticker = async (jid, path, quoted, options = {}) => {
        let buff = Buffer.isBuffer(path) ? 
            path : /^data:.*?\/.*?;base64,/i.test(path) ?
            Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ?
            await (await getBuffer(path)) : fs.existsSync(path) ? 
            fs.readFileSync(path) : Buffer.alloc(0);
        
        let buffer;
        if (options && (options.packname || options.author)) {
            buffer = await writeExifImg(buff, options);
        } else {
            buffer = await addExif(buff);
        }
        
        await sock.sendMessage(jid, { 
            sticker: { url: buffer }, 
            ...options 
        }, { quoted });
        return buffer;
    };
    
    sock.downloadAndSaveMediaMessage = async (message, filename, attachExtension = true) => {
        let quoted = message.msg ? message.msg : message;
        let mime = (message.msg || message).mimetype || "";
        let messageType = message.mtype ? message.mtype.replace(/Message/gi, "") : mime.split("/")[0];

        const stream = await downloadContentFromMessage(quoted, messageType);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        let type = await FileType.fromBuffer(buffer);
        let trueFileName = attachExtension ? filename + "." + type.ext : filename;
        await fs.writeFileSync(trueFileName, buffer);
        
        return trueFileName;
    };

    sock.sendVideoAsSticker = async (jid, path, quoted, options = {}) => {
        let buff = Buffer.isBuffer(path) ? 
            path : /^data:.*?\/.*?;base64,/i.test(path) ?
            Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ?
            await (await getBuffer(path)) : fs.existsSync(path) ? 
            fs.readFileSync(path) : Buffer.alloc(0);

        let buffer;
        if (options && (options.packname || options.author)) {
            buffer = await writeExifVid(buff, options);
        } else {
            buffer = await videoToWebp(buff);
        }

        await sock.sendMessage(jid, {
            sticker: { url: buffer }, 
            ...options 
        }, { quoted });
        return buffer;
    };
    
    sock.getFile = async (PATH, returnAsFilename) => {
        let res, filename;
        const data = Buffer.isBuffer(PATH) ?
              PATH : /^data:.*?\/.*?;base64,/i.test(PATH) ?
              Buffer.from(PATH.split`,`[1], 'base64') : /^https?:\/\//.test(PATH) ?
              await (res = await fetch(PATH)).buffer() : fs.existsSync(PATH) ?
              (filename = PATH, fs.readFileSync(PATH)) : typeof PATH === 'string' ? 
              PATH : Buffer.alloc(0);
              
        if (!Buffer.isBuffer(data)) throw new TypeError('Result is not a buffer');
        
        const type = await FileType.fromBuffer(data) || {
            mime: 'application/octet-stream',
            ext: '.bin'
        };
        
        if (data && returnAsFilename && !filename) {
            filename = path.join(__dirname, './tmp/' + new Date() * 1 + '.' + type.ext);
            await fs.promises.writeFile(filename, data);
        }
        
        return {
            res,
            filename,
            ...type,
            data,
            deleteFile() {
                return filename && fs.promises.unlink(filename);
            }
        };
    };
    
    sock.sendFile = async (jid, path, filename = '', caption = '', quoted, ptt = false, options = {}) => {
        let type = await sock.getFile(path, true);
        let { res, data: file, filename: pathFile } = type;
        
        if (res && res.status !== 200 || file.length <= 65536) {
            try {
                throw { json: JSON.parse(file.toString()) };
            } catch (e) { 
                if (e.json) throw e.json;
            }
        }
        
        let opt = { filename };
        if (quoted) opt.quoted = quoted;
        if (!type) options.asDocument = true;
        
        let mtype = '', mimetype = type.mime, convert;
        
        if (/webp/.test(type.mime) || (/image/.test(type.mime) && options.asSticker)) mtype = 'sticker';
        else if (/image/.test(type.mime) || (/webp/.test(type.mime) && options.asImage)) mtype = 'image';
        else if (/video/.test(type.mime)) mtype = 'video';
        else if (/audio/.test(type.mime)) {
            convert = await (ptt ? toPTT : toAudio)(file, type.ext);
            file = convert.data;
            pathFile = convert.filename;
            mtype = 'audio';
            mimetype = 'audio/ogg; codecs=opus';
        }
        else mtype = 'document';
        
        if (options.asDocument) mtype = 'document';
        
        let message = {
            ...options,
            caption,
            ptt,
            [mtype]: { url: pathFile },
            mimetype
        };
        
        let m;
        try {
            m = await sock.sendMessage(jid, message, {
                ...opt,
                ...options
            });
        } catch (e) {
            console.error(e);
            m = null;
        } finally {
            if (!m) {
                m = await sock.sendMessage(jid, {
                    ...message,
                    [mtype]: file
                }, {
                    ...opt,
                    ...options 
                });
            }
            return m;
        }
    };
    
    return sock;
};

(async () => {
    await ensureGitRepo(__dirname);
    clientstart();
})();

const ignoredErrors = [
    'Socket connection timeout',
    'EKEYTYPE',
    'item-not-found',
    'rate-overlimit',
    'Connection Closed',
    'Timed Out',
    'Value not found',
    'Lost connection',
    'Connection Failure',
    'not-authorized',
    'conflict',
    'Exceeded max retries',
    'write ECONNRESET',
    'read ECONNRESET',
    'ENOTFOUND',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'connection reset',
];

let file = require.resolve(__filename);
require('fs').watchFile(file, () => {
  delete require.cache[file];
  require(file);
});

process.on('unhandledRejection', reason => {
    if (ignoredErrors.some(e => String(reason).includes(e))) return;
    console.log('Unhandled Rejection:', reason);
});

const originalConsoleError = console.error;
console.error = function (msg, ...args) {
    if (typeof msg === 'string' && ignoredErrors.some(e => msg.includes(e))) return;
    originalConsoleError.apply(console, [msg, ...args]);
};

const originalStderrWrite = process.stderr.write;
process.stderr.write = function (msg, encoding, fd) {
    if (typeof msg === 'string' && ignoredErrors.some(e => msg.includes(e))) return;
    originalStderrWrite.apply(process.stderr, arguments);
};
