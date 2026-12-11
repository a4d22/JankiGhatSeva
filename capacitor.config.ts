import type { CapacitorConfig } from "@capacitor/cli";

// The Android app is a native shell that loads the Next.js app from a server.
//
// Set CAP_SERVER_URL before `npx cap sync`:
//   - Android emulator talking to the PC:  http://10.0.2.2:3000   (default)
//   - Real phone on the same Wi-Fi:         http://192.168.1.29:3000  (your PC's LAN IP)
//   - Release build / Play Store:           https://<your-amplify-domain>
const serverUrl = process.env.CAP_SERVER_URL || "http://10.0.2.2:3000";

const config: CapacitorConfig = {
  appId: "com.jankinivas.ghatseva",
  appName: "Janki Ghat Seva",
  // Fallback page only. The app loads serverUrl, so this folder is not normally shown.
  webDir: "www",
  server: {
    url: serverUrl,
    // Plain HTTP is only allowed for local development servers.
    cleartext: serverUrl.startsWith("http://"),
    androidScheme: "https",
  },
  android: {
    backgroundColor: "#FAFAF9",
  },
};

export default config;
