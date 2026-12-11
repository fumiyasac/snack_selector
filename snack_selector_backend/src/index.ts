import { PrismaClient } from '@prisma/client';
import { createApp } from './app';
import { AnthropicConciergeLlm } from './concierge/anthropic_llm';

const prisma = new PrismaClient();
const PORT = process.env.PORT || 3000;

// ANTHROPIC_API_KEY が設定されていればLLMを注入する。
// 未設定でもサーバー自体は通常どおり起動し、/api/concierge は 503 を返す。
const apiKey = process.env.ANTHROPIC_API_KEY;
const conciergeLlm = apiKey
  ? new AnthropicConciergeLlm({
      apiKey,
      model: process.env.ANTHROPIC_MODEL || undefined,
    })
  : undefined;

if (!apiKey) {
  console.warn(
    '[concierge] ANTHROPIC_API_KEY が未設定のため /api/concierge は 503 を返します'
  );
}

const app = createApp(prisma, { conciergeLlm });

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
