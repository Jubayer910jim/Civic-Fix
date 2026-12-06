# Civic Fix Citizen for Android

This is the React Native + Expo citizen app. It calls the existing Civic Fix Express API; it does not connect directly to MySQL.

## Run on an Android emulator

1. Start the Civic Fix backend from the repository root with `npm start`. Keep XAMPP/MySQL running as well.
2. In this folder, copy `.env.example` to `.env.local`. The example uses `http://10.0.2.2:3000`, which reaches the host computer from the standard Android emulator.
3. Install dependencies with `npm ci`.
4. Start Expo with `npx expo start` and open the project in a compatible Expo Go app, or use an Expo development build.

## Run on a physical Android phone

The phone and computer must be on the same Wi-Fi network. Set `EXPO_PUBLIC_API_BASE_URL` in `.env.local` to the computer's LAN IPv4 address, for example `http://192.168.1.20:3000`. Start the backend and allow Node.js through Windows Firewall for private networks. Do not use `10.0.2.2` on a physical phone.

The app enables local HTTP for development. For a public or production build, host the API over HTTPS and set the URL to that HTTPS address.

## Build an installable APK without Android Studio

Expo Application Services can build Android binaries in the cloud. Create or sign in to an Expo account, run `npx eas-cli build:configure`, then run `npx eas-cli build --platform android --profile preview`. The `preview` profile is set up to produce an installable APK. A build uses the API URL configured at build time. Cloud builds require an Expo account; local Android Studio/SDK is not needed.

## Notes

- Citizen login and registration use a native bearer token stored with Expo SecureStore because React Native cookie handling is not reliable for this session flow.
- The backend keeps native app tokens in memory for 24 hours. Restarting the backend invalidates active app tokens; users can sign in again.
- Phone registration and email + OTP registration are supported. Google sign-in is not included in this first native version.
- Nearby reports use OpenStreetMap tiles via Leaflet in a native WebView and require internet access.
- Citizen report activity notifications (submission, status changes, and comments on your reports) need the root `civic_fix_notifications_migration.sql` applied to the `civic_fix` database. The app uses sound-enabled Android notifications and an in-app notification center.
- Expo Go supports local notifications only. Remote alerts while the app is in the background require an Expo development build, an Expo project ID, and Android FCM credentials. See the [Expo push notification setup](https://docs.expo.dev/push-notifications/push-notifications-setup/) before building.
