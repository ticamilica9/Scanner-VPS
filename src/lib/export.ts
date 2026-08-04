import { getScan, listScans, listDiscoveries } from './db';

export function exportJSON(scanIds: string[]): string {
  const scans = scanIds.map(id => {
    const scan = getScan(id);
    if (!scan) return null;
    return {
      ...scan,
      ports: scan.ports_json ? JSON.parse(scan.ports_json) : [],
      risks: scan.risks_json ? JSON.parse(scan.risks_json) : [],
      credResults: scan.cred_results_json ? JSON.parse(scan.cred_results_json) : [],
    };
  }).filter(Boolean);
  return JSON.stringify(scans, null, 2);
}

export function exportCSV(scanIds: string[]): string {
  const headers = ['ID', 'Target', 'Port Range', 'Status', 'Open Ports', 'Risks', 'Duration (ms)', 'Created At'];
  const rows = [headers.join(',')];

  for (const id of scanIds) {
    const scan = getScan(id);
    if (!scan) continue;
    const ports = scan.ports_json ? JSON.parse(scan.ports_json) : [];
    const risks = scan.risks_json ? JSON.parse(scan.risks_json) : [];
    rows.push([
      scan.id,
      `"${scan.target}"`,
      scan.port_range,
      scan.status,
      ports.length,
      risks.filter((r: any) => r.level === 'critical').length,
      scan.duration_ms || '',
      scan.created_at,
    ].join(','));
  }

  return rows.join('\n');
}
