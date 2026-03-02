# Citizen Reporter App

A **cross-platform mobile app** built with **Cordova** and **Firebase**, allowing citizens to report incidents (e.g., accidents, fighting, rioting) and view reports submitted by themselves or others. The app includes **camera capture, geolocation, push notifications**, and **user authentication**.

---

## Features

1. **User Authentication**
   - Register and login using email/password.
   - Logout functionality.
2. **Add Incident**
   - Capture incident photo using device camera.
   - Automatically capture geolocation (latitude & longitude).
   - Select incident category (Accident, Fighting, Rioting).
   - Submit incident to Firebase Firestore and Storage.
3. **View All Incidents**
   - Display all incidents in real-time with image, description, category, location, and timestamp.
4. **My Reports**
   - Display only incidents submitted by the logged-in user.
5. **Push Notifications**
   - All users subscribed to `allUsers` topic.
   - Receive notifications whenever a new incident is reported (via Firebase Cloud Messaging).

---

## Project Structure

citizenApp/
├─ www/
│ ├─ index.html # Login/Register
│ ├─ dashboard.html # Navigation Dashboard
│ ├─ add.html # Add New Incident
│ ├─ incidents.html # View All Incidents
│ ├─ myreports.html # View My Reports
│ ├─ style.css # App styles
│ ├─ js/
│ │ └─ app.js # Firebase and App logic
├─ config.xml # Cordova configuration



---

## Setup Instructions

### 1. Install Cordova
Make sure Node.js and npm are installed, then run:

```bash
npm install -g cordova


### 2. Create and Setup Project

cordova create citizenApp com.yourname.citizen CitizenReporter
cd citizenApp
cordova platform add android
cordova plugin add cordova-plugin-camera
cordova plugin add cordova-plugin-geolocation
cordova plugin add cordova-plugin-device
cordova plugin add cordova-plugin-firebasex


3. Add App Files

Replace the www folder with the provided files:

HTML: index.html, dashboard.html, add.html, incidents.html, myreports.html

CSS: style.css

JS: js/app.js



4. Firebase Configuration

Create a Firebase project.

Enable Authentication → Email/Password.

Enable Cloud Firestore.

Enable Firebase Storage.

Enable Firebase Cloud Messaging.

Replace the firebaseConfig in app.js with your project credentials:


const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "XXXXXXX",
  appId: "XXXXXXX"}


  5. Build and Test
  cordova build android
APK will be at platforms/android/app/build/outputs/apk/debug/app-debug.apk

Install on Android device or emulator.

Test:

Registration & login

Adding incidents (photo + location)

Viewing all incidents

Viewing My Reports

Push notifications via Firebase Console (topic: allUsers)


### Author

Chinwe Martins
Cross-platform Mobile App Development Test
