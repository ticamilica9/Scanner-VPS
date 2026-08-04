import type { DiscoveredPort } from '../types';

export type HostClass = 'web_server' | 'database' | 'ssh_only' | 'admin_panel' | 'ai_service' | 'iot_device' | 'unknown';

export interface ClassifiedTarget {
  ip: string;
  classification: HostClass;
  tags: string[];
}

export function classifyTarget(ip: string, ports: DiscoveredPort[]): ClassifiedTarget {
  const openPorts = ports.filter(p => p.state === 'open');
  const portNumbers = new Set(openPorts.map(p => p.port));
  const tags: string[] = [];
  const aiPorts = [11434, 8000, 8001, 1234, 1337, 5001, 7860, 8188, 3000, 4000, 5000];
  const hasAI = openPorts.some(p => aiPorts.includes(p.port));
  if (hasAI) tags.push('ai/llm');
  const adminVersions = ['cpanel', 'plesk', 'phpmyadmin', 'webmin', 'vesta', 'directadmin'];
  if (openPorts.some(p => adminVersions.some(v => p.version.toLowerCase().includes(v)))) { tags.push('admin_panel'); }
  const dbPorts = [3306, 5432, 27017, 6379, 9200, 11211];
  if (openPorts.some(p => dbPorts.includes(p.port))) { tags.push('database'); }
  if (portNumbers.has(80) || portNumbers.has(443) || portNumbers.has(8080) || portNumbers.has(8443)) { tags.push('web_server'); }
  if (portNumbers.size === 1 && portNumbers.has(22)) { tags.push('ssh_only'); }
  let classification: HostClass = 'unknown';
  if (hasAI) classification = 'ai_service';
  else if (tags.includes('admin_panel')) classification = 'admin_panel';
  else if (tags.includes('database') && !tags.includes('web_server')) classification = 'database';
  else if (tags.includes('web_server')) classification = 'web_server';
  else if (tags.includes('ssh_only')) classification = 'ssh_only';
  return { ip, classification, tags };
}
