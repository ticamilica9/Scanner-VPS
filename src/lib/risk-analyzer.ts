import type { DiscoveredPort, CredResult, Risk } from './types';

export function analyzeRisks(ports: DiscoveredPort[], credResults?: CredResult[]): Risk[] {
  const risks: Risk[] = [];
  const credMap = new Map<string, CredResult>();
  if (credResults) {
    for (const c of credResults) {
      credMap.set(`${c.service}:${c.port}`, c);
    }
  }

  const RISK_RULES: Array<{ port: number; service: string; level: Risk['level']; message: string; condition?: (p: DiscoveredPort) => boolean }> = [
    { port: 22, service: 'ssh', level: 'low', message: 'SSH detected — ensure key-only authentication' },
    { port: 22, service: 'ssh', level: 'critical', message: 'SSH with weak credentials!', condition: () => credMap.get('ssh:22')?.status === 'vulnerable' },
    { port: 3389, service: 'rdp', level: 'medium', message: 'RDP open — restrict via firewall' },
    { port: 3306, service: 'mysql', level: 'high', message: 'MySQL exposed to internet' },
    { port: 3306, service: 'mysql', level: 'critical', message: 'MySQL with weak/no password!', condition: () => credMap.get('mysql:3306')?.status === 'vulnerable' },
    { port: 5432, service: 'postgresql', level: 'high', message: 'PostgreSQL exposed to internet' },
    { port: 6379, service: 'redis', level: 'critical', message: 'Redis without AUTH — anyone can read/write data' },
    { port: 27017, service: 'mongodb', level: 'critical', message: 'MongoDB without authentication' },
    { port: 21, service: 'ftp', level: 'medium', message: 'FTP open — use SFTP instead' },
    { port: 21, service: 'ftp', level: 'critical', message: 'FTP anonymous login enabled!', condition: () => credMap.get('ftp:21')?.status === 'vulnerable' },
    { port: 23, service: 'telnet', level: 'critical', message: 'Telnet — plaintext protocol, disable immediately' },
    { port: 9200, service: 'elasticsearch', level: 'high', message: 'Elasticsearch — often unauthenticated' },
    { port: 11211, service: 'memcached', level: 'high', message: 'Memcached — no auth by default' },
    { port: 25, service: 'smtp', level: 'medium', message: 'SMTP — check for open relay' },
    { port: 161, service: 'snmp', level: 'medium', message: 'SNMP — information disclosure risk' },
    { port: 11434, service: 'ollama', level: 'critical', message: 'Ollama API unprotected — anyone can use models' },
    { port: 8000, service: 'vllm', level: 'high', message: 'vLLM inference server exposed' },
    { port: 1234, service: 'lm-studio', level: 'medium', message: 'LM Studio exposed to network' },
    { port: 7860, service: 'automatic1111', level: 'medium', message: 'Stable Diffusion WebUI API exposed' },
    { port: 3000, service: 'open-webui', level: 'critical', message: 'Open WebUI — chat interface without auth' },
    { port: 8188, service: 'comfyui', level: 'medium', message: 'ComfyUI workflow API exposed' },
    { port: 5000, service: 'koboldcpp', level: 'medium', message: 'KoboldCPP local LLM API exposed' },
  ];

  for (const port of ports) {
    if (port.state !== 'open') continue;

    for (const rule of RISK_RULES) {
      if (rule.port === port.port || rule.service.toLowerCase() === port.service.toLowerCase()) {
        if (rule.condition && !rule.condition(port)) continue;
        if (!rule.condition) {
          // Skip credential-based rules if no matching cred found
          const credKey = `${rule.service}:${rule.port}`;
          if (rule.level === 'critical' && rule.message.includes('credentials') && !credMap.has(credKey)) continue;
          if (rule.level === 'critical' && rule.message.includes('anonymous') && !credMap.has(credKey)) continue;
          if (rule.level === 'critical' && rule.message.includes('password') && credMap.get(credKey)?.status !== 'vulnerable') continue;
        }
        risks.push({
          port: port.port,
          service: rule.service,
          level: rule.message.includes('weak credentials') || rule.message.includes('anonymous') || rule.message.includes('without') ? 'critical' : rule.level,
          message: rule.message,
        });
      }
    }
  }

  return risks;
}
