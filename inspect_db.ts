import { prisma } from "./lib/db";
import * as dotenv from "dotenv";
import * as path from "path";

// Load env variables
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function run() {
  console.log("=== Conversations ===");
  const convs = await prisma.conversation.findMany({
    include: {
      messages: {
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });

  for (const c of convs) {
    console.log(`Conv ID: ${c.id}`);
    console.log(`Title: ${c.title}`);
    console.log(`Model: ${c.model}`);
    console.log(`Active Branch: ${c.activeBranchId}`);
    console.log(`Messages (last 5):`);
    for (const m of c.messages) {
      console.log(`  - [${m.role}] ${m.id}: content="${m.content.slice(0, 60)}", status=${m.status}, parts=${JSON.stringify(m.parts)}`);
    }
    console.log("-------------------");
  }
}

run().catch(console.error).finally(() => prisma.$disconnect());
