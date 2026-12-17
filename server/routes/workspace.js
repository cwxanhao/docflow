const express = require('express');
const {fetchWithTimeout} = require('../lib/fetchWithTimeout');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const { appErr, CODES } = require('../lib/errors');

const router = express.Router();
const BASE = 'http://localhost:3000/internal';
const TIMEOUT = 2000;

function callInternal(path) {
    return fetchWithTimeout(`${BASE}${path}`, {}, TIMEOUT)
        .then(r => {
            if (!r.ok) throw new Error(`${path} ${r.status}`);
            return r.json();
        })
}

router.get('/workspace', auth, rateLimit, async (req, res, next) => {
    const [overviewR, recentR] = await Promise.allSettled([
        callInternal(`/overview${req.query.overview || ''}`),
        callInternal(`/recent${req.query.recent || ''}`)
    ])

    const degraded = [];
    let overview = null;
    let recent = null;

    if (overviewR.status === 'fulfilled') {
        const v = overviewR.value;
        overview = {
            title: v.title,
            blockCount: v.blockCount,
            status: v.status,
            updatedAt: v.updatedAt,
        };
    } else  {
        degraded.push('overview');
        req.log.warn({downstream: 'overview', reason: String(overviewR.reason)}, 'downstream failed');
    }

    if (recentR.status === 'fulfilled') {
        const v = recentR.value;
        recent = { total: v.total, items: v.items };
    } else  {
        degraded.push('recent');
        req.log.warn({downstream: 'recent', reason: String(recentR.reason)}, 'downstream failed');
    }

    if (!overview && !recent) {
        return next(appErr(CODES.UPSTREAM_DOWN));
    }
    res.json({
        code: 0,
        message: degraded.length ? '部分数据暂不可用' : 'ok',
        traceId: req.traceId,
        data: { overview, recent, degraded, degradedCount: degraded.length },
    })
})

module.exports = router;
