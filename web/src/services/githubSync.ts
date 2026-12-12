/**
 * Single-user GitHub Repository Config Sync Service.
 *
 * Security Policy (Spec Section 5.4):
 * - NEVER stores PAT in localStorage, repository files, or Vite env vars.
 * - Keeps PAT strictly in sessionStorage (cleared when tab/app closes) or runtime memory.
 * - Uses file blob SHA on PUT requests to prevent overwrite conflicts.
 */

const REPO_OWNER = "stans184";
const REPO_NAME = "gadget-radar";
const DEFAULT_BRANCH = "main";
const SESSION_TOKEN_KEY = "gr_github_pat_session_only";

export function getSessionGitHubToken(): string {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setSessionGitHubToken(token: string): void {
  try {
    const trimmed = token.trim();
    if (!trimmed) {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } else {
      sessionStorage.setItem(SESSION_TOKEN_KEY, trimmed);
    }
  } catch {
    // Ignore sessionStorage errors in restricted environments
  }
}

export function getGitHubEditUrl(filePath: string): string {
  return `https://github.com/${REPO_OWNER}/${REPO_NAME}/edit/${DEFAULT_BRANCH}/${filePath}`;
}

export function getGitHubActionsUrl(): string {
  return `https://github.com/${REPO_OWNER}/${REPO_NAME}/actions`;
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function commitConfigToGitHub(
  token: string,
  filePath: string,
  content: string,
  commitMessage: string
): Promise<{ ok: boolean; commitUrl?: string; error?: string }> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, error: "GitHub Fine-grained PAT를 입력해 주세요." };
  }

  const apiUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${filePath}`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${cleanToken}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };

  try {
    // Step 1: Fetch current SHA to prevent blind overwrite conflicts
    const getRes = await fetch(`${apiUrl}?ref=${DEFAULT_BRANCH}`, { headers });
    let sha: string | undefined;
    if (getRes.ok) {
      const meta = await getRes.json();
      sha = meta.sha;
    } else if (getRes.status === 401 || getRes.status === 403) {
      return {
        ok: false,
        error: `GitHub 인증 실패 (HTTP ${getRes.status}). 토큰 권한(Contents: Read & Write)을 확인하세요.`,
      };
    } else if (getRes.status !== 404) {
      return { ok: false, error: `원격 파일 조회 실패 (HTTP ${getRes.status})` };
    }

    // Step 2: Commit updated YAML with SHA check
    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        ...headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: commitMessage,
        content: encodeBase64Utf8(content),
        branch: DEFAULT_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putRes.ok) {
      const errBody = await putRes.json().catch(() => ({}));
      if (putRes.status === 409) {
        return {
          ok: false,
          error: "원격 파일이 먼저 변경되어 충돌(409)이 발생했습니다. 새로고침 후 다시 시도하세요.",
        };
      }
      return {
        ok: false,
        error: errBody.message || `GitHub 저장 실패 (HTTP ${putRes.status})`,
      };
    }

    const result = await putRes.json();
    return {
      ok: true,
      commitUrl: result?.commit?.html_url,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "네트워크 오류로 GitHub 저장에 실패했습니다.",
    };
  }
}
