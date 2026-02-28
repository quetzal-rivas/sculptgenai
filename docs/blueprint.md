# **App Name**: SculptGen AI

## Core Features:

- User Authentication: Secure user sign-up and login via Firebase Authentication to manage projects and access features.
- AI-Powered SCAD Generation: Receive natural language prompts and use Gemini via a Genkit flow to generate OpenSCAD code. The generated code is streamed in real-time to the user.
- Interactive Code Editor: A feature-rich code editor (Monaco or similar) for viewing and editing the AI-generated OpenSCAD code.
- Real-time 3D Preview: Display a dynamic 3D visualization of the OpenSCAD model in a canvas, updated automatically when code changes, powered by Three.js.
- WebAssembly OpenSCAD Engine: Run the OpenSCAD rendering engine (openscad-wasm) within a dedicated Web Worker to ensure a responsive user interface during 3D model generation.
- Project Metadata Storage: Save and retrieve project metadata, including generated OpenSCAD code, user prompts, and settings, using Firestore.
- 3D Model Export: Enable users to export their generated 3D models in standard formats like STL and render high-resolution PNG images of the preview.
- Local OpenSCAD Sync: Synchronize generated OpenSCAD code with a local desktop OpenSCAD instance using a Python watcher script and Firestore for real-time updates.

## Style Guidelines:

- Primary color: A sophisticated, deep violet (#7D65E8) reflecting digital innovation and creativity. This will be used for interactive elements and key information.
- Background color: A very dark, almost black hue with a hint of the primary violet (#16141D) for a modern, focused workspace feel that minimizes eye strain.
- Accent color: A vibrant, clear blue (#6B9CFF) to highlight crucial actions, notifications, and interactive states, ensuring high visibility against the dark background.
- Interface and Headline Font: 'Inter' (sans-serif) for its modern, clean, and highly readable qualities, suitable for a technical and precise application.
- Code Font: 'Source Code Pro' (monospace sans-serif) specifically for displaying OpenSCAD code within the editor, ensuring clarity and proper alignment.
- Utilize Lucide React for crisp, scalable vector icons that maintain a clean and consistent modern aesthetic across the application.
- Employ a structured, modular layout adhering to the Atomic Design pattern, ensuring clear separation of code editor, 3D preview, and control panels for an intuitive workflow.
- Implement subtle loading animations and transition effects, especially for WASM engine initialization and code streaming, to provide user feedback without distraction.