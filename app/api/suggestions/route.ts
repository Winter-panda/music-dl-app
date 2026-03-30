import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';

const PYTHON        = process.env.PYTHON_PATH || 'python3';
const SEARCH_SCRIPT = process.env.SEARCH_SCRIPT_PATH || path.join(process.cwd(), 'scripts', 'search.py');

async function getYTSuggestions(query: string): Promise<string[]> {
  return new Promise((resolve) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, '--suggestions', query]);
    let out = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.on('close', () => {
      try { resolve(JSON.parse(out)); }
      catch { resolve([]); }
    });
    // Timeout 2s max
    setTimeout(() => { proc.kill(); resolve([]); }, 2000);
  });
}

export async function GET(request: NextRequest) {
  const q = new URL(request.url).searchParams.get('q');
  if (!q || q.trim().length < 2) {
    return NextResponse.json({ suggestions: [] });
  }

  try {
    const suggestions = await getYTSuggestions(q.trim());
    return NextResponse.json({ suggestions });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
