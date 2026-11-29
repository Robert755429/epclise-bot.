const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const readline = require('readline');

const OWNER_NUMBER = '639758278425';
const OWNER_JID = OWNER_NUMBER + '@s.whatsapp.net';

let settings = {
    gruppi: true,
    priv: true,
    tagRespond: true
};

let firstPrivate = new Set();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (q) => new Promise(res => rl.question(q, res));

const MENU_TEXT = `🌑 *EPCLISE-BOT - NELL'OMBRA*

- .on - Risveglia tutto
- .off - Addormenta tutto
- .on normale - Come .on
- .off normale - Come .off

*Gruppi:*
- .on gruppi - Risponde ai tag
- .off gruppi - Non risponde ai tag
- .yr - Yes Respond ai tag
- .nr - Not Respond ai tag

*Privati:*
- .on priv - Risponde ai nuovi privati
- .off priv - Non risponde ai nuovi privati

- .menu - Questo grimorio
- .stato - Vedi se è sveglio o dorme`;

async function start() {
    const { state, saveCreds } = await useMultiFileAuthState('session');
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        browser: ['Epclise-Bot', 'Chrome', '1.0']
    });

    // PAIRING CODE
    if (!sock.authState.creds.registered) {
        const num = await question('Inserisci numero bot (senza +): ');
        const code = await sock.requestPairingCode(num.trim());
        console.log('PAIRING CODE:', code);
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Disconnesso, reconnect:', shouldReconnect);
            if (shouldReconnect) start();
        } else if (connection === 'open') {
            console.log('🌑 Epclise-Bot si è risvegliato! Owner:', OWNER_NUMBER);
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        for (const m of messages) {
            if (!m.message || m.key.fromMe) continue;

            const from = m.key.remoteJid;
            const sender = m.key.participant || from;
            const senderNumber = sender.split('@')[0];
            const isGroup = from.endsWith('@g.us');
            const isOwner = senderNumber === OWNER_NUMBER;
            const isOwnerPrivate = isOwner && !isGroup;

            const text = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || '';
            const lower = text.trim().toLowerCase();

            // --- COMANDI SOLO OWNER ---
            if (isOwner && lower.startsWith('.')) {
                await handleCommand(sock, lower, from, isGroup, isOwnerPrivate);
                continue;
            }

            if (isOwner) continue;

            // --- GRUPPI: RISPOSTA AL TAG ---
            if (isGroup) {
                if (!settings.gruppi || !settings.tagRespond) return;
                const mentioned = m.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
                const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                const isTagged = mentioned.includes(botJid) || mentioned.includes(sock.user.id);

                if (isTagged) {
                    await sock.sendMessage(from, {
                        text: `🌑 *Epclise-Bot...*\nIl custode è svanito nell'ombra.\nLa tua richiesta è stata vista. Quando tornerà, verrà soddisfatta.\nAttendi nel silenzio.`,
                    }, { quoted: m });
                }
                return;
            }

            // --- PRIVATO: PRIMA VOLTA ---
            if (!isGroup) {
                if (!settings.priv) return;
                if (firstPrivate.has(from)) return;
                firstPrivate.add(from);
                await sock.sendMessage(from, {
                    text: `🌑 *Hai risvegliato Epclise-Bot...*\nIl custode non è in questo mondo al momento.\nIl tuo messaggio è stato sigillato nell'oscurità.\nQuando l'eclissi finirà, ti risponderà.\nNon scrivere ancora. Attendi.`
                });
            }
        }
    });

    async function handleCommand(sock, cmd, from, isGroup, isOwnerPrivate) {
        let reply = '';
        const setAll = (val) => { settings.gruppi = val; settings.priv = val; };

        // .menu SOLO IN PRIVATO
        if (cmd === '.menu') {
            if (!isOwnerPrivate) {
                await sock.sendMessage(OWNER_JID, { text: '🌑 .menu funziona solo nel buio del privato.' });
                return;
            }
            await sock.sendMessage(OWNER_JID, { text: MENU_TEXT });
            return;
        }

        if (cmd === '.off' || cmd === '.off normale') { setAll(false); reply = '🌑 Epclise-Bot è sprofondato nel buio.'; }
        else if (cmd === '.on' || cmd === '.on normale') { setAll(true); reply = '🌑 Epclise-Bot si è risvegliato dall\'ombra.'; }
        else if (cmd === '.off gruppi') { settings.gruppi = false; reply = '🌑 Epclise-Bot ha abbandonato i gruppi.'; }
        else if (cmd === '.on gruppi') { settings.gruppi = true; reply = '🌑 Epclise-Bot è tornato nei gruppi.'; }
        else if (cmd === '.off priv') { settings.priv = false; reply = '🌑 Epclise-Bot ha chiuso le porte ai privati.'; }
        else if (cmd === '.on priv') { settings.priv = true; reply = '🌑 Epclise-Bot ha riaperto le porte ai privati.'; }
        else if (cmd === '.nr') { settings.tagRespond = false; reply = '🌑 Epclise-Bot non ascolterà più i tag. Silenzio assoluto.'; }
        else if (cmd === '.yr') { settings.tagRespond = true; reply = '🌑 Epclise-Bot è tornato ad ascoltare i tag.'; }
        else if (cmd === '.stato') { reply = `🌑 *STATO DI EPCLISE-BOT:*\nGruppi: ${settings.gruppi ? 'SVEGLIO' : 'DORME'}\nPrivati: ${settings.priv ? 'SVEGLIO' : 'DORME'}\nTag: ${settings.tagRespond ? 'ASCOLTA' : 'SILENZIO'}`; }
        else return;

        // Notifica SOLO in privato all'owner
        await sock.sendMessage(OWNER_JID, { text: reply });
        console.log(reply);
    }
}

start();
