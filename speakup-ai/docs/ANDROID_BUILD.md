# The Android app

SpeakUp uses native speech recognition, which Expo Go does not contain, so you build the app once. After that you only rebuild when native packages change.

The app asks for your server's address on first start. To build it in, set `EXPO_PUBLIC_API_URL=https://speakup.example.com` before building.

## In the cloud, without installing Android tools

Needs a free [Expo account](https://expo.dev/signup). Your source code is uploaded to Expo for the build.

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli build --platform android --profile preview
```

Open the link it prints on your phone and install the APK.

## On your own computer

Install [Android Studio](https://developer.android.com/studio) (it brings the Android SDK) and JDK 17, and set `ANDROID_HOME`. With only a newer JDK, Gradle downloads 17 by itself, if your network allows it.

```bash
cd apps/mobile
npx expo prebuild --platform android      # creates the android folder
cd android
./gradlew assembleRelease                 # on Windows: gradlew assembleRelease
adb install app/build/outputs/apk/release/app-release.apk
```

This APK is signed with a test key. That is fine for your own phone. For Google Play, use the `production` profile in the cloud build, or [your own signing key](https://reactnative.dev/docs/signed-apk-android).

## While developing

```bash
npm run dev:api                                     # from speakup-ai
cd apps/mobile && npx expo run:android              # phone connected with USB debugging on
```

## Connecting to your server

- Same Wi-Fi: enter the computer's address and port, such as `192.168.1.20:4000`. Allow port 4000 in its firewall.
- Plain `http://` is allowed so that a server at home works. For a build you give to other people, set `SPEAKUP_REQUIRE_HTTPS=true` first. The `production` profile already does.

## Android behaviour worth knowing

- Live captions while recording need Android 13 or newer and an installed speech service. Without them the app records normally and shows your words after you finish.
- If you refused the microphone twice, Android stops asking. The app then offers a button to its settings page.
