OpenSCAD AI: Real-Time 3D Design Platform
This project bridges a Next.js AI Agent (the "Brain") with a Local OpenSCAD Instance (the "Hand") using Firebase Firestore as a low-latency data bus. Designed specifically for Apple Silicon (M1/M2/M3) performance.
🏗️ Architecture
Web Frontend: A Next.js app (Tailwind + Lucide) where users prompt an AI.
AI Engine: Firebase Genkit + Gemini 1.5 Pro, generating parametric OpenSCAD code.
Data Bus: Cloud Firestore updates the current_design document in real-time.
Local Bridge: A Python Sync Script on your Mac listens to Firestore and overwrites a local .scad file.
CAD Engine: OpenSCAD (Nightly Build) watches that local file and renders the 3D model instantly.
💻 Local Setup (macOS M1/M2/M3)
1. Install OpenSCAD Nightly
Run this in your terminal to get the native Apple Silicon version:
bash
brew install --cask openscad@snapshot
Use code with caution.

Optimization: Open OpenSCAD → Settings → Features → Enable manifold and lazy-union for 10x faster rendering.
2. Prepare the Bridge
Create a folder on your Desktop and initialize the sync file:
bash
mkdir ~/Desktop/AI_CAD && cd ~/Desktop/AI_CAD
touch model.scad
Use code with caution.

3. Firebase Authentication
Go to Firebase Console > Project Settings > Service Accounts.
Generate a New Private Key (JSON) for Python.
Move the file to ~/Desktop/AI_CAD/ and rename it to serviceAccountKey.json.
🐍 Sync Script (sync.py)
Save this into your AI_CAD folder. It includes an auto-stop timer to save M1 RAM and battery.
python
import firebase_admin
from firebase_admin import credentials, firestore
import time

# Configuration
KEY_PATH = "serviceAccountKey.json"
LOCAL_FILE = "model.scad"
LIMIT_MINUTES = 30 

# Initialize
cred = credentials.Certificate(KEY_PATH)
firebase_admin.initialize_app(cred)
db = firestore.client()

def on_snapshot(doc_snapshot, changes, read_time):
    for doc in doc_snapshot:
        if doc.exists:
            code = doc.to_dict().get("code", "// Initializing...")
            with open(LOCAL_FILE, "w") as f:
                f.write(code)
            print(f"✨ [{time.strftime('%H:%M:%S')}] 3D Model Synced")

# Start Listener
print(f"🚀 Sync Active. Watching Firestore for {LIMIT_MINUTES} mins...")
doc_ref = db.collection("projects").document("current_design")
doc_watch = doc_ref.on_snapshot(on_snapshot)

# Auto-Stop Safety
try:
    time.sleep(LIMIT_MINUTES * 60)
    print("🛑 Session ended. Restart sync.py for more work.")
except KeyboardInterrupt:
    print("\n👋 Manual stop.")
Use code with caution.

🛠️ Usage Workflow
Action	Command / Step
1. Start Bridge	python3 sync.py (Inside AI_CAD folder)
2. Open CAD	Open model.scad in OpenSCAD; enable Design > Auto-Reload
3. Prompt AI	Use the Next.js app to describe a part (e.g., "A 3D-printable phone stand")
4. See Result	The model updates in OpenSCAD instantly as the AI types
💰 Monetization Strategy (Tiered)
SaaS (Freemium): Browser-based WASM preview for free; Cloud STL export for Pro.
Marketplace: One-click "Order 3D Print" button (commission on manufacturing).
Enterprise (Winning Model): Private Docker/Cloud instances for corporate engineering teams.