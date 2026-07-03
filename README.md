# Quantum Hardware Web

A dark, glowing, no-quantum-PhD-required frontend for running real circuits on IBM Quantum hardware.

This is the visual frontend for [quantum-hardware-mcp](https://github.com/Lokesh-2025/quantum-hardware-mcp) — an MCP server that exposes live IBM Quantum device data and job control to AI assistants. This repo wraps that server's tools in a Next.js UI (Grover's Search, VQE chemistry, live backend comparison, a circuit playground with a pre-flight checker, and job history) via a thin FastAPI layer, so you don't need an MCP client to use it.

Everything here talks to real quantum hardware — no simulated data standing in anywhere a "Run" button appears, except where explicitly labeled (the VQE simulator option).

## How it works

```
Browser → Next.js API routes → FastAPI (in quantum-hardware-mcp) → server.py tools → IBM Quantum
```

## Running it locally

You'll need both repos, since this one has no quantum logic of its own — it's a thin client on top of `quantum-hardware-mcp`.

**1. Clone both repos**

```bash
git clone https://github.com/Lokesh-2025/quantum-hardware-mcp.git
git clone https://github.com/Lokesh-2025/quantum-hardware-web.git
```

**2. Set up `quantum-hardware-mcp`**

Add a `.env` file in `quantum-hardware-mcp/` with:

```
IBM_QUANTUM_TOKEN=your_ibm_quantum_token_here
API_SECRET=any_random_string_you_pick
```

Get an IBM Quantum token at [quantum.ibm.com/account](https://quantum.ibm.com/account). `API_SECRET` is a shared secret between this repo and the FastAPI wrapper — it can be any string you generate yourself (e.g. `openssl rand -hex 32`).

Install dependencies and start the API:

```bash
cd quantum-hardware-mcp
pip install -r requirements.txt
uvicorn api:app --port 8000
```

**3. Set up `quantum-hardware-web`**

Add a `.env.local` file in `quantum-hardware-web/` with:

```
QUANTUM_API_URL=http://localhost:8000
API_SECRET=same_value_as_above
```

Install dependencies and start the dev server:

```bash
cd quantum-hardware-web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Bring your own IBM token

Pasting your own IBM Quantum token into the settings button in the navbar runs your jobs against your own account/quota instead of the server's shared token. It's kept in memory for that browser tab only — never written to disk, never sent anywhere except your own requests.
