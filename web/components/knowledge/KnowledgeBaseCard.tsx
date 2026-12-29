// Knowledge base catalog card.
// and components/ui/resource-tile.tsx using authentic Ada icon assets.
import creatorIcon from '../../assets/knowledge/creator.svg'
import enterpriseCardIcon from '../../assets/knowledge/enterprise-card.png'
import enterpriseIcon from '../../assets/knowledge/enterprise.svg'
import personalCardIcon from '../../assets/knowledge/personal-card.png'
import personalIcon from '../../assets/knowledge/personal.svg'
import { visibilityLabel, type KnowledgeBaseSummary } from '../../lib/knowledge.ts'

function KnowledgeMaskIcon({ src, size = 14 }: { src: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="ada-kb-mask-icon"
      style={{
        width: size,
        height: size,
        maskImage: `url(${JSON.stringify(src)})`,
        WebkitMaskImage: `url(${JSON.stringify(src)})`,
      }}
    />
  )
}

export function KnowledgeBaseCard({
  kb,
  onOpen,
}: {
  kb: KnowledgeBaseSummary
  onOpen: (kbName: string) => void
}) {
  const enterprise = kb.Visibility === 'TENANT'
  const official = kb.Visibility === 'OFFICIAL' || kb.KnowledgeBaseType === 'OFFICIAL'
  const title = kb.DisplayName || kb.Name
  const creator = kb.CreatedBy || '-'
  const description = kb.Description?.trim()
    || (kb.KnowledgeBaseType === 'PERSONAL_DEFAULT'
      ? '你的默认个人语义知识库，沉淀日常分析口径、笔记与上传资料。'
      : enterprise
        ? '面向团队共享的企业语义知识库，统一管理业务口径与数据模型。'
        : '沉淀你的业务文档、规则和分析资料，供智能体回答时引用。')

  return (
    <article className="ada-resource-tile" data-slot="knowledge-base-card">
      <button
        type="button"
        className="ada-resource-tile-hit"
        aria-label={title}
        title={`${title}\n${description}`}
        onClick={() => onOpen(kb.Name)}
      />
      <div className="ada-resource-tile-head">
        <img
          aria-hidden="true"
          src={enterprise || official ? enterpriseCardIcon : personalCardIcon}
          alt=""
          className={`ada-resource-tile-icon${enterprise || official ? ' is-opaque-card' : ''}`}
        />
      </div>
      <div className="ada-resource-tile-body">
        <span className="ada-resource-tile-title" title={title}>{title}</span>
        <span className="ada-resource-tile-desc" title={description}>{description}</span>
      </div>
      <div className="ada-resource-tile-footer" data-slot="knowledge-base-metadata">
        <span className={`ada-kb-meta-pill${official ? ' official' : ''}`}>
          <KnowledgeMaskIcon src={enterprise || official ? enterpriseIcon : personalIcon} size={14} />
          <span>{visibilityLabel(kb.Visibility)}</span>
        </span>
        {enterprise && (
          <>
            <span aria-hidden="true" className="ada-kb-footer-sep" />
            <span className="ada-kb-creator" title={`创建者: ${creator}`}>
              <span aria-hidden="true" className="ada-kb-creator-dot">
                <KnowledgeMaskIcon src={creatorIcon} size={11} />
              </span>
              <span className="truncate">{creator}</span>
            </span>
          </>
        )}
      </div>
    </article>
  )
}
