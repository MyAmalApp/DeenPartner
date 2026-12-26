# DeenPartner - version 0.2

One Expo / React Native codebase for Android and iOS.

## Run it
1. Install Node.js 22 or newer on a computer.
2. In this folder: `npm install`, then `npx expo start`.
3. Android: connect a phone by USB (USB debugging on) or start an emulator, then press `a`.
4. iPhone: scan the QR code with Expo Go. If Expo Go says SDK 58 is not supported, use a Mac with Xcode (`npx expo run:ios`) or an EAS development build.

## Build for the stores
`npx eas-cli@latest build -p android` or `-p ios` (needs a free Expo account).
Publishing needs a Google Play developer account and an Apple Developer account.
Change `com.example.deenpartner` in app.json to your own ID first.

## Included
Istighfar, Durood and Zikr counters (targets, undo, custom amounts), Salah checklist,
Quran position (surah picker) and pages, daily planner with repeat routines and reflection,
Nafl prayers and fasting, good deeds, dark mode, streak and 7-day history,
English and Bangla, export and delete. All data stays on the phone.

Competition tab: friends leaderboard using shared score codes (self-reported), periods and milestones.

## Turn on groups
1. In Supabase, open SQL Editor, paste all of `supabase/final.sql` and run it. It replaces the other .sql files.
2. Authentication > Sign In / Providers: turn on "Allow anonymous sign-ins".
3. Create a file named `.env` here:
   EXPO_PUBLIC_SUPABASE_URL=your Project URL
   EXPO_PUBLIC_SUPABASE_KEY=your publishable key
4. Restart `npx expo start`.

A group account lives on one phone: reinstalling creates a new one.
Scores are self-reported. Turn on CAPTCHA and check rate limits before a public launch.

## Not built yet
Accounts, sync, live rooms, groups, competitions, learning content, reminders,
Quran text and admin dashboard.

## Before release
Have a qualified scholar check the Arabic text and the Bangla wording.

Group and Family rankings, and country flags: run supabase/update.sql once. It erases nothing.
