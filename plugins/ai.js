
// ─── DANGER-BOY-MD | AI Plugins ──────────────────────────────
// All AI chat + image commands in one file: .claude .nova .gpt
// .openai .mistral .deepseek .flux .nanobanana
const axios = require('axios');

// ---- Text-chat AI providers (share the same request/reply flow) ----
const CHAT_PROVIDERS = [
    {
        command: 'claude',
        label: 'Claude AI',
        emoji: '🧠',
        url: 'https://mr-thinuzz-api-build.vercel.app/api/claudai/chat',
        buildParams: q => ({ text: q, apiKey: 'key_5a1aca62480fec9f' }),
        isOk: data => data?.status === true,
        getAnswer: data => data?.data?.answer
    },
    {
        command: 'nova',
        label: 'Nova AI',
        emoji: '✨',
        url: 'https://mr-thinuzz-api-build.vercel.app/api/novaai/chat',
        buildParams: q => ({ text: q, apiKey: 'key_5a1aca62480fec9f' }),
        isOk: data => data?.status === true,
        getAnswer: data => data?.data?.answer
    },
    {
        command: 'gpt',
        label: 'ChatGPT',
        emoji: '🤖',
        url: 'https://api.princetechn.com/api/ai/gpt',
        buildParams: q => ({ apikey: 'prince', q }),
        isOk: data => data?.success === true,
        getAnswer: data => data?.result
    },
    {
        command: 'openai',
        label: 'OpenAI',
        emoji: '🤖',
        url: 'https://api.princetechn.com/api/ai/openai',
        buildParams: q => ({ apikey: 'prince', q }),
        isOk: data => data?.success === true,
        getAnswer: data => data?.result
    },
    {
        command: 'mistral',
        label: 'Mistral AI',
        emoji: '🌀',
        url: 'https://api.princetechn.com/api/ai/mistral',
        buildParams: q => ({ apikey: 'prince', q }),
        isOk: data => data?.success === true,
        getAnswer: data => data?.result
    },
    {
        command: 'deepseek',
        label: 'DeepSeek V3',
        emoji: '🔎',
        url: 'https://api.princetechn.com/api/ai/deepseek-v3',
        buildParams: q => ({ apikey: 'prince', q }),
        isOk: data => data?.success === true,
        getAnswer: data => data?.result
    }
];

function makeChatPlugin({ command, label, emoji, url, buildParams, isOk, getAnswer }) {
    return {
        command,
        description: `Ask ${label}`,
        category: 'ai',
        execute: async (sock, m, { text, tc }) => {
            const question = (text || m.quoted?.text || '').trim();

            if (!question) {
                return sock.sendMessage(m.chat, {
                    text: tc('ask something first') + '\n' +
                          tc('example') + `: .${command} what is the capital of france`
                }, { quoted: m });
            }

            const statusMsg = await sock.sendMessage(m.chat, {
                text: `${emoji} ${tc('thinking')}...`
            }, { quoted: m });

            const edit = txt => sock.sendMessage(m.chat, {
                text: txt, edit: statusMsg.key
            }).catch(() => {});

            try {
                const { data } = await axios.get(url, {
                    params: buildParams(question),
                    timeout: 30000
                });

                const answer = getAnswer(data);

                if (!isOk(data) || !answer) {
                    await edit(`❌ *${label}* ${tc('failed to respond. try again')}`);
                    return;
                }

                await edit(`${emoji} *${label}*\n\n${answer}`);
            } catch (e) {
                console.error(`${command} ai:`, e.message);
                await edit(`❌ *${label}* ${tc('is unavailable right now')}`);
            }
        }
    };
}

const chatPlugins = CHAT_PROVIDERS.map(makeChatPlugin);

// ---- Flux Image AI ----
const flux = {
    command: 'flux',
    description: 'Generate an image with Flux AI',
    category: 'ai',
    execute: async (sock, m, { text, tc }) => {
        const prompt = (text || m.quoted?.text || '').trim();

        if (!prompt) {
            return sock.sendMessage(m.chat, {
                text: tc('describe the image you want') + '\n' +
                      tc('example') + ': .flux a cat astronaut in space'
            }, { quoted: m });
        }

        const statusMsg = await sock.sendMessage(m.chat, {
            text: `🎨 ${tc('generating image')}...`
        }, { quoted: m });

        const edit = txt => sock.sendMessage(m.chat, {
            text: txt, edit: statusMsg.key
        }).catch(() => {});

        try {
            const { data } = await axios.get('https://api.princetechn.com/api/ai/fluximg', {
                params: { apikey: 'prince', prompt },
                timeout: 45000
            });

            const imageUrl = data?.result;
            if (!data?.success || !imageUrl) {
                await edit(`❌ ${tc('image generation failed. try again')}`);
                return;
            }

            await sock.sendMessage(m.chat, {
                image: { url: imageUrl },
                caption: `🎨 *Flux AI*\n${prompt}`
            }, { quoted: m });

            await sock.sendMessage(m.chat, { delete: statusMsg.key }).catch(() => {});
        } catch (e) {
            console.error('flux ai:', e.message);
            await edit(`❌ ${tc('flux is unavailable right now')}`);
        }
    }
};

// ---- NanoBanana ----
// No sample response/API key was given for this one. Tested during
// build and it returned server errors (500) with no key supplied, so
// this is handled defensively: accepts either a raw image response OR
// a JSON body with the image URL under a few common field names.
// Verify this one works on your end — add an apiKey param here if the
// service turns out to need one.
const nanobanana = {
    command: 'nanobanana',
    description: 'Generate an image with NanoBanana AI',
    category: 'ai',
    execute: async (sock, m, { text, tc }) => {
        const prompt = (text || m.quoted?.text || '').trim();

        if (!prompt) {
            return sock.sendMessage(m.chat, {
                text: tc('describe the image you want') + '\n' +
                      tc('example') + ': .nanobanana a cat astronaut in space'
            }, { quoted: m });
        }

        const statusMsg = await sock.sendMessage(m.chat, {
            text: `🍌 ${tc('generating image')}...`
        }, { quoted: m });

        const edit = txt => sock.sendMessage(m.chat, {
            text: txt, edit: statusMsg.key
        }).catch(() => {});

        try {
            const res = await axios.get('https://api.cod3uchiha.com/ai/NanoBanana', {
                params: { prompt },
                timeout: 45000,
                responseType: 'arraybuffer',
                validateStatus: () => true
            });

            if (res.status !== 200) {
                await edit(`❌ ${tc('nanobanana failed to respond. try again')}`);
                return;
            }

            const contentType = res.headers['content-type'] || '';
            let imageSource = null;

            if (contentType.startsWith('image/')) {
                imageSource = Buffer.from(res.data);
            } else {
                try {
                    const json = JSON.parse(Buffer.from(res.data).toString('utf8'));
                    const url = json?.result || json?.url || json?.data?.url || json?.data?.result;
                    if (url) imageSource = { url };
                } catch {}
            }

            if (!imageSource) {
                await edit(`❌ ${tc('nanobanana failed to respond. try again')}`);
                return;
            }

            await sock.sendMessage(m.chat, {
                image: imageSource,
                caption: `🍌 *NanoBanana*\n${prompt}`
            }, { quoted: m });

            await sock.sendMessage(m.chat, { delete: statusMsg.key }).catch(() => {});
        } catch (e) {
            console.error('nanobanana ai:', e.message);
            await edit(`❌ ${tc('nanobanana is unavailable right now')}`);
        }
    }
};

module.exports = [...chatPlugins, flux, nanobanana];
