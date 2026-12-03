const express = require('express');
const os = require('os');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const notesRouter = require('./routes/notes');
const authRouter = require('./routes/auth');
const requireAuth = require('./middleware/auth');

mongoose.set('sanitizeFilter', true);

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.json({
    message: 'Xin chào từ đám mây!',
    host: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    cpus: os.cpus().length,
    memoryGB: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
    uptimeSec: Math.round(os.uptime()),
    time: new Date().toISOString()
  });
});

app.use('/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 }), authRouter);
app.use('/notes', requireAuth, notesRouter);

app.use((err, req, res, next) => {
  const clientError = ['ValidationError', 'CastError'].includes(err.name)
    || err.name === 'MulterError'
    || (Number.isInteger(err.status) && err.status >= 400 && err.status < 500);
  if (!clientError) console.error(err);
  res.status(clientError ? 400 : 500).json({ error: err.message });
});

module.exports = app;
