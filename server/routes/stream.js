const express = require('express');
const jwt = require('jsonwebtoken');
const { CODES, appErr } = require('../lib/errors');
const { SECRET } = require('../config');
const { clearTimeout } = require('node:timers');

const router = express.Router();

async function* mockStream(topic, signal) {
  const reply = `《${topic}》内容摘要：本文档主要介绍文档的编辑与保存流程、工作台聚合能力以及服务端治理策略，重点说明并发保存时的版本校验与上游异常时的降级处理。`;
  let i = 0;
  while (i < reply.length) {
    const size = 3 + Math.floor(Math.random() * 3);
    const delta = reply.slice(i, i + size);
    i += size;
    await new Promise(r => setTimeout(r, 150 + Math.random() * 150));
    if (signal?.aborted) return;
    yield delta;
  }
}

router.get('/stream', async (req, res) => {
    const { token, prompt = '当前文档' } = req.query;
    if (!token) {
        const e = appErr(CODES.NO_TOKEN);
        return res.status(e.http).json({ code: e.code, message: e.message, traceId: req.traceId, data: null });
    }

    try {
        jwt.verify(token, SECRET);
    } catch (error) {
        const spec = error.name === 'TokenExpiredError' ? CODES.TOKEN_EXPIRED : CODES.BAD_SIGN;
        const e = appErr(spec);
        return res.status(e.http).json({ code: e.code, message: e.message, traceId: req.traceId, data: null }); 
    }

    const ac = new AbortController();
    res.on('close', () => {
        if (!res.writableEnded) {
            ac.abort();
            req.log.info('client aborted');
        }
    })

    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
    })
    res.flushHeaders?.();


    const ping = setInterval(() => {
        if (!res.writableEnded) res.write(': ping\n\n');
    }, 15000);

    try {
        for await(const delta of mockStream(prompt, ac.signal)) {
            if (ac.signal.aborted) break;
            if (req.destroyed) break;
            req.log.info({delta, at: Date.now() }, 'chunk sent')
            res.write(`data: ${JSON.stringify({ delta, t: Date.now() })}\n\n`);
        }
        res.write('event: done\ndata: [DONE]\n\n');
    } catch (error) {
        res.write(`event: error\ndata: ${JSON.stringify({ message: '上游异常' })}\n\n`);
    } finally {
        clearInterval(ping);
        res.end();
    }
})

module.exports = router;