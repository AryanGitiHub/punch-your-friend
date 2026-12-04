# Punch Your Friend - Retro Arcade Edition

A playful, fictional arcade clicker built with React + Vite.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite (usually http://localhost:5173).

## Production build
```bash
npm run build
npm run preview
```

## Features
- Upload a target photo (image files up to 8 MB)
- 60-second arcade round
- Punch counter, combo meter and high score saved in local storage
- Synthesized arcade sound effects with mute control
- Comic impact words, screen flash and target shake
- Responsive layout for desktop and mobile

The uploaded photo stays in the browser; it is not uploaded to a server.


## Deploy to Vercel

1. Push this project folder to a GitHub repository.
2. Sign in at https://vercel.com and choose **Add New → Project**.
3. Import the GitHub repository.
4. Vercel should detect Vite. Confirm:
   - Build command: `npm run build`
   - Output directory: `dist`
5. Select **Deploy**.

The supplied photo is included as `public/friend.jpg` and appears as the default target. The photo is served as part of the website's public assets, so anyone who can access the deployed site can view it. Get your friend's permission before publishing their photo. They can also replace it using the in-game upload button.
