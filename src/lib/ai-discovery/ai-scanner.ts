import type { AIAPIResult, ValidatedKey } from '../types';

interface AIEndpoint {
  service: string;
  type: AIAPIResult['type'];
  paths: string[];
  defaultPort: number;
  detectionHeaders?: Record<string, string>;
  responseSignature?: string;
}

const AI_ENDPOINTS: AIEndpoint[] = [
  { service: 'Ollama', type: 'llm', paths: ['/api/tags', '/api/generate'], defaultPort: 11434 },
  { service: 'OpenAI API', type: 'proxy', paths: ['/v1/models', '/v1/chat/completions'], defaultPort: 443,
    detectionHeaders: { 'Authorization': 'Bearer test' } },
  { service: 'Anthropic API', type: 'proxy', paths: ['/v1/messages'], defaultPort: 443,
    detectionHeaders: { 'x-api-key': 'test', 'anthropic-version': '2023-06-01' } },
  { service: 'vLLM', type: 'inference-server', paths: ['/v1/models', '/health'], defaultPort: 8000 },
  { service: 'LocalAI', type: 'llm', paths: ['/v1/models'], defaultPort: 8080 },
  { service: 'LM Studio', type: 'llm', paths: ['/v1/models'], defaultPort: 1234 },
  { service: 'Text Generation WebUI', type: 'llm', paths: ['/v1/models', '/api/v1/model'], defaultPort: 7860 },
  { service: 'Jan', type: 'llm', paths: ['/v1/models'], defaultPort: 1337 },
  { service: 'KoboldCPP', type: 'llm', paths: ['/api/v1/model'], defaultPort: 5001 },
  { service: 'TabbyAPI', type: 'inference-server', paths: ['/v1/models'], defaultPort: 5000 },
  { service: 'HuggingFace TGI', type: 'inference-server', paths: ['/info', '/generate'], defaultPort: 8080 },
  { service: 'ComfyUI', type: 'workflow', paths: ['/prompt', '/queue'], defaultPort: 8188 },
  { service: 'Automatic1111 SD', type: 'image-gen', paths: ['/sdapi/v1/sd-models'], defaultPort: 7860 },
  { service: 'Open WebUI', type: 'llm', paths: ['/api/models'], defaultPort: 3000 },
  { service: 'NVIDIA Triton', type: 'inference-server', paths: ['/v2/models'], defaultPort: 8000 },
  { service: 'LiteLLM', type: 'proxy', paths: ['/v1/models'], defaultPort: 4000 },
];

export async function scanForAIAPIs(ip: string, port: number, ssl: boolean): Promise<AIAPIResult[]> {
  const protocol = ssl ? 'https' : 'http';
  const results: AIAPIResult[] = [];

  for (const endpoint of AI_ENDPOINTS) {
    // Only probe endpoints whose default port matches or if port is 80/443/8080 (common web)
    if (endpoint.defaultPort !== port && ![80, 443, 8080, 3000, 8000].includes(port)) continue;

    for (const path of endpoint.paths) {
      try {
        const url = `${protocol}://${ip}:${port}${path}`;
        const response = await fetch(url, {
          method: 'GET',
          headers: endpoint.detectionHeaders || {},
          signal: AbortSignal.timeout(5000),
        });

        const text = await response.text().catch(() => '');
        const isAI = detectAIResponse(endpoint.service, response.status, text);

        if (isAI) {
          const status: AIAPIResult['status'] = response.status === 401 || response.status === 403
            ? 'protected'
            : 'unprotected';

          let models: string[] | undefined;
          if (status === 'unprotected') {
            models = await tryListModels(ip, port, protocol, endpoint.service, path);
          }

          let exposesKeys = false;
          if (status === 'unprotected') {
            exposesKeys = await checkForExposedKeys(text, ip, port, protocol);
          }

          results.push({
            service: endpoint.service,
            type: endpoint.type,
            endpoint: url,
            status,
            models,
            hasAPIs: true,
            exposesKeys,
            risk: status === 'unprotected' ? 'critical' : (status === 'protected' ? 'low' : 'medium'),
          });
          break; // Found this service, move to next
        }
      } catch {
        // Endpoint not reachable, try next
      }
    }
  }

  return results;
}

function detectAIResponse(service: string, status: number, body: string): boolean {
  // OpenAI-compatible responses have specific JSON structures
  if (body.includes('"object":"list"') && body.includes('"data"')) return true;
  if (body.includes('"object":"model"')) return true;
  if (body.includes('"ollama_version"')) return true; // Newer Ollama
  if (body.includes('"models"') && body.includes('"name"')) return true;
  if (body.includes('"sd_model_checkpoint"')) return true; // A1111
  if (body.includes('"sha256"') && body.includes('"model_id"')) return true; // TGI

  // Ollama specific
  if (service === 'Ollama' && status === 200 && body.startsWith('{')) return true;
  // vLLM health check
  if (service === 'vLLM' && status === 200) return true;
  // Anthropic returns specific error format even without key
  if (service === 'Anthropic API' && (status === 401 || status === 403) && body.includes('"type":"error"')) return true;
  // OpenAI returns auth error format
  if (service === 'OpenAI API' && (status === 401 || status === 403) && body.includes('"error"')) return true;

  return false;
}

async function tryListModels(ip: string, port: number, protocol: string, service: string, basePath: string): Promise<string[] | undefined> {
  const modelPaths = ['/v1/models', '/api/tags', '/sdapi/v1/sd-models', '/api/models', '/v2/models'];
  for (const mp of modelPaths) {
    try {
      const url = `${protocol}://${ip}:${port}${mp}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      if (data?.data && Array.isArray(data.data)) {
        return data.data.map((m: any) => m.id || m.name || m.model || JSON.stringify(m)).slice(0, 20);
      }
      if (data?.models && Array.isArray(data.models)) {
        return data.models.map((m: any) => m.name || m.model || m.id || JSON.stringify(m)).slice(0, 20);
      }
    } catch { continue; }
  }
  return undefined;
}

async function checkForExposedKeys(body: string, ip: string, port: number, protocol: string): Promise<boolean> {
  // Also check common env paths for exposed keys
  const envPaths = ['/.env', '/.env.local', '/.env.production'];
  for (const envPath of envPaths) {
    try {
      const res = await fetch(`${protocol}://${ip}:${port}${envPath}`, {
        signal: AbortSignal.timeout(3000),
      });
      const text = await res.text();
      if (text.includes('OPENAI_API_KEY') || text.includes('ANTHROPIC_API_KEY') ||
          text.includes('sk-') || text.includes('sk-ant-')) {
        return true;
      }
    } catch { continue; }
  }
  return false;
}

export function extractAndValidateKeys(response: string): ValidatedKey[] {
  const keys: ValidatedKey[] = [];
  const patterns: Array<{ regex: RegExp; service: string }> = [
    { regex: /sk-[A-Za-z0-9]{32,}/g, service: 'openai' },
    { regex: /sk-ant-[A-Za-z0-9]{32,}/g, service: 'anthropic' },
    { regex: /hf_[A-Za-z0-9]{32,}/g, service: 'huggingface' },
    { regex: /AIza[A-Za-z0-9_-]{32,}/g, service: 'gemini' },
    { regex: /r8_[A-Za-z0-9]{32,}/g, service: 'replicate' },
  ];

  for (const { regex, service } of patterns) {
    let match;
    while ((match = regex.exec(response)) !== null) {
      const fullKey = match[0];
      const masked = fullKey.slice(0, 7) + '...' + fullKey.slice(-4);
      keys.push({ key: masked, service, valid: false }); // Not validated live
    }
  }

  return keys;
}
