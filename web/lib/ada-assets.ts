// UI-only static Vite imports for local Ada visual assets (CSP img-src 'self' data: compliant).
// Do NOT import this module from pure Node-tested modules.
import type { AgentLogoIdentity } from './agent-logo.ts'

import mascotAda from '../assets/agents/avatars/ada.png'
import mascotCustom from '../assets/agents/avatars/custom.png'
import mascotDataAnalysis from '../assets/agents/avatars/data-analysis.png'
import mascotDataEngineering from '../assets/agents/avatars/data-engineering.png'
import mascotDataGovernance from '../assets/agents/avatars/data-governance.png'
import mascotOperations from '../assets/agents/avatars/operations.png'
import mascotRealtimeWarehouse from '../assets/agents/avatars/realtime-warehouse.png'
import mascotSearchAnalysis from '../assets/agents/avatars/search-analysis.png'
import mascotSemanticModeling from '../assets/agents/avatars/semantic-modeling.png'
import mascotSolutionAdvisor from '../assets/agents/avatars/solution-advisor.png'
import mascotStreamingData from '../assets/agents/avatars/streaming-data.png'

import idTextureBlue from '../assets/agents/identity-card-texture-blue.png'
import idTextureGreen from '../assets/agents/identity-card-texture-green.png'
import idTextureOrange from '../assets/agents/identity-card-texture-orange.png'
import idLanyardClasp from '../assets/agents/identity-lanyard-clasp.png'
import idDataAnalysisSvg from '../assets/agents/identity-data-analysis.svg'
import resTextureGreen from '../assets/agents/resource-card-texture-green.png'
import resTextureOrange from '../assets/agents/resource-card-texture-orange.png'

import brandLockupPng from '../assets/brand/brand-ada-lockup.png'
import headerRegion from '../assets/brand/header-region.svg'

/** Matches Ada's illustrated full-bleed mascot avatars (public/agents/avatars/composer/*.png). */
export function agentMascotUrl(agent: AgentLogoIdentity): string {
  const identity = `${agent.name} ${agent.displayName ?? ''}`.toLocaleLowerCase()
  if (/data[-_ ]?analy|数据分析/.test(identity)) return mascotDataAnalysis
  if (/governance|治理/.test(identity)) return mascotDataGovernance
  if (/ops|sla|alert|运维|告警/.test(identity)) return mascotOperations
  if (/holo|starrocks|realtime|实时/.test(identity)) return mascotRealtimeWarehouse
  if (/flink|stream|流计算/.test(identity)) return mascotStreamingData
  if (/elastic|opensearch|search|搜索/.test(identity)) return mascotSearchAnalysis
  if (/semantic|knowledge|语义|知识/.test(identity)) return mascotSemanticModeling
  if (/advisor|solution|方案|咨询/.test(identity)) return mascotSolutionAdvisor
  if (/dataworks|maxcompute|max-compute|emr|dlf|数仓/.test(identity)) return mascotDataEngineering
  if (/ada[-_ ]?assistant|ada[-_ ]?super|^ada$/.test(agent.name.toLocaleLowerCase()) || agent.official) return mascotAda
  return mascotCustom
}

export function agentMascotBgVar(agent: AgentLogoIdentity): string {
  const identity = `${agent.name} ${agent.displayName ?? ''}`.toLocaleLowerCase()
  if (/data[-_ ]?analy|数据分析/.test(identity)) return 'var(--aw-home-deck-art-blue)'
  if (/governance|治理/.test(identity)) return 'var(--aw-home-deck-art-sage)'
  if (/ops|sla|alert|运维|告警/.test(identity)) return 'var(--aw-home-deck-art-cyan)'
  if (/ada[-_ ]?assistant|ada[-_ ]?super|^ada$/.test(agent.name.toLocaleLowerCase()) || agent.official) return 'var(--aw-home-deck-art-violet)'
  return 'var(--aw-home-deck-art-green)'
}

export const IDENTITY_CARD_TEXTURES = {
  blue: idTextureBlue,
  green: idTextureGreen,
  orange: idTextureOrange,
} as const

export const RESOURCE_CARD_TEXTURES = {
  green: resTextureGreen,
  orange: resTextureOrange,
} as const

export const IDENTITY_LANYARD_CLASP = idLanyardClasp
export const IDENTITY_DATA_ANALYSIS_ICON = idDataAnalysisSvg

export const BRAND_LOCKUP_PNG = brandLockupPng
export const HEADER_REGION_URL = headerRegion
