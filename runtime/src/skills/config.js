import { setStoredConfig } from '../store.js';

/**
 * Compatibility shim for QQ Agent's per-skill config writer. The ported
 * runtime only ever writes to `bili-live`.
 */
export function setSkillConfig(skillId, patch) {
  if (skillId !== 'bili-live') return;
  setStoredConfig(patch || {});
}
