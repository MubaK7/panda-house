import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);
const { app } = await createApp();

app.listen(PORT, () => {
  console.log(`Panda House API server running at http://localhost:${PORT}`);
});
