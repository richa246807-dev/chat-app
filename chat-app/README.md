# Chat App: chat aur kaam, ek hi jagah

Real-time chat app jisme group chat ke andar hi tasks banaye ja sakte hain.

## Features
- Signup aur login (JWT, bcrypt se hashed password)
- One-to-one real-time chat, typing indicator, online status, seen
- Groups: admin, members add/remove, leave group
- Task board: message se task banao, member aur deadline chuno, tick karke complete karo
- Edit, delete aur reactions (👍 ❤️ 😂)
- Photo aur file sharing (Cloudinary)
- Secret chat: one-to-one end-to-end encrypted text (ECDH + AES-GCM)
- Unread count, last message, chat search, purane messages load karna
- Profile aur password change, responsive dark UI

## Tech stack
React 18, Vite, Node.js, Express, Socket.io, MongoDB Atlas (Mongoose), JWT, bcryptjs, Cloudinary, Web Crypto API.

## Folder structure
    server/index.js      API, Socket.io, models (User, Message, Group, Task)
    client/src/main.jsx  poori UI (Landing, Auth, Chat, GroupPanel, Settings)
    client/src/secret.js secret chat ki encryption
    client/src/style.css styles

## Setup (local)
Chahiye: Node.js 18+, MongoDB Atlas cluster.

    cd server
    npm install
    cp .env.example .env     # MONGO_URI, JWT_SECRET bharo
    npm start

Naye terminal mein:

    cd client
    npm install
    npm run dev

`client/.env` (photo bhejne ke liye):

    VITE_CLOUDINARY_CLOUD=tumhara_cloud_name
    VITE_CLOUDINARY_PRESET=tumhara_unsigned_preset

http://localhost:5173 kholo. Test ke liye normal aur incognito window mein do accounts banao.

## Deploy
- Database: MongoDB Atlas (Network Access mein `0.0.0.0/0`)
- Server: Render Web Service, root `server`, build `npm install`, start `npm start`, env `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`
- Client: Vercel, root `client`, env `VITE_API_URL` (Render ka URL), `VITE_CLOUDINARY_CLOUD`, `VITE_CLOUDINARY_PRESET`
- Free Render server idle hone par so jaata hai, pehli baar load hone mein ek minute lag sakta hai.

## Known limits
- Secret chat sirf text aur one-to-one mein hai. Doosre device par ya browser data saaf hone par purane secret messages nahi khulte.
- Audio/video call aur profile photo abhi nahi hain.
