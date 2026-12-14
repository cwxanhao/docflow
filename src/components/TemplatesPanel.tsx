import { useEffect, useState } from 'react';
import { http } from '../api/http';

interface TemplateItem {
  id: number;
  name: string;
  description: string;
}

export function TemplatesPanel() {
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [stale, setStale] = useState(false);
  const [source, setSource] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    http.get('/templates')
      .then(r => {
        setItems(r.data.data.items ?? []);
        setStale(!!r.data.data.stale);
        setSource(r.data.data.source ?? '');
      })
      .catch(e => setErr(e.response?.data?.message || '请求失败'));
  }, []);

  return (
    <section>
      <h3>文档模板</h3>
      {err && <p style={{ color: 'red' }}>{err}</p>}
      {stale && (
        <p style={{ color: '#d97706', fontSize: 13 }}>
          ⚠️ 模板服务暂不可用，当前展示缓存数据（source: {source}）
        </p>
      )}
      <ul>
        {items.map(item => (
          <li key={item.id}>{item.name}{item.description ? `　${item.description}` : ''}</li>
        ))}
      </ul>
    </section>
  );
}
