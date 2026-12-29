# Syncode – Real-time Collaborative Code Editor

Write, share and run code together: live editing, cursor tracking, rooms and execution in 7 languages.

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-4ea94b?style=for-the-badge&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-black?style=for-the-badge&logo=socketdotio&badgeColor=010101)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![AWS](https://img.shields.io/badge/AWS_EC2-232F3E?style=for-the-badge)

## Live Demo

- App: https://syncode-v2.vercel.app
- API: https://syncode-api.duckdns.org

## Screenshots

### Real-time collaboration
![Two users editing the same room with live cursors](docs/images/collaboration.png)

### Code execution
![Code and its output in the editor](docs/images/execution.png)

### Home and rooms
![Home screen with create and join room options](docs/images/home.png)

## Features

- **Real-time collaboration** with Socket.IO: shared editor, live cursors and a room activity timeline
- **Rooms** joined by invite link or room code, open to registered users and guests
- **Code execution** for JavaScript, TypeScript, Python, C, C++, Java and Go
- **Authentication** with JWT in HTTP-only cookies, plus password reset by email (Resend)
- **Monaco Editor**, with a UI built using shadcn/ui and Framer Motion

## Architecture

```mermaid
flowchart TD
    subgraph Browser["User's browser (React app, hosted on Vercel)"]
        UI["Monaco editor and room UI"]
        WW["Sandboxed iframe + Web Worker<br/>JS, TS, Python (Pyodide)"]
        UI -->|run| WW
    end

    subgraph EC2["AWS EC2 (Docker Compose)"]
        C["Caddy<br/>HTTPS reverse proxy"]
        B["Backend<br/>Express + Socket.IO"]
        P["Piston sandbox<br/>C, C++, Java, Go"]
        C --> B
        B -->|queued runs| P
    end

    UI <-->|REST and WebSocket| C
    B --> DB[("MongoDB Atlas")]
    B --> M["Resend<br/>password reset email"]
```

## Code Execution and Safety

- JavaScript, TypeScript and Python run in the user's browser, so their code never reaches the server.
- C, C++, Java and Go run in a self-hosted [Piston](https://github.com/engineer-man/piston) sandbox with networking disabled and limits on time, memory, processes and output.
- Server runs are queued (1 running, 3 waiting), limited to one per room, and rate limited.
- Authentication routes are rate limited.
- Piston is not exposed to the internet.

## Tech Stack

| Area | Tools |
|---|---|
| Frontend | React, Vite, React Router, Axios, Socket.IO Client, Monaco Editor, shadcn/ui, Framer Motion |
| Backend | Node.js, Express, Socket.IO, JWT, bcrypt |
| Database | MongoDB Atlas |
| Infrastructure | Docker, Docker Compose, Caddy, AWS EC2, Vercel |

## Run Locally

Requires Node.js and Docker.

1. Copy `backend/.env.example` to `backend/.env` and fill in the values.
2. Start the backend and Piston from the repo root:
   ```bash
   docker compose up -d --build
   ```
3. Install the compilers (first time only), repeating for `java` 15.0.2 and `go` 1.16.2:
   ```bash
   curl -X POST http://127.0.0.1:2000/api/v2/packages -H "Content-Type: application/json" -d '{"language":"gcc","version":"10.2.0"}'
   ```
4. Set `VITE_API_URL=http://localhost:4000` in `frontend/.env`, then:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Deployment

The backend, Caddy and Piston run on EC2 with:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

## Known Limitations

- Concurrent edits to the same text are resolved as "last write wins". Conflict-free editing with Yjs is planned.

## Author

Developed by **[sujalsoni19](https://github.com/sujalsoni19)**
