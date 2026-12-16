import type { ResponseData } from '../transformer/types.js';

/**
 * Responses without their types, so a spec can check what a learner's actions
 * give with plain text: a value, an array for a list, and a pair as "source
 * target". How values are typed is checked in responseUtils.spec.ts.
 */
export function plainResponses(responses: ResponseData): Record<string, unknown> {
  return Object.fromEntries(Object.entries(responses).map(([identifier, typed]) => {
    if ('record' in typed) return [identifier, null];
    const isList = 'list' in typed;
    const content = isList ? typed.list : typed.base;
    if (content === null) return [identifier, null];
    const values = (isList ? Object.values(content)[0] : Object.values(content)) as unknown[];
    const plain = values.map((value) => (Array.isArray(value) ? value.join(' ') : value));
    return [identifier, isList ? plain : plain[0]];
  }));
}
