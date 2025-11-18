import express from 'express';
import fetch from 'node-fetch';

const app = express();
app.use(express.json());

// 简单鉴权（用你自己设的 API_KEY）
app.use((req, res, next) => {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!process.env.API_KEY || token !== process.env.API_KEY) return res.status(401).json({ error: 'unauthorized' });
  next();
});

// 把小程序传来的上下文拼成中文提示词
function buildPrompt({ word, pos, style, phrases = [], synonyms = [], example = '' }) {
  const ctxParts = [];
  if (pos) ctxParts.push(`词性：${pos}`);
  if (phrases.length) ctxParts.push(`短语：${phrases.join('；')}`);
  if (synonyms.length) ctxParts.push(`近义词：${synonyms.join('、')}`);
  if (example) ctxParts.push(`例句：${example}`);
  const ctx = ctxParts.join('；') || '无额外上下文';

  return [
    `你是英语学习的中文记忆法生成器，只输出一句简短中文记忆法，不输出解释与推理。`,
    `风格：${style || '简洁专业；有趣但不过度'}`,
    `若能用词根/词缀或读音联想则优先；没有就形象/场景联想或简短口诀；尽量提到常见搭配；避免错误拆分词尾。`,
    `输出语言：中文；长度：尽量短；只给最终记忆法。`,
    `目标词：${word}`,
    `上下文：${ctx}`
  ].join('\n');
}

// 主路由：生成记忆法
app.post('/mnemonic', async (req, res) => {
  try {
    const { word, pos, style, phrases, synonyms, example } = req.body || {};
    if (!word) return res.status(400).json({ error: 'word_required' });
    const prompt = buildPrompt({ word, pos, style, phrases, synonyms, example });

    // DeepSeek 云 API（按官方文档设置 endpoint 和字段）
    const resp = await fetch(process.env.DEEPSEEK_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7
      })
    });

    const data = await resp.json();
    const out =
      (data?.choices?.[0]?.message?.content || '') ||
      (data?.text || '') ||
      (data?.content || '');
    const text = (out || '').trim();
    if (!text) return res.status(500).json({ error: 'empty' });

    return res.json({ text });
  } catch (e) {
    return res.status(500).json({ error: 'server_error' });
  }
});

app.get('/', (_, res) => res.json({ ok: true }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('mnemonic server running on ' + port));
