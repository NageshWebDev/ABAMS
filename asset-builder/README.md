Asset Builder

A frontend-first asset creation and management concept built with Next.js, TypeScript, React, Tailwind CSS, and Zustand.

The goal is to create a lightweight alternative to traditional enterprise asset management workflows such as AEM, focused on creating, organizing, editing, previewing, and exporting marketing assets.

Overview

Asset Builder provides a visual editor where users can create different types of assets and manage their content as independent layers.

Supported asset types:

Email
Flyer
Banner
Infographic

Each asset can contain multiple elements such as:

Text
Images
Buttons
Backgrounds
Multiple overlapping layers

The editor is designed around a canvas + layers + properties model.

Current Architecture
Asset Builder
│
├── Asset Type
│   ├── Email
│   ├── Flyer
│   ├── Banner
│   └── Infographic
│
├── Builder
│   │
│   ├── Editor Toolbar
│   │
│   ├── Layers Panel
│   │
│   ├── Canvas
│   │   ├── Background
│   │   ├── Image
│   │   ├── Text
│   │   └── Button
│   │
│   └── Properties Panel
│
└── Export
    ├── HTML
    ├── PNG
    ├── JPG
    └── Other formats

Tech Stack
Frontend
Next.js
React
TypeScript
Tailwind CSS
State Management
Zustand
Drag &