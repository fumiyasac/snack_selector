import { PrismaClient } from '@prisma/client';
import { createApp } from './app';

const prisma = new PrismaClient();
const PORT = process.env.PORT || 3000;

const app = createApp(prisma);

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
