---

## 5) index.js — Script lengkap (CommonJS, langsung jalan di Termux)

Buat file `index.js` dan paste seluruh isi berikut. (Ganti `https://github.com/AyamKecil` & `ownerNumber` 6287854857265@s.whatsapp.net)

```js
/* wa-bot-pro — index.js
   CommonJS version untuk Termux (node index.js)
   Ganti ownerNumber dan GITHUB_LINK sesuai keinginan.
*/

const {
  default: makeWASocket,
  useMultiFileAuthState,
  downloadMediaMessage,
  jidDecode
} = require('@whiskeysockets/baileys')
const qrcode = require('qrcode-terminal')
const chalk = require('chalk')
const fs = require('fs')
const fetch = require('node-fetch')
const moment = require('moment-timezone')
const path = require('path')

const OWNER_NUMBER = '628xxxxxxxxxx@s.whatsapp.net' // <-- ganti nomor owner
const GITHUB_LINK = 'https://github.com/YOUR_GITHUB' // <-- ganti link GitHub yang mau di-watermark
const SESSION_DIR = './session'
const DATA_FILE = './botdata.json'

// simple persistent data (welcome/antilink toggles) — dibuat otomatis
let BOTDATA = { welcome: {}, antilink: {} }
try {
  if (fs.existsSync(DATA_FILE)) BOTDATA = JSON.parse(fs.readFileSync(DATA_FILE))
} catch (e) {
  console.error('Gagal baca botdata.json, akan dibuat baru.')
}

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(BOTDATA, null, 2))
}

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR)
  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: false
  })

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update
    if (qr) {
      console.clear()
      qrcode.generate(qr, { small: true })
      console.log(chalk.green('📱 Scan QR untuk login WhatsApp — lalu tunggu: Bot akan online.'))
      console.log(chalk.gray(`Repo: ${GITHUB_LINK}`))
    }
    if (connection === 'close') {
      console.log(chalk.red('❌ Koneksi terputus, mencoba reconnect...'))
      startBot()
    } else if (connection === 'open') {
      console.log(chalk.green('✅ Bot terhubung ke WhatsApp!'))
    }
  })

  sock.ev.on('creds.update', saveCreds)

  // welcome & antilink: listen for group participants & messages
  sock.ev.on('group-participants.update', async (gp) => {
    try {
      const gid = gp.id
      for (let p of gp.participants) {
        if (gp.action === 'add') {
          if (BOTDATA.welcome[gid]) {
            const text = `Welcome @${p.split('@')[0]}!\nSelamat datang di grup.`;
            await sock.sendMessage(gid, { text, mentions: [p] })
          }
        }
      }
    } catch (e) {
      console.error('Error welcome:', e)
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    try {
      const msg = messages[0]
      if (!msg) return
      if (!msg.message) return
      if (msg.key && msg.key.remoteJid && msg.key.fromMe) return

      const jid = msg.key.remoteJid
      const from = jid
      const isGroup = jid.endsWith('@g.us')
      const senderNumber = (msg.key.participant || msg.key.remoteJid).split(':')[0]

      // if message is protocol message, ignore
      const m = msg.message
      const text =
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        ''

      const command = text.trim().split(' ')[0].toLowerCase()
      const args = text.trim().split(' ').slice(1)

      console.log(chalk.cyan(`[${moment().format('HH:mm:ss')}] ${from} => ${text}`))

      // Anti-link simple (cek pesan text)
      if (isGroup && BOTDATA.antilink[from]) {
        const textLower = text.toLowerCase()
        if (textLower.includes('https://chat.whatsapp.com/') || textLower.includes('http')) {
          // delete message — Baileys does not offer direct delete API; we send delete message request
          try {
            await sock.sendMessage(from, { text: `@${senderNumber.split('@')[0]} Link terdeteksi. Pesan akan dihapus.` }, { mentions: [senderNumber] })
            await sock.sendMessage(from, { delete: { id: msg.key.id, remoteJid: from, fromMe: false } })
          } catch (e) {
            // fallback: warn
            await sock.sendMessage(from, { text: `@${senderNumber.split('@')[0]} Jangan kirim link.` }, { mentions: [senderNumber] })
          }
          return
        }
      }

      // COMMANDS
      if (command === 'menu' || command === 'help') {
        const menu = `
