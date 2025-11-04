# wa-bot-pro

WhatsApp Bot multi fitur (Termux) menggunakan Baileys.

## Fitur
- Auto-reply (halo, menu)
- Sticker maker (dari gambar / reply)
- YouTube & TikTok downloader (via public API)
- AI chat (via public/free API)
- Quotes random
- Waktu (timezone Asia/Jakarta)
- Tagall, broadcast, owner info
- Toggle welcome / antilink feature (simple)
- dan lainnya

## Instalasi (Termux)
```bash
pkg update && pkg upgrade -y
pkg install nodejs git ffmpeg imagemagick -y
git clone https://github.com/AyamKecil/wa-bot-pro.git
cd wa-bot-pro
npm install
node index.js
