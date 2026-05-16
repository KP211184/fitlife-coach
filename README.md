# FitLife Coach 🏋️

Dein persönlicher Fitness- & Gesundheitscoach als PWA.

## Features
- Gewicht, Ernährung & Bewegung tracken
- KI-Coach (Claude) für Motivation & Tipps
- Badges, Level & Wochen-Challenges
- Foto-Erkennung von Mahlzeiten
- PWA — installierbar auf dem Handy

## Tech Stack
- React + Vite
- Supabase (Auth + Datenbank)
- Claude API (KI-Coach + Essens-Erkennung)
- PWA mit Service Worker

## Setup
```bash
npm install
npm run dev
```

Environment Variables in `.env`:
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```
