export const DEFAULT_WORDLIST = [
  'root:root', 'root:toor', 'root:admin', 'root:password', 'root:123456', 'root:changeme',
  'admin:admin', 'admin:password', 'admin:12345678', 'admin:administrator', 'admin:changeme',
  'guest:guest', 'test:test', 'user:user', 'user:password', 'user:123456',
  'postgres:postgres', 'pi:raspberry', 'ubuntu:ubuntu', 'debian:temppwd',
  'mysql:mysql', 'oracle:oracle', 'admin:admin123',
];

export function parseWordlist(custom?: string): string[] {
  const base = [...DEFAULT_WORDLIST];
  if (custom) {
    const extra = custom.split('\n').map(l => l.trim()).filter(Boolean);
    base.push(...extra);
  }
  return base;
}
