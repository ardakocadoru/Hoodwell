const recordId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function notificationTarget(data: unknown) {
  if (!data || typeof data !== 'object') return null;
  const { type, id, problemId } = data as Record<string, unknown>;
  if (type !== 'problem' && type !== 'resolution' && type !== 'outage') return null;
  const value = type === 'resolution' ? problemId : id;
  if (typeof value !== 'string' || !recordId.test(value)) return null;
  const pathname = type === 'outage' ? '/outage/[id]' : '/problem/[id]';
  return { pathname, params: { id: value } } as const;
}
