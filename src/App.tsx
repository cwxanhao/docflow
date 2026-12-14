import type { ReactNode } from 'react';
import {
    BrowserRouter,
    Routes,
    Route,
    Link,
    Navigate,
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { LoginPage } from './pages/LoginPage';
import DocsPage from './pages/DocsPage';
import WorkspacePage from './pages/WorkspacePage';

interface LocalRoute {
    path: string;
    element: ReactNode;
    hideNav?: boolean;
}

// 本地扩展路由约定：src/local/*.tsx 导出 localRoute，该目录不进 git。
// 目录不存在时 glob 结果为空，不影响构建。
const localRoutes: LocalRoute[] = Object.values(
    import.meta.glob<{ localRoute?: LocalRoute }>('./local/*.tsx', { eager: true })
).flatMap((mod) => (mod.localRoute ? [mod.localRoute] : []));

/** 路由守卫：没 token 就踢回 /login，并记住来源 */
function RequireAuth({children}: {children: React.ReactNode}) {
    const location = useLocation();
    const token = localStorage.getItem('token');
    if (!token) {
        return <Navigate to='/login' replace state={{ from: location.pathname }} />;
    }
    return <>{children}</>;
}

function AboutPage() {
  return (
    <div style={{ padding: 20 }}>
      <h2>关于 DocFlow</h2>
      <p>DocFlow 是一个在线文档编辑与流式摘要的全栈演示项目：React SPA → Node BFF → MySQL / Redis → Go 聚合服务。</p>
    </div>
  );
}

/** 导航栏：显示登录态 + 退出 */
function Nav() {
    const navigate = useNavigate();
    const location = useLocation();
    const username = localStorage.getItem('username');
    const hidden =
        location.pathname === '/login' ||
        location.pathname.startsWith('/docs') ||
        localRoutes.some((route) => route.hideNav && location.pathname.startsWith(route.path));

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        navigate('/login', {replace: true});
    };

    if (hidden) return null;
    return (
        <nav
            style={{
                padding: 20,
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                borderBottom: '1px solid #eee',
            }}
        >
            <Link to='/docs'>文档</Link>
            <Link to='/workspace'>工作台</Link>
            <Link to='/about'>关于</Link>
            <span style={{ marginLeft: 'auto', fontSize: 13, color: '#666' }}>
                {username ? `👤 ${username}` : ''}
            </span>
            {username && (
                <button onClick={logout} style={{ fontSize: 12 }}>退出</button>
            )}
        </nav>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <Nav />
            <Routes>
                <Route path='/login' element={<LoginPage/>}/>
                <Route path='/docs' element={<DocsPage/>}/>
                <Route
                    path='/workspace'
                    element={
                        <RequireAuth>
                            <WorkspacePage/>
                        </RequireAuth>
                    }
                />
                <Route
                    path='/about'
                    element={
                        <RequireAuth>
                            <AboutPage/>
                        </RequireAuth>
                    }
                />
                {localRoutes.map((route) => (
                    <Route key={route.path} path={route.path} element={route.element}/>
                ))}
                <Route path='/' element={<Navigate to='/docs' replace />} />
                {/* 兜底：未知路径回首页 */}
                <Route path="*" element={<Navigate to='/docs' replace />} />
            </Routes>
        </BrowserRouter>
    );
}
