# Access Vault

Door Access & Control Management System — eSSL Access Vault jaisa dashboard, apka apna, apne C3-460 controllers ke saath.

**Features:**
- Login/password based dashboard (JWT auth), roles: admin / operator / viewer
- Doors add/manage — kisi bhi C3-460 ke 4 channels ko doors ke roop mein map karein
- Remote unlock button
- People & card management, door-wise permissions
- Live event log (WebSocket se real-time swipe/alarm/remote-open updates)
- Kisi bhi device se responsive web UI (phone/tablet/laptop)

---

## 1. Architecture — cloud vs C3-460 (zaroor padhein)

Aapne cloud hosting choose ki hai, isliye ek important cheez samajhna zaroori hai:

C3-460 panel aapke factory ke LAN mein hai. Cloud server (internet par) us LAN mein **seedha ghus nahi sakta**, jab tak factory firewall mein inbound port na khola jaye (jo generally risky/mushkil hota hai).

Iska solution ye system **do tarike** se deta hai:

**Option A — ADMS/Push mode (recommended for cloud):**
Panel khud OUTBOUND request bhejta hai server ko (`/iclock/cdata`, `/iclock/getrequest` endpoints already bane hain). Ye wahi tarika hai jo ZKBioSecurity/eSSL Access Vault use karta hai jab aap "Cloud Server" mode set karte hain panel ki settings mein. Isme factory firewall mein kuch bhi kholne ki zaroorat nahi.
- Panel settings mein Server Address = aapka cloud backend ka domain, Server Port = 443/80 set karein.
- **Important:** Exact command string jo remote-door-open ke liye panel accept karta hai (`src/routes/device.js` mein `queueCommand`) firmware ke hisaab se thoda alag ho sakta hai. Aapne pehle dwaar-server session mein C3-460 se already communication establish kiya tha — wahi verified command format is file mein daal dena best rahega.

**Option B — Direct LAN mode:**
Agar backend ko kabhi factory LAN ke andar (ya VPN se) chalayenge, to `src/controllers/c3460Client.js` seedha TCP se panel se baat karta hai (port 4370). Isme bhi command codes ko apne panel ke SDK docs se verify kar lein — ye ek standard C3-protocol frame structure follow karta hai lekin exact command IDs firmware-specific ho sakte hain.

Dono modes code mein already switch-hone-layak bana diye gaye hain (`mode: 'auto' | 'lan' | 'adms'` — `POST /api/doors/:id/open`).

---

## 2. Local setup (test karne ke liye)

```bash
# 1. Repo clone/copy karein, phir:
cd access-vault/backend
cp .env.example .env
# .env mein DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD zaroor badlein

npm install
npm run migrate     # tables banayega + admin user seed karega
npm run dev          # http://localhost:4000 par chalu ho jayega
```

Browser mein `http://localhost:4000` kholein → login karein (`.env` mein set kiya gaya ADMIN_USERNAME/ADMIN_PASSWORD).

### Docker se (aasan tarika — DB + backend dono ek saath)

```bash
docker compose up -d --build
docker compose exec backend npm run migrate
```

---

## 3. GitHub par push karna

```bash
cd access-vault
git init
git add .
git commit -m "Access Vault - initial version"
git branch -M main
git remote add origin https://github.com/<aapka-username>/access-vault.git
git push -u origin main
```

`.env` file **kabhi commit na karein** — ye `.gitignore` mein already exclude hai. Sirf `.env.example` GitHub par jayega.

---

## 4. Cloud pe deploy karna (internet se access ke liye)

Sabse aasan free/low-cost options:

**Render.com** (recommended, sabse simple):
1. GitHub repo ko Render se connect karein
2. "New Web Service" → repo select karein → Root directory: `backend`, Build: `npm install`, Start: `npm start`
3. "New PostgreSQL" database bhi Render pe bana lein, uska Internal Database URL copy karke backend ke environment variables mein `DATABASE_URL` set karein, `PGSSL=true`
4. Baaki saare `.env.example` wale variables (`JWT_SECRET`, `ADMIN_USERNAME`, etc.) Render ke Environment tab mein daal dein
5. Deploy hone ke baad ek baar "Shell" se `npm run migrate` chala dein (ya Render's "Job" feature se)
6. Render aapko ek URL dega jaise `https://access-vault.onrender.com` — ye kisi bhi device se khulega

**Railway.app** bhi isi tarah kaam karta hai (Postgres + Node service dono ek click mein).

Deploy hone ke baad, C3-460 panel ki settings mein Server Address is URL ka domain daal dein (Option A upar dekhein).

---

## 5. First login ke baad

1. Login karein admin credentials se
2. **Controllers** tab mein apna C3-460 add karein (name, IP, serial number)
3. **Doors** tab mein us controller ke channels (1-4) ko doors ka naam de kar add karein
4. **People & Cards** mein employees add karein
5. Dashboard se hi doors remotely unlock kar sakte hain, aur live event log dikhega

---

## 6. Security notes

- Pehli login ke baad turant admin password badal lein
- `JWT_SECRET` ek strong random string rakhein (kabhi default mat chodein)
- Production mein `CORS_ORIGIN` ko `*` se apne actual domain pe restrict kar dein
