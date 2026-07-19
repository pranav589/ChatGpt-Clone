# ☕ ChaiGPT

ChaiGPT is a premium, full-stack ChatGPT clone built with Next.js App Router, the Vercel AI SDK, Prisma, and PostgreSQL. It features real-time chat streaming, authentication, database persistence, and advanced **chat branching/message versioning** (allowing users to edit past messages and fork/switch conversations).

---

## ✨ Features

- **💬 Real-Time Streaming**: Instant, responsive AI chat interfaces utilizing the Vercel AI SDK.
- **🌿 Chat Branching & Versioning**: Edit any past message to create a new branch of conversation. Switch between sibling message variations and explore different paths.
- **🔐 User Authentication**: Secured with **Clerk Auth** for private user accounts and synchronized database user profiles.
- **🗄 Persistent Storage**: Structured database schema managed via **Prisma ORM** running on **PostgreSQL**.
- **🎨 Premium Dark UI**: Elegant dark mode interface with micro-interactions built using **Tailwind CSS**, **shadcn/ui**, and **Base UI**.
- **📈 Markdown & Visualization**: Rich output rendering including markdown tables, code syntax highlighting, math equations (LaTeX), and dynamic **Mermaid.js** diagrams using Streamdown.
- **🔍 Web Search Capabilities**: Integrated with **Tavily Search** for real-time web querying and context enrichment.

---

## 🛠 Tech Stack

- **Framework**: [Next.js](https://nextjs.org/) (App Router, Turbopack)
- **AI Engine**: [Vercel AI SDK](https://sdk.vercel.ai/docs) (OpenAI & Mistral integrations)
- **Database ORM**: [Prisma](https://www.prisma.io/) with `@prisma/adapter-pg`
- **Database**: PostgreSQL
- **Authentication**: [Clerk](https://clerk.com/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) & [shadcn/ui](https://ui.shadcn.com/)
- **Markdown Parser**: [Streamdown](https://github.com/streamdown) (with Mermaid, Math, CJK, and Code blocks support)
- **State Management & Fetching**: [React Query (TanStack Query)](https://tanstack.com/query/latest)

---

## 🚀 Getting Started

### Prerequisites

Make sure you have [Bun](https://bun.sh/) (recommended) or [Node.js](https://nodejs.org/) installed.

### 1. Clone the Repository

```bash
git clone https://github.com/pranav589/ChatGpt-Clone.git
cd ChatGpt-Clone/chai-gpt-build
```

### 2. Install Dependencies

```bash
bun install
# or: npm install
```

### 3. Environment Variables Setup

Create a `.env.local` file in the root directory and add the following:

```env
# Database Configuration
DATABASE_URL="postgresql://user:password@localhost:5432/chaigpt?schema=public"

# Clerk Authentication Keys
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in

# AI Model Provider Keys
OPENAI_API_KEY=sk-proj-...
MISTRAL_API_KEY=...

# Tavily Web Search Key
TAVILY_API_KEY=tvly-...
```

### 4. Database Migrations & Client Generation

Run the Prisma migrations to set up your PostgreSQL database schema and generate the client code:

```bash
# Apply migrations and create database tables
bunx prisma migrate dev

# Generate the type-safe Prisma client
bunx prisma generate
```

### 5. Start the Development Server

```bash
bun run dev
# or: npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser to start chatting!

---

## 📂 Database Schema Overview

The relational structure of ChaiGPT supports dynamic conversation versioning:

```mermaid
erDiagram
    User ||--o{ Conversation : creates
    Conversation ||--o{ Message : contains
    Conversation ||--o{ Branch : has
    Conversation |o--o| Branch : activeBranch
    Branch ||--o{ Message : groups
    Message ||--o{ Branch : forks
```

- **`User`**: Tracks Clerk profiles.
- **`Conversation`**: The main chat thread, containing system prompts, pinned/archived states, and mapping to an `activeBranchId`.
- **`Branch`**: Represents a thread path fork. Points to the parent `Message` it was forked from.
- **`Message`**: Stores roles (`user`, `assistant`, `system`, `tool`), content, rich message parts (JSON), and the associated `branchId`.

---

## 🚢 Deployment

ChaiGPT can be deployed to platforms like [Vercel](https://vercel.com).

### Important Custom Prisma Setup
Since the Prisma client is configured to output to a custom location (`lib/generated/prisma`), make sure your build command compiles correctly:

1. Update the **Build Command** in your Vercel/CI/CD project settings:
   ```bash
   prisma generate && next build
   ```
2. Set up all required environment variables in your hosting provider's dashboard.

---

## 📄 License

This project is open-source and available under the [MIT License](LICENSE).