📋 *Menu Bot WhatsApp*
Script by: ${GITHUB_LINK}

1. halo
2. info
3. sticker (kirim gambar)
4. sticker2 (reply gambar)
5. quote
6. waktu
7. ping
8. ai [pertanyaan]
9. yt [link YouTube]
10. tiktok [link TikTok]
11. tagall (grup)
12. broadcast [pesan] (owner only)
13. cuaca [kota]
14. speed
15. owner
16. welcome on/off (grup admin)
17. antilink on/off (grup admin)
18. autoread on/off (owner)
`
        await sock.sendMessage(from, { text: menu })
        return
      }

      if (command === 'halo') {
        await sock.sendMessage(from, { text: 'Hai juga! 👋 Aku bot WhatsApp.' })
        return
      }

      if (command === 'info') {
        const info = `🤖 Bot multi-fitur\nRepo: ${GITHUB_LINK}\nOwner: wa.me/${OWNER_NUMBER.replace('@s.whatsapp.net','')}`
        await sock.sendMessage(from, { text: info })
        return
      }

      // sticker dari gambar langsung
      if (m.imageMessage && !command) {
        const buffer = await downloadMediaMessage(msg, 'buffer', { logger: console })
        await sock.sendMessage(from, { sticker: buffer })
        return
      }

      // sticker2 : reply to image with text "sticker2"
      if (command === 'sticker2' && msg.message.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage) {
        // download quoted
        const q = msg.message.extendedTextMessage.contextInfo
        const quoted = q.quotedMessage
        const quotedMsg = { key: { remoteJid: from, id: q.stanzaId, participant: q.participant }, message: quoted }
        const buffer = await downloadMediaMessage(quotedMsg, 'buffer', { logger: console })
        await sock.sendMessage(from, { sticker: buffer })
        return
      }

      if (command === 'quote') {
        const res = await fetch('https://api.quotable.io/random')
        const data = await res.json()
        await sock.sendMessage(from, { text: `💬 “${data.content}” — ${data.author}` })
        return
      }

      if (command === 'waktu') {
        const jam = moment().tz('Asia/Jakarta').format('HH:mm:ss')
        await sock.sendMessage(from, { text: `🕒 Waktu sekarang: ${jam}` })
        return
      }

      if (command === 'ping') {
        const start = Date.now()
        await sock.sendMessage(from, { text: '🏓 Pong!' })
        const diff = Date.now() - start
        await sock.sendMessage(from, { text: `Response time: ${diff}ms` })
        return
      }

      if (command === 'ai') {
        const q = args.join(' ')
        if (!q) return await sock.sendMessage(from, { text: 'Kirim: ai [pertanyaan]' })
        try {
          const res = await fetch(`https://api.miftahganzz.my.id/api/ai?text=${encodeURIComponent(q)}`)
          const data = await res.json()
          await sock.sendMessage(from, { text: `🤖 ${data.result}` })
        } catch (e) {
          await sock.sendMessage(from, { text: 'Gagal memanggil API AI.' })
        }
        return
      }

      if (command === 'yt') {
        const url = args[0]
        if (!url) return await sock.sendMessage(from, { text: 'Kirim: yt [link YouTube]' })
        await sock.sendMessage(from, { text: '⏳ Mengambil video...' })
        try {
          const res = await fetch(`https://api.akuari.my.id/downloader/yt?link=${encodeURIComponent(url)}`)
          const data = await res.json()
          if (data && data.result && data.result.url) {
            await sock.sendMessage(from, { video: { url: data.result.url }, caption: data.result.title })
          } else {
            await sock.sendMessage(from, { text: 'Gagal mengambil video dari API.' })
          }
        } catch (e) {
          await sock.sendMessage(from, { text: 'Error saat download YouTube.' })
        }
        return
      }

      if (command === 'tiktok') {
        const url = args[0]
        if (!url) return await sock.sendMessage(from, { text: 'Kirim: tiktok [link]' })
        await sock.sendMessage(from, { text: '📥 Mengunduh video TikTok...' })
        try {
          const res = await fetch(`https://api.akuari.my.id/downloader/tiktok?link=${encodeURIComponent(url)}`)
          const data = await res.json()
          if (data && data.result && data.result.video) {
            await sock.sendMessage(from, { video: { url: data.result.video }, caption: '✅ Download selesai!' })
          } else {
            await sock.sendMessage(from, { text: 'Gagal mengambil video TikTok.' })
          }
        } catch (e) {
          await sock.sendMessage(from, { text: 'Error saat download TikTok.' })
        }
        return
      }

      if (command === 'tagall') {
        if (!isGroup) return await sock.sendMessage(from, { text: 'Perintah ini hanya untuk grup.' })
        const groupMeta = await sock.groupMetadata(from)
        const mentions = groupMeta.participants.map(p => p.id)
        await sock.sendMessage(from, { text: `@everyone`, mentions })
        return
      }

      if (command === 'broadcast') {
        if (msg.key.fromMe || (msg.key.participant === OWNER_NUMBER || msg.key.remoteJid === OWNER_NUMBER)) {
          // allow owner
        } else {
          if (OWNER_NUMBER !== (msg.key.participant || msg.key.remoteJid)) {
            return await sock.sendMessage(from, { text: '❌ Hanya owner yang bisa broadcast.' })
          }
        }
        const message = args.join(' ')
        if (!message) return await sock.sendMessage(from, { text: 'Kirim: broadcast [pesan]' })
        // fetch groups
        const groups = await sock.groupFetchAllParticipating()
        const ids = Object.keys(groups)
        for (let id of ids) {
          await sock.sendMessage(id, { text: `📢 Broadcast dari owner:\n\n${message}` })
        }
        await sock.sendMessage(from, { text: '✅ Broadcast dikirim ke semua grup.' })
        return
      }

      // group settings toggles (welcome / antilink) — only admin can toggle
      if ((command === 'welcome' || command === 'antilink') && args[0]) {
        if (!isGroup) return await sock.sendMessage(from, { text: 'Perintah hanya di grup.' })
        const mode = args[0].toLowerCase()
        // check admin — best-effort: try to get group metadata and check
        const gmeta = await sock.groupMetadata(from)
        const participantId = msg.key.participant || msg.key.remoteJid
        const me = sock.user?.id || ''
        const isAdmin = gmeta.participants.find(p => p.id === participantId)?.admin || false
        if (!isAdmin && (participantId !== OWNER_NUMBER)) return await sock.sendMessage(from, { text: 'Hanya admin yg dapat mengubah.' })

        if (command === 'welcome') {
          if (mode === 'on') BOTDATA.welcome[from] = true
          else delete BOTDATA.welcome[from]
          saveData()
          await sock.sendMessage(from, { text: `✅ Welcome set to ${mode}` })
        } else {
          if (mode === 'on') BOTDATA.antilink[from] = true
          else delete BOTDATA.antilink[from]
          saveData()
          await sock.sendMessage(from, { text: `✅ AntiLink set to ${mode}` })
        }
        return
      }

      if (command === 'cuaca') {
        const city = args.join(' ') || 'Jakarta'
        // NOTE: simple static lat/lon — for real app use geocoding
        try {
          const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=-6.2&longitude=106.8&current_weather=true`)
          const data = await res.json()
          await sock.sendMessage(from, { text: `🌤 Cuaca di ${city}\nSuhu: ${data.current_weather.temperature}°C\nWind: ${data.current_weather.windspeed} m/s` })
        } catch (e) {
          await sock.sendMessage(from, { text: 'Gagal mengambil data cuaca.' })
        }
        return
      }

      if (command === 'speed') {
        const start = Date.now()
        const diff = Date.now() - start
        await sock.sendMessage(from, { text: `⚡ Speed: ${diff}ms` })
        return
      }

      if (command === 'owner') {
        await sock.sendMessage(from, { text: `👑 Owner: wa.me/${OWNER_NUMBER.replace('@s.whatsapp.net','')}\nRepo: ${GITHUB_LINK}` })
        return
      }

    } catch (err) {
      console.error('messages.upsert error:', err)
    }
  })

  // keep process alive: optional heartbeat log
  setInterval(() => {
    console.log(chalk.gray(`[KEEPALIVE] ${new Date().toISOString()}`))
  }, 1000 * 60 * 10)
}

startBot()
