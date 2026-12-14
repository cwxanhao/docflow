import { useEffect, useState } from 'react';
import { http } from '../api/http';

interface WorkspaceData {
  degraded?: string[];
  overview?: { title?: string; blockCount?: number; status?: string; updatedAt?: string };
  recent?: { total?: number; items?: { id: string; title: string; updatedAt?: string }[] };
}

export function WorkspacePanel() {
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    http.get('/workspace')
      .then(r => setData(r.data.data))
      .catch(e => setErr(e.response?.data?.message || '请求失败'));
  }, []);

  if (err) return <p>加载失败：{err}</p>;
  if (!data) return <p>加载中...</p>;

  const degraded = data.degraded ?? [];
  const items = data.recent?.items ?? [];
  return (
    <div>
      {degraded.length > 0 && (
        <p style={{ color: '#c60' }}>部分数据暂不可用：{degraded.join('、')}</p>
      )}
      <h3>文档概览</h3>
      <p>
        {data.overview
          ? `${data.overview.title ?? '暂无'}　共 ${data.overview.blockCount ?? 0} 个段落　${data.overview.status ?? ''}`
          : '暂无'}
      </p>
      <h3>最近更新</h3>
      {items.length ? (
        <ul>
          {items.map(item => (
            <li key={item.id}>{item.title}{item.updatedAt ? `　${item.updatedAt}` : ''}</li>
          ))}
        </ul>
      ) : (
        <p>暂无</p>
      )}
    </div>
  );
}
