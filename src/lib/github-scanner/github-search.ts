import { Octokit } from '@octokit/rest';
import type { GitHubFinding } from '../types';
import { extractAndValidateKeys } from '../ai-discovery/ai-scanner';

const BUILT_IN_QUERIES: Record<string, string[]> = {
  'api-keys': [
    '"OPENAI_API_KEY" "sk-"',
    '"ANTHROPIC_API_KEY" "sk-ant-"',
    '"HUGGINGFACE_API_KEY" "hf_"',
    '"GEMINI_API_KEY" "AIza"',
  ],
  'cloud-keys': [
    '"AWS_ACCESS_KEY_ID" "AKIA"',
    '"GOOGLE_APPLICATION_CREDENTIALS"',
    '"AZURE_CLIENT_SECRET"',
  ],
  'stripe': [
    '"sk_live_"',
    '"stripe_secret"',
  ],
  'databases': [
    '"postgres://" "password"',
    '"mysql://" "password"',
    '"mongodb+srv://" "password"',
    '"redis://" "password"',
  ],
  'private-keys': [
    '"-----BEGIN RSA PRIVATE KEY-----"',
    '"-----BEGIN OPENSSH PRIVATE KEY-----"',
  ],
  'env-files': [
    'filename:.env "OPENAI_API_KEY"',
    'filename:.env.local',
    'filename:credentials.json',
  ],
  'webhooks': [
    '"hooks.slack.com/services/"',
    '"discord.com/api/webhooks/"',
  ],
  'jwt': [
    '"JWT_SECRET="',
    '"NEXTAUTH_SECRET="',
    '"AUTH_SECRET="',
  ],
  'smtp': [
    '"SMTP_HOST="',
    '"MAIL_PASSWORD="',
  ],
};

export async function searchGitHub(options: {
  query?: string;
  patterns?: 'all' | 'api-keys' | 'env-files' | 'credentials' | 'private-keys';
  maxResults?: number;
  githubToken?: string;
}): Promise<GitHubFinding[]> {
  const octokit = options.githubToken
    ? new Octokit({ auth: options.githubToken })
    : new Octokit();

  const maxResults = options.maxResults || 50;
  const findings: GitHubFinding[] = [];

  // Get queries to run
  let queries: string[] = [];
  if (options.query) {
    queries = [options.query];
  } else {
    const pattern = options.patterns || 'all';
    if (pattern === 'all') {
      queries = Object.values(BUILT_IN_QUERIES).flat();
    } else if (pattern === 'credentials') {
      queries = [...BUILT_IN_QUERIES['api-keys'], ...BUILT_IN_QUERIES['databases'],
                  ...BUILT_IN_QUERIES['stripe'], ...BUILT_IN_QUERIES['webhooks']];
    } else {
      queries = BUILT_IN_QUERIES[pattern] || [];
    }
  }

  for (const query of queries.slice(0, 5)) { // Limit queries to avoid rate limit
    if (findings.length >= maxResults) break;

    try {
      const result = await octokit.rest.search.code({
        q: query,
        per_page: Math.min(30, maxResults - findings.length),
        sort: 'indexed',
        order: 'desc',
      });

      for (const item of result.data.items) {
        // Fetch file content to extract the actual credential
        try {
          const content = await fetch(item.url, {
            headers: {
              Accept: 'application/vnd.github.v3.raw',
              ...(options.githubToken ? { Authorization: `token ${options.githubToken}` } : {}),
            },
          }).then(r => r.text());

          // Find matching lines
          const lines = content.split('\n');
          const searchTerms = getSearchTerms(query);
          for (let i = 0; i < lines.length; i++) {
            if (searchTerms.some(t => lines[i].toLowerCase().includes(t.toLowerCase()))) {
              const line = lines[i].trim();
              if (line.length > 10 && line.length < 500) { // Filter noise
                const type = classifyFinding(line);
                findings.push({
                  repo: item.repository.full_name,
                  file: item.path,
                  url: item.html_url,
                  line: i + 1,
                  match: line.slice(0, 200),
                  type,
                  valid: null,
                  risk: type.includes('key') || type.includes('secret') ? 'critical' :
                        type.includes('password') || type.includes('token') ? 'high' : 'medium',
                });
              }
            }
          }
        } catch {
          // Can't fetch content, add just the match info
          findings.push({
            repo: item.repository.full_name,
            file: item.path,
            url: item.html_url,
            line: 1,
            match: query,
            type: 'unknown',
            valid: null,
            risk: 'medium',
          });
        }

        if (findings.length >= maxResults) break;
      }

      // Rate limit handling
      await new Promise(r => setTimeout(r, 2000));
    } catch (err: any) {
      if (err?.status === 403 || err?.message?.includes('rate limit')) {
        // Rate limited — return what we have
        break;
      }
      // Continue with next query
    }
  }

  return findings;
}

function getSearchTerms(query: string): string[] {
  return query.replace(/"/g, '').replace(/filename:/g, '').split(/\s+/).filter(Boolean);
}

function classifyFinding(line: string): string {
  if (line.includes('sk-') || line.includes('sk-ant-')) return 'ai-api-key';
  if (line.includes('AKIA') || line.includes('ASIA')) return 'aws-key';
  if (line.includes('postgres://') || line.includes('mysql://') || line.includes('mongodb://')) return 'database-url';
  if (line.includes('-----BEGIN')) return 'private-key';
  if (line.includes('JWT_SECRET') || line.includes('AUTH_SECRET')) return 'jwt-secret';
  if (line.includes('hooks.slack.com') || line.includes('discord.com/api/webhooks')) return 'webhook-url';
  if (line.includes('SMTP_HOST') || line.includes('MAIL_PASSWORD')) return 'smtp-credential';
  if (line.includes('API_KEY') || line.includes('SECRET')) return 'api-key';
  return 'potential-secret';
}
