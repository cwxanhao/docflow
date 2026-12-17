const express = require('express');
const router = express.Router();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const randomDelay = () => 100 + Math.floor(Math.random() * 500); // 100~500ms

// 模拟下游文档服务，仅本地演示用：?slow=1 延迟 5s，?fail=1 返回 500
router.get('/overview', async (req, res) => {
    await sleep(req.query.slow === '1' ? 5000 : randomDelay());
    if (req.query.fail === '1') {
        return res.status(500).json({ message: 'overview 服务抖动' });
    }
    res.json({
        docId: 'default',
        title: 'DocFlow 使用手册',
        blockCount: 12,
        status: '已发布',
        updatedAt: '2026-12-20 10:00:00',
    });
});

router.get('/recent', async (req, res) => {
    await sleep(req.query.slow === '1' ? 5000 : randomDelay());
    if (req.query.fail === '1') {
        return res.status(500).json({ message: 'recent 服务抖动' });
    }
    res.json({
        total: 2,
        items: [
            { id: 'default', title: 'DocFlow 使用手册', updatedAt: '2026-12-20 10:00:00' },
            { id: 'draft-2', title: '版本发布说明', updatedAt: '2026-12-18 16:30:00' },
        ],
    });
});

router.get('/templates', async (req, res) => {
    await sleep(req.query.slow === '1' ? 5000 : randomDelay());
    if (req.query.fail === '1') {
        return res.status(500).json({ message: 'templates 服务抖动' });
    }
    res.json({
        items: [
            { id: 1, name: '产品需求文档', description: '背景、目标、方案与验收标准' },
            { id: 2, name: '接口设计文档', description: '接口清单、字段说明与错误码' },
            { id: 3, name: '会议纪要', description: '议题、结论与待办事项' },
        ],
    });
});

module.exports = router;
