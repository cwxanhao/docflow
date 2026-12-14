import { WorkspacePanel } from '../components/WorkspacePanel'
import { TemplatesPanel } from '../components/TemplatesPanel'
import { AiStream } from '../components/AiStream'

export default function WorkspacePage() {
    return (
        <div style={{ padding: 20, maxWidth: 720, margin: '40px auto', display: 'grid', gap: 24 }}>
            <h2>工作台</h2>
            <WorkspacePanel />
            <TemplatesPanel />
            <section>
                <h3>AI 文档摘要</h3>
                <AiStream />
            </section>
        </div>
    )
}
