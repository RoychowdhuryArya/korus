// Vercel entry point. To run Korus on your own computer, use `npm start` (server/index.js).
import 'express';
import { createApp } from './server/app.js';

export default await createApp();
